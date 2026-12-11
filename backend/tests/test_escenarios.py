"""Escenarios base (NORMAL, BAJO, BANCA ROTA) y escenarios personalizados."""

import time

import pytest
from fastapi.testclient import TestClient

from app.api.schemas import SimulacionIn
from app.domain.escenarios import ESCENARIOS_BASE, escenario_base
from app.main import crear_app
from app.services import casos_uso as cu


@pytest.fixture()
def cliente(tmp_path):
    with TestClient(crear_app(tmp_path / "datos")) as c:
        yield c


def _preparar(cliente, esc_id):
    r = cliente.post(f"/api/v1/scenarios/{esc_id}/prepare")
    assert r.status_code == 200, r.text
    return r.json()


def _esperar(cliente, sim_id, limite=120):
    for _ in range(limite * 10):
        r = cliente.get(f"/api/v1/simulations/{sim_id}").json()
        if r["estado"] in ("completada", "fallida", "cancelada"):
            return r
        time.sleep(0.1)
    raise AssertionError("La simulación no terminó a tiempo.")


# Definiciones -----------------------------------------------------------------------------------
def test_lista_los_tres_escenarios_con_sus_parametros(cliente):
    lista = cliente.get("/api/v1/scenarios").json()
    assert [e["id"] for e in lista] == ["normal", "bajo", "banca_rota"]
    por_id = {e["id"]: e for e in lista}
    assert por_id["normal"]["nombre"] == "NORMAL - Cartera de referencia"
    assert por_id["bajo"]["nombre"] == "BAJO - Cartera saludable"
    assert por_id["banca_rota"]["nombre"] == "BANCA ROTA - Cartera deteriorada"
    for e in lista:
        cfg = e["configuracion"]
        assert (cfg["escenarios"], cfg["confianza"], cfg["semilla"]) == (100000, 0.99, 123456789)
        assert (cfg["severidad"]["lam"], cfg["severidad"]["gamma"], cfg["severidad"]["delta"]) == (1.0, 0.0, 1.0)
    assert [por_id[i]["configuracion"]["severidad"]["xi"] for i in ("normal", "bajo", "banca_rota")] == [0.0, -2.0, 2.5]
    assert por_id["normal"]["cartera"] == {"tipo": "sintetica", "nombre": "NORMAL - Cartera de referencia",
                                           "numero_creditos": 200, "semilla": 123456789, "archivo": None}
    assert por_id["bajo"]["cartera"]["archivo"] == "escenario_bajo.csv"
    assert por_id["banca_rota"]["cartera"]["archivo"] == "escenario_banca_rota.csv"


@pytest.mark.parametrize("esc", ESCENARIOS_BASE, ids=lambda e: e.id)
def test_definiciones_cumplen_el_esquema_de_la_api(esc):
    SimulacionIn.model_validate({"cartera_id": "x", **esc.configuracion()})


def test_definiciones_son_inmutables():
    esc = escenario_base("bajo")
    with pytest.raises(Exception):
        esc.severidad["xi"] = 5.0  # MappingProxyType
    with pytest.raises(Exception):
        esc.escenarios = 10  # dataclass frozen
    copia = esc.configuracion()
    copia["severidad"]["xi"] = 9.0
    assert escenario_base("bajo").severidad["xi"] == -2.0


def test_escenario_inexistente_404(cliente):
    r = cliente.post("/api/v1/scenarios/catastrofe/prepare")
    assert r.status_code == 404 and r.json()["codigo"] == "no_encontrado"


# Preparación: carteras reales -------------------------------------------------------------------
REFERENCIAS = {
    "normal": (True, 5_009_887.98, 0.0263, 0.145),
    "bajo": (False, 5_020_061.58, 0.0080, 0.056),
    "banca_rota": (False, 4_797_527.63, 0.1139, 0.600),
}


@pytest.mark.parametrize("esc_id", list(REFERENCIAS))
def test_preparar_carga_la_cartera_correcta(cliente, esc_id):
    sintetica, ead, pd, rho = REFERENCIAS[esc_id]
    p = _preparar(cliente, esc_id)
    c = p["cartera"]
    assert c["numero_creditos"] == 200
    assert c["es_sintetica"] is sintetica
    assert c["ead_total"] == pytest.approx(ead, abs=0.01)
    assert c["pd_media_ponderada_ead"] == pytest.approx(pd, abs=5e-5)
    assert c["rho_media"] == pytest.approx(rho, abs=5e-4)
    assert p["configuracion"]["cartera_id"] == c["id"]
    assert p["configuracion"] == {"cartera_id": c["id"], **escenario_base(esc_id).configuracion()}
    # la cartera es real en el almacén y se lista con las demás
    assert c["id"] in {x["id"] for x in cliente.get("/api/v1/portfolios").json()}


