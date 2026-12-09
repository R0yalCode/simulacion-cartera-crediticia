"""Publicación de instantáneas durante la ejecución (ronda 3, B1)."""

import hashlib
import json

import numpy as np
import pytest

import app.services.casos_uso as cu
from app.domain.modelo import ParametrosSeveridad
from app.domain.sintetica import generar_cartera_sintetica
from app.repositories.almacen import Almacen
from app.simulation.montecarlo import simular
from app.simulation.registro import RegistroProgreso

SEV = ParametrosSeveridad(xi=0.0, lam=1.0, gamma=0.0, delta=1.0)


@pytest.fixture()
def entorno(tmp_path):
    almacen = Almacen(tmp_path / "datos")
    cartera = generar_cartera_sintetica("pub", 50, 5)
    almacen.guardar_cartera(cartera.id, cartera.nombre, "sintetica",
                            [{"identificador": c.identificador, "ead": c.ead, "pd": c.pd, "rho": c.rho} for c in cartera.creditos])
    sim_id = "sim-pub"
    almacen.insertar_simulacion({"id": sim_id, "clave": "k", "cartera_id": cartera.id,
                                 "configuracion": {"escenarios": 20_000}, "estado": "en_cola", "advertencia_calidad": None})
    return almacen, cartera, sim_id


def _ejecutar(entorno, registro, escenarios=20_000, semilla=7, confianza=0.99):
    almacen, cartera, sim_id = entorno
    cu._ejecutar_simulacion(almacen, sim_id, cartera, escenarios, confianza, semilla, SEV, registro=registro)
    return almacen, cartera, sim_id


def test_publica_instantaneas_y_la_ultima_coincide_con_el_resultado(entorno):
    registro = RegistroProgreso()
    almacen, cartera, sim_id = _ejecutar(entorno, registro)
    lectura = registro.leer(sim_id)
    ultima = json.loads(lectura.datos)
    fin = json.loads(lectura.fin)
    final = almacen.obtener_simulacion(sim_id)["resultado"]["indicadores"]
    assert ultima["hechos"] == ultima["total"] == 20_000 and ultima["progreso"] == 1.0
    for clave in ("perdida_esperada", "perdida_minima", "perdida_maxima", "desviacion_estandar", "var",
                  "expected_shortfall", "confianza", "frecuencia_incumplimiento_media"):
        assert ultima["indicadores"][clave] == final[clave], clave
    assert fin["estado"] == "completada" and fin["indicadores"] == final
    assert fin["version"] == lectura.version == ultima["version"] + 1


def test_los_resultados_no_cambian_al_publicar(entorno):
    almacen, cartera, sim_id = _ejecutar(entorno, RegistroProgreso())
    v = cartera.vectores()
    directo = simular(v["ead"], v["pd"], v["rho"], 20_000, 7, SEV)
    guardado = almacen.cargar_perdidas(sim_id)
    assert hashlib.sha256(guardado.tobytes()).hexdigest() == hashlib.sha256(directo.perdidas.tobytes()).hexdigest()


def test_la_instantanea_final_se_publica_aunque_la_cadencia_descarte_las_demas(entorno, monkeypatch):
    # Cadencia imposible (intervalo de 1 hora): solo la primera y la final pueden publicarse.
    original = cu.LimitadorCadencia
    monkeypatch.setattr(cu, "LimitadorCadencia", lambda **_: original(intervalo_minimo_s=3600.0, factor_coste=0.0))
    registro = RegistroProgreso()
    _, _, sim_id = _ejecutar(entorno, registro)
    lectura = registro.leer(sim_id)
    assert json.loads(lectura.datos)["hechos"] == 20_000
    assert lectura.version == 3                      # primera + final + fin


def test_progreso_en_sqlite_limitado(entorno, monkeypatch):
    almacen = entorno[0]
    escrituras = []
    original = almacen.actualizar_simulacion
    monkeypatch.setattr(almacen, "actualizar_simulacion", lambda sim_id, **c: (escrituras.append(c), original(sim_id, **c)))
    _, _, sim_id = _ejecutar(entorno, RegistroProgreso(), escenarios=50_000)
    progreso = [c for c in escrituras if set(c) == {"progreso"}]
    assert len(progreso) <= 3                        # ≤ 1 por segundo en una ejecución de pocos segundos (frente a 1 por bloque)
    final = almacen.obtener_simulacion(sim_id)       # el estado final se escribe con una transición condicional (B3)
    assert final["estado"] == "completada" and final["progreso"] == 1.0


def test_fallo_del_motor_publica_fin_fallida(entorno, monkeypatch):
    def falla(*a, **k):
        raise RuntimeError("fallo inyectado")
    monkeypatch.setattr(cu, "simular", falla)
    registro = RegistroProgreso()
    almacen, _, sim_id = _ejecutar(entorno, registro)
    assert almacen.obtener_simulacion(sim_id)["estado"] == "fallida"
    assert json.loads(registro.leer(sim_id).fin) == {"estado": "fallida", "error": "fallo inyectado", "version": 1}


def test_iniciar_simulacion_registra_la_entrada_al_encolar(tmp_path, monkeypatch):
    monkeypatch.setattr(cu._EJECUTOR, "submit", lambda *a, **k: None)
    almacen = Almacen(tmp_path / "datos")
    cid = cu.crear_cartera_sintetica(almacen, 20, 3)["id"]
    sim = cu.iniciar_simulacion(almacen, cid, 1000, 0.99, 11, {"xi": 0.0, "lam": 1.0, "gamma": 0.0, "delta": 1.0}, True)
    assert sim["id"] in cu.registro_progreso()
    assert cu.registro_progreso().leer(sim["id"]).datos is None   # aún sin instantáneas


def test_instantaneas_validas_y_versiones_crecientes(entorno):
    registro = RegistroProgreso()
    publicadas = []
    original = registro.publicar
    registro.publicar = lambda sid, inst: (publicadas.append(json.loads(json.dumps(inst))), original(sid, inst))[1]
    _ejecutar(entorno, registro, escenarios=60_000)
    hechos = [p["hechos"] for p in publicadas]
    assert hechos == sorted(hechos) and hechos[-1] == 60_000 and len(publicadas) >= 2
    for p in publicadas:
        assert p["indicadores"]["expected_shortfall"] >= p["indicadores"]["var"]
        assert p["indicadores"]["var_ic95"][0] <= p["indicadores"]["var"] <= p["indicadores"]["var_ic95"][1]
