import time

import pytest
from fastapi.testclient import TestClient

from app.main import crear_app


@pytest.fixture()
def cliente(tmp_path):
    with TestClient(crear_app(tmp_path / "datos")) as c:
        yield c


def _esperar(cliente, sim_id, limite=60):
    for _ in range(limite * 10):
        r = cliente.get(f"/api/v1/simulations/{sim_id}").json()
        if r["estado"] in ("completada", "fallida"):
            return r
        time.sleep(0.1)
    raise AssertionError("La simulación no terminó a tiempo.")


def test_salud(cliente):
    assert cliente.get("/api/v1/health").json() == {"estado": "ok"}


def test_cartera_sintetica_se_identifica_como_sintetica(cliente):
    r = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 200, "semilla": 5})
    assert r.status_code == 201
    cuerpo = r.json()
    assert cuerpo["es_sintetica"] is True
    assert "SINTÉTICA" in cuerpo["etiqueta"]
    assert cuerpo["numero_creditos"] == 200


def test_csv_real_con_errores_devuelve_422_por_fila(cliente):
    csv_txt = "identificador,EAD,PD,rho\nA,100,0.1,0.2\nB,-1,0.1,0.2\n"
    r = cliente.post("/api/v1/portfolios", json={"nombre": "Prueba", "contenido_csv": csv_txt})
    assert r.status_code == 422
    assert r.json()["errores"][0]["fila"] == 3


def test_csv_valido_se_marca_como_cargado(cliente):
    csv_txt = "identificador,EAD,PD,rho\nA,100,0.1,0.2\nB,200,0.05,0.1\n"
    r = cliente.post("/api/v1/portfolios", json={"nombre": "Mi cartera", "contenido_csv": csv_txt})
    assert r.status_code == 201
    assert r.json()["es_sintetica"] is False
    lista = cliente.get("/api/v1/portfolios").json()
    assert len(lista) == 1


def test_creditos_paginados(cliente):
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 30, "semilla": 1}).json()["id"]
    r = cliente.get(f"/api/v1/portfolios/{cid}/credits", params={"desplazamiento": 10, "limite": 5}).json()
    assert r["total"] == 30 and len(r["creditos"]) == 5


def test_simulacion_completa_y_resultados(cliente):
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 40, "semilla": 2}).json()["id"]
    r = cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": 2000, "semilla": 10})
    assert r.status_code == 202
    sim_id = r.json()["id"]
    estado = _esperar(cliente, sim_id)
    assert estado["estado"] == "completada", estado
    res = cliente.get(f"/api/v1/simulations/{sim_id}/results").json()["resultado"]
    ind = res["indicadores"]
    assert ind["expected_shortfall"] >= ind["var"]
    assert ind["perdida_minima"] <= ind["perdida_esperada"] <= ind["perdida_maxima"]
    assert sum(res["histograma"]["cuentas"]) == 2000
    assert res["cartera"]["es_sintetica"] is True


def test_simulacion_duplicada_devuelve_409(cliente):
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 20, "semilla": 3}).json()["id"]
    body = {"cartera_id": cid, "escenarios": 50_000, "semilla": 31}
    primera = cliente.post("/api/v1/simulations", json=body)
    assert primera.status_code == 202
    segunda = cliente.post("/api/v1/simulations", json=body)
    assert segunda.status_code == 409
    assert segunda.json()["codigo"] == "simulacion_duplicada"
    _esperar(cliente, primera.json()["id"])


def test_configuracion_invalida_devuelve_422(cliente):
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 20, "semilla": 3}).json()["id"]
    assert cliente.post("/api/v1/simulations", json={"cartera_id": cid, "confianza": 1.0}).status_code == 422
    assert cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": 10}).status_code == 422
    assert cliente.post("/api/v1/simulations", json={"cartera_id": cid, "severidad": {"lam": -1}}).status_code == 422


def test_cartera_inexistente_404(cliente):
    assert cliente.get("/api/v1/portfolios/no-existe").status_code == 404


def test_resultados_antes_de_terminar_409(cliente, monkeypatch):
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 20, "semilla": 4}).json()["id"]
    r = cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": 300_000, "semilla": 99})
    sim_id = r.json()["id"]
    res = cliente.get(f"/api/v1/simulations/{sim_id}/results")
    assert res.status_code in (200, 409)
    _esperar(cliente, sim_id, limite=120)


def test_advertencia_de_calidad_exige_confirmacion(cliente, monkeypatch):
    from app.services import casos_uso

    original = casos_uso.validar_generador

    def generador_rechazado(semilla, n=100_000):
        r = original(semilla, n=n)
        r["aprobado"] = False
        r["pruebas_rechazadas"] = ["χ² de uniformidad"]
        return r

    monkeypatch.setattr(casos_uso, "validar_generador", generador_rechazado)
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 20, "semilla": 6}).json()["id"]
    body = {"cartera_id": cid, "escenarios": 1000, "semilla": 77}
    bloqueada = cliente.post("/api/v1/simulations", json=body)
    assert bloqueada.status_code == 409
    assert bloqueada.json()["codigo"] == "advertencia_calidad"
    permitida = cliente.post("/api/v1/simulations", json={**body, "aceptar_advertencia_calidad": True})
    assert permitida.status_code == 202
    estado = _esperar(cliente, permitida.json()["id"])
    assert estado["advertencia_calidad"] is not None


def test_validacion_de_pruebas_y_modelos(cliente):
    v = cliente.post("/api/v1/validation", json={"semilla": 123456789, "muestra": 20000})
    assert v.status_code == 200
    assert len(v.json()["pruebas"]) == 4
    m = cliente.get("/api/v1/models").json()
    assert any(x["id"] == "johnson_su" for x in m["modelos"])


def test_validacion_perdida_esperada_endpoint(cliente):
    cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 60, "semilla": 8}).json()["id"]
    sim_id = cliente.post("/api/v1/simulations", json={"cartera_id": cid, "escenarios": 20000, "semilla": 5}).json()["id"]
    _esperar(cliente, sim_id)
    r = cliente.get(f"/api/v1/simulations/{sim_id}/expected-loss-check")
    assert r.status_code == 200
    assert "aprobado" in r.json()
