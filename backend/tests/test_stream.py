"""Flujo SSE y progreso por polling (ronda 3, B2)."""

import json
import threading
import time
import uuid

import pytest
from fastapi.testclient import TestClient

import app.api.rutas as rutas
import app.services.casos_uso as cu
from app.main import crear_app


@pytest.fixture()
def cliente(tmp_path):
    with TestClient(crear_app(tmp_path / "datos")) as c:
        yield c


def _leer_flujo(cliente, sim_id, limite_s=60):
    """Devuelve (respuesta, líneas, eventos [(tipo, datos, id)]) hasta que el servidor cierra el flujo."""
    lineas, eventos, actual = [], [], {}
    inicio = time.monotonic()
    with cliente.stream("GET", f"/api/v1/simulations/{sim_id}/stream") as r:
        for linea in r.iter_lines():
            lineas.append(linea)
            if linea.startswith("event: "): actual["tipo"] = linea[7:]
            elif linea.startswith("data: "): actual["datos"] = json.loads(linea[6:])
            elif linea.startswith("id: "): actual["id"] = int(linea[4:])
            elif linea == "" and actual:
                eventos.append((actual["tipo"], actual["datos"], actual.get("id"))); actual = {}
            assert time.monotonic() - inicio < limite_s
        return r, lineas, eventos


def _iniciar(cliente, escenarios=20_000, semilla=None):
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 50, "semilla": 3}).json()["id"]
    r = cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": escenarios,
                                                  "semilla": semilla or int(uuid.uuid4().int % 10**9), "aceptar_advertencia_calidad": True})
    assert r.status_code == 202
    return r.json()["id"]


def _insertar(cliente, estado, **campos):
    almacen = cliente.app.state.almacen
    sim_id = str(uuid.uuid4())
    almacen.insertar_simulacion({"id": sim_id, "clave": sim_id, "cartera_id": "c", "configuracion": {}, "estado": "en_cola", "advertencia_calidad": None})
    if estado != "en_cola" or campos:
        almacen.actualizar_simulacion(sim_id, estado=estado, **campos)
    return sim_id


def test_flujo_en_vivo_hasta_fin_coincide_con_results(cliente):
    sim_id = _iniciar(cliente)
    r, lineas, eventos = _leer_flujo(cliente, sim_id)
    assert r.headers["content-type"].startswith("text/event-stream")
    assert r.headers["cache-control"] == "no-cache" and r.headers["x-accel-buffering"] == "no"
    assert lineas[0] == f"retry: {rutas.REINTENTO_MS}"
    progresos = [d for t, d, _ in eventos if t == "progreso"]
    ids = [i for t, _, i in eventos if t == "progreso"]
    assert progresos and ids == sorted(set(ids))                   # versiones estrictamente crecientes
    assert progresos[-1]["hechos"] == progresos[-1]["total"] == 20_000
    tipo, fin, _ = eventos[-1]
    assert tipo == "fin" and fin["estado"] == "completada"
    final = cliente.get(f"/api/v1/simulations/{sim_id}/results").json()["resultado"]["indicadores"]
    assert fin["indicadores"] == final
    for k in ("var", "expected_shortfall", "perdida_esperada", "frecuencia_incumplimiento_media"):
        assert progresos[-1]["indicadores"][k] == final[k], k


def test_progress_tras_terminar(cliente):
    sim_id = _iniciar(cliente, escenarios=5_000)
    _leer_flujo(cliente, sim_id)
    p = cliente.get(f"/api/v1/simulations/{sim_id}/progress").json()
    assert p["estado"] == "completada" and p["instantanea"]["hechos"] == 5_000 and p["fin"]["estado"] == "completada"
    assert p["version"] == p["fin"]["version"]


def test_id_desconocido_404(cliente):
    for ruta in ("stream", "progress"):
        r = cliente.get(f"/api/v1/simulations/no-existe/{ruta}")
        assert r.status_code == 404 and r.json()["codigo"] == "no_encontrado"


def test_fuera_del_registro_se_reconstruye_desde_sqlite(cliente):
    sim_id = _insertar(cliente, "fallida", error="Interrumpida por reinicio del servidor.")
    _, _, eventos = _leer_flujo(cliente, sim_id)
    assert eventos == [("fin", {"estado": "fallida", "version": 0, "error": "Interrumpida por reinicio del servidor."}, None)]
    p = cliente.get(f"/api/v1/simulations/{sim_id}/progress").json()
    assert p == {"estado": "fallida", "version": 0, "instantanea": None, "fin": eventos[0][1]}


def test_en_cola_envia_estado_y_latido_y_termina_con_fin(cliente, monkeypatch):
    monkeypatch.setattr(rutas, "INTERVALO_LATIDO_S", 0.05)
    sim_id = _insertar(cliente, "en_cola")
    registro = cu.registro_progreso()
    registro.registrar(sim_id)
    hilo = threading.Timer(0.5, lambda: registro.finalizar(sim_id, {"estado": "cancelada"}))
    hilo.start()
    _, lineas, eventos = _leer_flujo(cliente, sim_id, limite_s=10)
    hilo.join()
    assert eventos[0] == ("estado", {"estado": "en_cola"}, None)
    assert ": latido" in lineas
    assert eventos[-1][0] == "fin" and eventos[-1][1]["estado"] == "cancelada"
    p = cliente.get(f"/api/v1/simulations/{sim_id}/progress").json()
    assert p["estado"] == "cancelada" and p["instantanea"] is None