def test_normal_usa_el_generador_sintetico_con_semilla(cliente):
    p = _preparar(cliente, "normal")
    directa = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 200, "semilla": 123456789}).json()
    a = cliente.get(f"/api/v1/portfolios/{p['cartera']['id']}/credits", params={"limite": 500}).json()["creditos"]
    b = cliente.get(f"/api/v1/portfolios/{directa['id']}/credits", params={"limite": 500}).json()["creditos"]
    assert a == b


def test_csv_del_escenario_coincide_con_el_archivo(cliente):
    from app.config import DIR_ESCENARIOS
    p = _preparar(cliente, "banca_rota")
    creditos = cliente.get(f"/api/v1/portfolios/{p['cartera']['id']}/credits", params={"limite": 500}).json()["creditos"]
    primera = (DIR_ESCENARIOS / "escenario_banca_rota.csv").read_text().splitlines()[1].split(",")
    assert creditos[0] == {"identificador": primera[0], "ead": float(primera[1]), "pd": float(primera[2]), "rho": float(primera[3])}


def test_preparar_es_idempotente_y_no_duplica_carteras(cliente):
    a = _preparar(cliente, "bajo")
    b = _preparar(cliente, "bajo")
    assert a["cartera"]["id"] == b["cartera"]["id"]
    assert a["cartera_creada"] is True and b["cartera_creada"] is False
    assert len(cliente.get("/api/v1/portfolios").json()) == 1


def test_csv_ausente_da_error_comprensible(cliente, monkeypatch, tmp_path):
    monkeypatch.setattr(cu, "DIR_ESCENARIOS", tmp_path / "no-existe")
    r = cliente.post("/api/v1/scenarios/bajo/prepare")
    assert r.status_code == 422
    assert "escenario_bajo.csv" in r.json()["mensaje"]
    assert cliente.get("/api/v1/portfolios").json() == []


def test_csv_alterado_crea_cartera_nueva_sin_modificar_la_anterior(cliente, monkeypatch, tmp_path):
    from app.config import DIR_ESCENARIOS
    original = _preparar(cliente, "bajo")["cartera"]
    copia = tmp_path / "esc"
    copia.mkdir()
    texto = (DIR_ESCENARIOS / "escenario_bajo.csv").read_text().replace("C-0001,29253.25", "C-0001,29253.26")
    (copia / "escenario_bajo.csv").write_text(texto)
    monkeypatch.setattr(cu, "DIR_ESCENARIOS", copia)
    nueva = _preparar(cliente, "bajo")["cartera"]
    assert nueva["id"] != original["id"]
    assert cliente.get(f"/api/v1/portfolios/{original['id']}").json()["ead_total"] == original["ead_total"]


# Ejecución --------------------------------------------------------------------------------------
@pytest.mark.parametrize("esc_id", list(REFERENCIAS))
def test_los_tres_escenarios_se_ejecutan_e_historial_y_comparacion(cliente, esc_id):
    """Versión rápida (5 000 escenarios) de la corrida real con los parámetros del escenario."""
    cfg = {**_preparar(cliente, esc_id)["configuracion"], "escenarios": 5_000}
    r = cliente.post("/api/v1/simulations", json={**cfg, "aceptar_advertencia_calidad": True})
    assert r.status_code == 202, r.text
    fin = _esperar(cliente, r.json()["id"])
    assert fin["estado"] == "completada"
    assert fin["configuracion"]["severidad"] == cfg["severidad"]
    assert fin["id"] in {s["id"] for s in cliente.get("/api/v1/simulations").json()}
    res = cliente.get(f"/api/v1/simulations/{fin['id']}/results").json()["resultado"]
    assert res["indicadores"]["expected_shortfall"] >= res["indicadores"]["var"] > 0


