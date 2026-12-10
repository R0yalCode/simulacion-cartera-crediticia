"""Cancelación de simulaciones (ronda 3, B3)."""

import json
import threading
import time
import uuid

import pytest
from fastapi.testclient import TestClient

import app.services.casos_uso as cu
from app.domain.modelo import ParametrosSeveridad
from app.main import crear_app
from app.repositories.almacen import Almacen

SEV = {"xi": 0.0, "lam": 1.0, "gamma": 0.0, "delta": 1.0}


@pytest.fixture()
def cliente(tmp_path):
    with TestClient(crear_app(tmp_path / "datos")) as c:
        yield c


def _cartera(cliente, n=200):
    return cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": n, "semilla": 3}).json()["id"]


def _esperar(cliente, sim_id, estados, limite=60):
    for _ in range(limite * 20):
        s = cliente.get(f"/api/v1/simulations/{sim_id}").json()
        if s["estado"] in estados:
            return s
        time.sleep(0.05)
    raise AssertionError(f"la simulación no llegó a {estados}")


def test_cancelar_en_cola_no_llega_a_ejecutarse(tmp_path, monkeypatch):
    encolados = []
    monkeypatch.setattr(cu._EJECUTOR, "submit", lambda *a, **k: encolados.append(a))
    almacen = Almacen(tmp_path / "datos")
    cid = cu.crear_cartera_sintetica(almacen, 20, 3)["id"]
    sim = cu.iniciar_simulacion(almacen, cid, 1000, 0.99, 11, SEV, True)
    assert cu.cancelar_simulacion(almacen, sim["id"])["estado"] == "cancelada"
    fin = json.loads(cu.registro_progreso().leer(sim["id"]).fin)
    assert fin["estado"] == "cancelada"
    cu._ejecutar_simulacion(*encolados[0][1:])            # el trabajo encolado se ejecuta después: no hace nada
    s = almacen.obtener_simulacion(sim["id"])
    assert s["estado"] == "cancelada" and s["resultado"] is None
    assert almacen.cargar_perdidas(sim["id"]) is None


def test_cancelar_a_mitad_detiene_el_motor_en_un_bloque(cliente):
    cid = _cartera(cliente, n=1000)                       # bloques de 999 escenarios
    sim_id = cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": 200_000, "semilla": 5,
                                                       "aceptar_advertencia_calidad": True}).json()["id"]
    registro = cu.registro_progreso()
    for _ in range(600):                                  # esperar a la primera instantánea
        lectura = registro.leer(sim_id)
        if lectura and lectura.datos:
            break
        time.sleep(0.05)
    t0 = time.monotonic()
    r = cliente.post(f"/api/v1/simulations/{sim_id}/cancel")
    assert r.status_code == 202
    s = _esperar(cliente, sim_id, ("cancelada", "completada", "fallida"))
    latencia = time.monotonic() - t0
    assert s["estado"] == "cancelada" and s["resultado"] is None if "resultado" in s else s["estado"] == "cancelada"
    assert cliente.app.state.almacen.cargar_perdidas(sim_id) is None
    ultima = json.loads(registro.leer(sim_id).datos)
    assert ultima["hechos"] < ultima["total"]
    assert json.loads(registro.leer(sim_id).fin)["estado"] == "cancelada"
    assert latencia < 5.0                                  # ≤ 1 bloque (≈ 0,2–1 s), con holgura para equipos cargados
    assert cliente.get(f"/api/v1/simulations/{sim_id}/results").status_code == 409


def test_cancelar_una_terminada_da_409_y_desconocida_404(cliente):
    cid = _cartera(cliente, n=20)
    sim_id = cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": 1000, "semilla": 8,
                                                       "aceptar_advertencia_calidad": True}).json()["id"]
    _esperar(cliente, sim_id, ("completada",))
    r = cliente.post(f"/api/v1/simulations/{sim_id}/cancel")
    assert r.status_code == 409 and r.json()["codigo"] == "simulacion_finalizada"
    assert cliente.get(f"/api/v1/simulations/{sim_id}").json()["estado"] == "completada"
    assert cliente.post("/api/v1/simulations/no-existe/cancel").status_code == 404


def test_cancelada_nunca_pisa_completada(tmp_path):
    almacen = Almacen(tmp_path / "datos")
    almacen.insertar_simulacion({"id": "s", "clave": "k", "cartera_id": "c", "configuracion": {}, "estado": "en_cola", "advertencia_calidad": None})
    assert almacen.transicion_estado("s", ("en_cola",), "ejecutando")
    assert almacen.transicion_estado("s", ("ejecutando",), "completada", progreso=1.0)
    assert not almacen.transicion_estado("s", ("en_cola", "ejecutando"), "cancelada")
    assert almacen.obtener_simulacion("s")["estado"] == "completada"


def test_tras_cancelar_se_puede_relanzar_la_misma_configuracion(tmp_path, monkeypatch):
    monkeypatch.setattr(cu._EJECUTOR, "submit", lambda *a, **k: None)
    almacen = Almacen(tmp_path / "datos")
    cid = cu.crear_cartera_sintetica(almacen, 20, 3)["id"]
    primera = cu.iniciar_simulacion(almacen, cid, 1000, 0.99, 12, SEV, True)
    cu.cancelar_simulacion(almacen, primera["id"])
    segunda = cu.iniciar_simulacion(almacen, cid, 1000, 0.99, 12, SEV, True)   # «cancelada» no es un estado activo
    assert segunda["id"] != primera["id"] and segunda["estado"] == "en_cola"


def test_fallo_del_motor_no_se_confunde_con_cancelacion(tmp_path, monkeypatch):
    almacen = Almacen(tmp_path / "datos")
    almacen.insertar_simulacion({"id": "f", "clave": "kf", "cartera_id": "c", "configuracion": {}, "estado": "en_cola", "advertencia_calidad": None})
    monkeypatch.setattr(cu, "simular", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("fallo inyectado")))
    from app.domain.sintetica import generar_cartera_sintetica
    cu._ejecutar_simulacion(almacen, "f", generar_cartera_sintetica("c", 5, 1), 1000, 0.99, 1, ParametrosSeveridad(**SEV))
    assert almacen.obtener_simulacion("f")["estado"] == "fallida"
