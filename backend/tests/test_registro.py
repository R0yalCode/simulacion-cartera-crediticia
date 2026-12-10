"""Registro de progreso en memoria (ronda 3, A15): versiones, cancelación, limpieza y concurrencia."""

import json
import threading

import pytest

from app.simulation.registro import RegistroProgreso


class Reloj:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def test_publicar_y_leer_con_version_monotona():
    reg = RegistroProgreso()
    reg.registrar("s1")
    assert reg.leer("s1").version == 0 and reg.leer("s1").datos is None
    assert reg.publicar("s1", {"hechos": 10}) == 1
    assert reg.publicar("s1", {"hechos": 20}) == 2
    lectura = reg.leer("s1")
    assert lectura.version == 2 and json.loads(lectura.datos) == {"hechos": 20, "version": 2}
    assert reg.leer("otra") is None and "otra" not in reg and "s1" in reg


def test_publicar_en_simulacion_desconocida_falla():
    with pytest.raises(KeyError):
        RegistroProgreso().publicar("x", {})


def test_finalizar_es_idempotente_y_bloquea_nuevas_publicaciones():
    reg = RegistroProgreso()
    reg.registrar("s")
    reg.publicar("s", {"hechos": 1})
    v = reg.finalizar("s", {"estado": "completada"})
    assert reg.finalizar("s", {"estado": "cancelada"}) == v          # el primero gana
    assert json.loads(reg.leer("s").fin) == {"estado": "completada", "version": v}
    with pytest.raises(RuntimeError):
        reg.publicar("s", {"hechos": 2})


def test_la_instantanea_publicada_no_cambia_si_se_modifica_el_original():
    reg = RegistroProgreso()
    reg.registrar("s")
    inst = {"serie": [1, 2]}
    reg.publicar("s", inst)
    inst["serie"].append(3)
    assert json.loads(reg.leer("s").datos)["serie"] == [1, 2]


def test_no_admite_nan():
    reg = RegistroProgreso()
    reg.registrar("s")
    with pytest.raises(ValueError):
        reg.publicar("s", {"var": float("nan")})


def test_cancelacion():
    reg = RegistroProgreso()
    evento = reg.registrar("s")
    assert reg.registrar("s") is evento                               # registrar es idempotente
    assert not reg.cancelacion_solicitada("s")
    assert reg.solicitar_cancelacion("s") and evento.is_set() and reg.cancelacion_solicitada("s")
    assert not reg.solicitar_cancelacion("desconocida")
    reg.finalizar("s", {"estado": "cancelada"})
    assert not reg.solicitar_cancelacion("s")                         # ya finalizada


def test_limpieza_diferida():
    reloj = Reloj()
    reg = RegistroProgreso(retencion_s=60, reloj=reloj)
    for s in ("a", "b", "c"):
        reg.registrar(s)
    reg.finalizar("a", {"estado": "completada"})
    reloj.t = 30
    reg.finalizar("b", {"estado": "fallida"})
    reloj.t = 59.9
    assert reg.limpiar() == 0
    reloj.t = 60
    assert reg.limpiar() == 1 and "a" not in reg and "b" in reg and "c" in reg
    reloj.t = 1000
    assert reg.limpiar() == 1 and "c" in reg                          # las activas nunca se limpian


def test_concurrencia_un_escritor_ocho_lectores_sin_estados_intermedios():
    reg = RegistroProgreso()
    reg.registrar("s")
    errores, parar = [], threading.Event()

    def escritor():
        for i in range(1, 3001):
            reg.publicar("s", {"a": i, "b": i, "carga": list(range(i % 50))})
        reg.finalizar("s", {"estado": "completada", "a": 3000})
        parar.set()

    def lector():
        ultima = 0
        while not parar.is_set() or ultima == 0:
            lec = reg.leer("s")
            if lec.datos is not None:
                d = json.loads(lec.datos)
                if d["a"] != d["b"] or len(d["carga"]) != d["a"] % 50 or d["version"] != d["a"]:
                    errores.append(d)
                if lec.version < ultima:
                    errores.append(("versión retrocede", lec.version, ultima))
                ultima = lec.version
            if lec.fin is not None:
                break

    hilos = [threading.Thread(target=lector) for _ in range(8)] + [threading.Thread(target=escritor)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join(timeout=30)
    assert not any(h.is_alive() for h in hilos)
    assert errores == []
    assert reg.leer("s").version == 3001