@pytest.mark.lenta
def test_corridas_de_referencia_coinciden_con_el_informe(cliente):
    """100 000 escenarios, semilla 123456789, confianza 0,99: VaR y ES como % de la EAD del informe."""
    informe = {"normal": (0.0678, 0.0853), "bajo": (0.0093, 0.0114), "banca_rota": (0.7142, 0.7754)}
    for esc_id, (var, es) in informe.items():
        cfg = _preparar(cliente, esc_id)["configuracion"]
        sim = cliente.post("/api/v1/simulations", json={**cfg, "aceptar_advertencia_calidad": True}).json()
        fin = _esperar(cliente, sim["id"], limite=600)
        ind = fin["indicadores"]
        assert ind["var"] / ind["ead_total"] == pytest.approx(var, abs=5e-5)
        assert ind["expected_shortfall"] / ind["ead_total"] == pytest.approx(es, abs=5e-5)


# Escenarios personalizados ----------------------------------------------------------------------
def _config(cartera_id, **cambios):
    base = {"cartera_id": cartera_id, "escenarios": 20_000, "confianza": 0.995, "semilla": 42,
            "severidad": {"xi": 1.5, "lam": 0.8, "gamma": -0.5, "delta": 1.2}}
    return {**base, **cambios}


def test_crear_listar_y_eliminar_personalizado(cliente):
    cid = _preparar(cliente, "normal")["cartera"]["id"]
    r = cliente.post("/api/v1/scenarios/custom", json={"nombre": "Estrés moderado", "descripcion": "ξ = 1,5",
                                                       "configuracion": _config(cid)})
    assert r.status_code == 201, r.text
    creado = r.json()
    assert creado["configuracion"] == _config(cid)
    assert [e["nombre"] for e in cliente.get("/api/v1/scenarios/custom").json()] == ["Estrés moderado"]
    # los escenarios base no cambian
    assert cliente.get("/api/v1/scenarios").json() == cu.listar_escenarios_base()
    assert cliente.delete(f"/api/v1/scenarios/custom/{creado['id']}").status_code == 204
    assert cliente.get("/api/v1/scenarios/custom").json() == []
    assert cliente.delete(f"/api/v1/scenarios/custom/{creado['id']}").status_code == 404


def test_personalizado_no_evade_los_limites(cliente):
    cid = _preparar(cliente, "normal")["cartera"]["id"]
    casos = [
        ({"escenarios": 1_000_001}, "configuracion.escenarios"),
        ({"confianza": 0.97}, "configuracion.confianza"),
        ({"semilla": 2**32}, "configuracion.semilla"),
        ({"severidad": {"xi": 0, "lam": 1, "gamma": 0, "delta": 0.01}}, "configuracion.severidad.delta"),
        ({"severidad": {"xi": 45, "lam": 1, "gamma": 0, "delta": 1}}, "configuracion.severidad.xi"),
    ]
    for cambio, campo in casos:
        r = cliente.post("/api/v1/scenarios/custom", json={"nombre": "X", "configuracion": _config(cid, **cambio)})
        assert r.status_code == 422, (cambio, r.text)
        assert campo in {e["campo"] for e in r.json()["errores"]}, r.json()
    assert cliente.get("/api/v1/scenarios/custom").json() == []


def test_personalizado_con_cartera_inexistente_404(cliente):
    r = cliente.post("/api/v1/scenarios/custom", json={"nombre": "X", "configuracion": _config("no-existe")})
    assert r.status_code == 404


def test_personalizado_supera_capacidad_del_generador(cliente):
    cid = cliente.post("/api/v1/portfolios", json={
        "nombre": "Grande", "contenido_csv": "identificador,EAD,PD,rho\n" + "".join(
            f"G{i},1000,0.02,0.1\n" for i in range(4000))}).json()["id"]
    r = cliente.post("/api/v1/scenarios/custom", json={"nombre": "X", "configuracion": _config(cid, escenarios=1_000_000)})
    assert r.status_code == 422 and "periodo del LCG" in r.json()["mensaje"]


def test_personalizado_nombre_duplicado_o_de_escenario_base(cliente):
    cid = _preparar(cliente, "normal")["cartera"]["id"]
    assert cliente.post("/api/v1/scenarios/custom", json={"nombre": "Mío", "configuracion": _config(cid)}).status_code == 201
    r = cliente.post("/api/v1/scenarios/custom", json={"nombre": "mío", "configuracion": _config(cid)})
    assert r.status_code == 409 and r.json()["codigo"] == "escenario_duplicado"
    r = cliente.post("/api/v1/scenarios/custom", json={"nombre": "BAJO - Cartera saludable", "configuracion": _config(cid)})
    assert r.status_code == 409
