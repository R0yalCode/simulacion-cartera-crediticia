"""Límite de capacidad del generador (ronda 3, A6): K = N·(1+2n) ≤ 2^32."""

import numpy as np
import pytest
from fastapi.testclient import TestClient

import app.services.casos_uso as cu
import app.simulation.montecarlo as mc
from app.domain.modelo import ParametrosSeveridad
from app.errores import ErrorDominio
from app.main import crear_app
from app.repositories.almacen import Almacen
from app.simulation.montecarlo import maximo_escenarios, simular, uniformes_necesarios, validar_capacidad_generador

M = 2**32
SEV = ParametrosSeveridad(xi=0.0, lam=1.0, gamma=0.0, delta=1.0)


@pytest.mark.parametrize("n,N,acepta", [
    (2146, 1_000_000, True), (2147, 1_000_000, False),
    (5000, 429_453, True), (5000, 429_454, False),
])
def test_casos_frontera_del_plan(n, N, acepta):
    if acepta:
        validar_capacidad_generador(n, N)
    else:
        with pytest.raises(ErrorDominio):
            validar_capacidad_generador(n, N)


@pytest.mark.parametrize("n", [1, 2, 37, 200, 1000, 2146, 2147, 5000])
def test_frontera_exacta_n_max(n):
    nmax = maximo_escenarios(n)
    assert uniformes_necesarios(n, nmax) <= M < uniformes_necesarios(n, nmax + 1)
    validar_capacidad_generador(n, nmax)
    with pytest.raises(ErrorDominio, match=str(nmax)):
        validar_capacidad_generador(n, nmax + 1)


def test_k_igual_a_2_32_no_es_alcanzable_con_carteras_validas():
    # 1+2n es impar y 2^32 es potencia de 2: N·(1+2n) = 2^32 solo si n = 0.
    assert all(M % (1 + 2 * n) != 0 for n in range(1, 5001))


def test_simular_rechaza_antes_de_crear_el_generador(monkeypatch):
    creados = []

    class Vigia(mc.LCG):
        def __init__(self, *a, **k):
            creados.append(1)
            super().__init__(*a, **k)

    monkeypatch.setattr(mc, "LCG", Vigia)
    n = 2147
    ead, pd, rho = np.full(n, 1.0), np.full(n, 0.01), np.full(n, 0.1)
    with pytest.raises(ErrorDominio, match="2\\^32"):
        simular(ead, pd, rho, 1_000_000, 1, SEV)
    assert creados == []


def _csv(n):
    return "identificador,ead,pd,rho\n" + "".join(f"C{i},1000,0.01,0.1\n" for i in range(n))


def test_api_rechaza_con_422_y_el_maximo_antes_de_validar_el_generador(tmp_path, monkeypatch):
    def no_llamar(*a, **k):
        raise AssertionError("validar_generador no debe ejecutarse si se supera la capacidad")

    monkeypatch.setattr(cu, "validar_generador", no_llamar)
    with TestClient(crear_app(tmp_path / "datos")) as cliente:
        cid = cliente.post("/api/v1/portfolios", json={"nombre": "grande", "contenido_csv": _csv(2147)}).json()["id"]
        r = cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": 1_000_000})
        assert r.status_code == 422
        cuerpo = r.json()
        assert cuerpo["codigo"] == "dato_invalido"
        assert str(maximo_escenarios(2147)) in cuerpo["mensaje"] and "2^32" in cuerpo["mensaje"]
        assert cliente.get("/api/v1/simulations").json() == []


def test_servicio_acepta_la_frontera_sin_ejecutar_el_motor(tmp_path, monkeypatch):
    encolados = []
    monkeypatch.setattr(cu._EJECUTOR, "submit", lambda *a, **k: encolados.append(a))
    almacen = Almacen(tmp_path / "datos")
    cid = cu.crear_cartera_csv(almacen, "frontera", _csv(2146))["id"]
    sim = cu.iniciar_simulacion(almacen, cid, 1_000_000, 0.99, 123456789,
                                {"xi": 0.0, "lam": 1.0, "gamma": 0.0, "delta": 1.0}, True)
    assert sim["estado"] == "en_cola" and len(encolados) == 1
