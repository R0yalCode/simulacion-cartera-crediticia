"""Traducción de los errores 422 de validación de Pydantic (ronda 3, A13)."""

import pytest
from fastapi.testclient import TestClient

from app.main import crear_app


@pytest.fixture()
def cliente(tmp_path):
    with TestClient(crear_app(tmp_path / "datos")) as c:
        yield c


def _comprobar(r, campo, fragmento):
    assert r.status_code == 422
    cuerpo = r.json()
    assert cuerpo["codigo"] == "dato_invalido"
    assert isinstance(cuerpo["mensaje"], str) and cuerpo["mensaje"].strip()
    assert "detail" not in cuerpo
    assert {"campo": campo, "mensaje": fragmento} in cuerpo["errores"] or any(
        e["campo"] == campo and fragmento in e["mensaje"] for e in cuerpo["errores"]), cuerpo["errores"]
    assert campo in cuerpo["mensaje"]


def test_lam_cero_tiene_mensaje(cliente):
    r = cliente.post("/api/v1/simulations", json={"cartera_id": "x", "severidad": {"xi": 0, "lam": 0, "gamma": 0, "delta": 1}})
    _comprobar(r, "severidad.lam", "mayor que 0")


def test_campo_obligatorio(cliente):
    _comprobar(cliente.post("/api/v1/simulations", json={}), "cartera_id", "es obligatorio")


def test_tipo_incorrecto(cliente):
    _comprobar(cliente.post("/api/v1/simulations", json={"cartera_id": "x", "escenarios": "abc"}), "escenarios", "número entero")


def test_fuera_de_rango(cliente):
    _comprobar(cliente.post("/api/v1/simulations", json={"cartera_id": "x", "escenarios": 10}), "escenarios", "mayor o igual que 1000")


def test_parametro_de_consulta(cliente):
    _comprobar(cliente.get("/api/v1/portfolios/x/credits?limite=0"), "limite", "mayor o igual que 1")


def test_json_mal_formado(cliente):
    r = cliente.post("/api/v1/simulations", content="{malo", headers={"content-type": "application/json"})
    _comprobar(r, "cuerpo", "JSON")


def test_varios_errores_se_listan_todos(cliente):
    r = cliente.post("/api/v1/simulations", json={"cartera_id": "x", "escenarios": 10, "semilla": -1})
    campos = {e["campo"] for e in r.json()["errores"]}
    assert {"escenarios", "semilla"} <= campos


def test_errores_de_dominio_y_csv_no_cambian(cliente):
    r = cliente.post("/api/v1/portfolios", json={"nombre": "P", "contenido_csv": "identificador,ead,pd,rho\nA,-1,0.1,0.2\n"})
    assert r.status_code == 422 and r.json()["codigo"] == "csv_invalido"
