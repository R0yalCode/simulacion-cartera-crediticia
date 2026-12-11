"""Política numérica de entradas: dominio, precisión, NaN/Infinity, números enormes y protecciones."""

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import SEVERIDAD_LIMITES
from app.domain.modelo import ParametrosSeveridad, lgd_desde_normal
from app.errores import ErrorDominio, ValidacionCSV
from app.main import crear_app
from app.services.cartera_csv import parsear_cartera_csv
from app.validation.entradas import NumeroInvalido, analizar_literal, leer_numero, verificar_literales_json


@pytest.fixture()
def cliente(tmp_path):
    with TestClient(crear_app(tmp_path / "datos")) as c:
        yield c


@pytest.fixture()
def cartera_id(cliente):
    return cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 10, "semilla": 1}).json()["id"]


def _cuerpo(cartera_id, **cambios):
    sev = {"xi": 0, "lam": 1, "gamma": 0, "delta": 1, **cambios.pop("severidad", {})}
    return {"cartera_id": cartera_id, "escenarios": 1000, "confianza": 0.99, "semilla": 1, "severidad": sev, **cambios}


def _post_crudo(cliente, texto):
    return cliente.post("/api/v1/simulations", content=texto, headers={"content-type": "application/json"})


def _campos(r):
    assert r.status_code == 422, r.text
    cuerpo = r.json()
    assert cuerpo["codigo"] == "dato_invalido" and cuerpo["mensaje"]
    return {e["campo"]: e["mensaje"] for e in cuerpo["errores"]}


# 8.2 Valores válidos --------------------------------------------------------------------------
@pytest.mark.parametrize("pd", ["0.01", "0.5"])
@pytest.mark.parametrize("rho", ["0", "0.5"])
def test_csv_pd_y_rho_validos(pd, rho):
    c = parsear_cartera_csv(f"identificador,EAD,PD,rho\nA,1500.75,{pd},{rho}\n")[0]
    assert (c.pd, c.rho, c.ead) == (float(pd), float(rho), 1500.75)


@pytest.mark.parametrize("xi", [-2, 0, 2.5])
def test_api_valores_validos(cliente, cartera_id, xi):
    r = cliente.post("/api/v1/simulations", json=_cuerpo(cartera_id, semilla=123456789, severidad={"xi": xi},
                                                         aceptar_advertencia_calidad=True))
    assert r.status_code == 202, r.text
    assert r.json()["configuracion"]["severidad"]["xi"] == xi
    assert r.json()["configuracion"]["confianza"] == 0.99


@pytest.mark.parametrize("confianza", [0.95, 0.99, 0.995])
def test_confianzas_permitidas(cliente, cartera_id, confianza):
    r = cliente.post("/api/v1/simulations", json=_cuerpo(cartera_id, confianza=confianza, aceptar_advertencia_calidad=True))
    assert r.status_code == 202, r.text


# 8.3 Valores inválidos: CSV (PD, ρ, EAD) ----------------------------------------------------
@pytest.mark.parametrize("pd,fragmento", [
    ("0", "(0, 1)"), ("1", "(0, 1)"), ("45", "(0, 1)"), ("-0.1", "(0, 1)"),
    ("NaN", "no es un número válido"), ("nan", "no es un número válido"), ("Infinity", "no es un número válido"),
    ("inf", "no es un número válido"), ("-Infinity", "no es un número válido"), ("", "obligatorio"),
    ("0.999999999999999999", "cifras significativas"), ("1e9999", "no es finito"),
    ("0.123456789", "8 decimales"), ("0x1p-3", "no es un número válido"), ("0_5", "no es un número válido"),
    ("1" * 40, "demasiado largo"),
])
def test_csv_pd_invalida(pd, fragmento):
    with pytest.raises(ValidacionCSV) as exc:
        parsear_cartera_csv(f"identificador,EAD,PD,rho\nA,1000,{pd},0.1\n")
    [error] = exc.value.errores
    assert error["campo"] == "PD" and fragmento in error["mensaje"], error


@pytest.mark.parametrize("rho", ["1", "45", "-0.01", "0.1234567"])
def test_csv_rho_invalida(rho):
    with pytest.raises(ValidacionCSV) as exc:
        parsear_cartera_csv(f"identificador,EAD,PD,rho\nA,1000,0.02,{rho}\n")
    assert [e["campo"] for e in exc.value.errores] == ["rho"]


@pytest.mark.parametrize("ead", ["-100", "0", "100000000000000000000000", "999999999999999999999999999",
                                 "1e9999", "10000000000.01", "100.123"])
def test_csv_ead_invalida(ead):
    with pytest.raises(ValidacionCSV) as exc:
        parsear_cartera_csv(f"identificador,EAD,PD,rho\nA,{ead},0.02,0.1\n")
    assert [e["campo"] for e in exc.value.errores] == ["EAD"]


def test_csv_ead_maxima_es_valida():
    assert parsear_cartera_csv("identificador,EAD,PD,rho\nA,10000000000,0.02,0.1\n")[0].ead == 1e10


def test_csv_varios_errores_en_la_misma_fila_se_listan_todos():
    with pytest.raises(ValidacionCSV) as exc:
        parsear_cartera_csv("identificador,EAD,PD,rho\nA,-1,0,1\n")
    assert [e["campo"] for e in exc.value.errores] == ["EAD", "PD", "rho"]


def test_csv_decimal_coma_con_politica():
    assert parsear_cartera_csv("identificador;EAD;PD;rho\nA;1000,5;0,02;0,1\n")[0].pd == 0.02
    with pytest.raises(ValidacionCSV):
        parsear_cartera_csv("identificador;EAD;PD;rho\nA;1000,5;0,999999999999999999;0,1\n")


def test_mensaje_nombra_variable_y_rango():
    with pytest.raises(NumeroInvalido) as exc:
        leer_numero("45", "pd", "PD")
    assert exc.value.mensaje == "PD = 45 está fuera del rango permitido (0, 1)."


# 8.3 Valores inválidos: API ---------------------------------------------------------------------
@pytest.mark.parametrize("cambio,campo", [
    ({"semilla": -1}, "semilla"),
    ({"semilla": 4294967296}, "semilla"),
    ({"escenarios": 999}, "escenarios"),
    ({"escenarios": 1000001}, "escenarios"),
    ({"escenarios": 100000000000000000000000}, "escenarios"),
    ({"escenarios": 1000.0}, "escenarios"),
    ({"escenarios": "1000"}, "escenarios"),
    ({"escenarios": True}, "escenarios"),
    ({"escenarios": None}, "escenarios"),
    ({"confianza": 45}, "confianza"),
    ({"confianza": 1}, "confianza"),
    ({"confianza": 0.97}, "confianza"),
    ({"confianza": "0.99"}, "confianza"),
    ({"severidad": {"lam": 0}}, "severidad.lam"),
    ({"severidad": {"lam": -500}}, "severidad.lam"),
    ({"severidad": {"lam": 100.5}}, "severidad.lam"),
    ({"severidad": {"delta": 0.01}}, "severidad.delta"),
    ({"severidad": {"delta": 0}}, "severidad.delta"),
    ({"severidad": {"xi": 999999999999999999999999999}}, "severidad.xi"),
    ({"severidad": {"gamma": -45}}, "severidad.gamma"),
    ({"severidad": {"xi": 0.1234567}}, "severidad.xi"),
    ({"severidad": {"lambda": 2}}, "severidad.lambda"),
    ({"extra": 1}, "extra"),
])
def test_api_rechaza_fuera_de_dominio(cliente, cartera_id, cambio, campo):
    campos = _campos(cliente.post("/api/v1/simulations", json=_cuerpo(cartera_id, **cambio)))
    assert campo in campos, campos


@pytest.mark.parametrize("literal", ["NaN", "Infinity", "-Infinity"])
def test_api_rechaza_constantes_no_finitas(cliente, cartera_id, literal):
    texto = f'{{"cartera_id": "{cartera_id}", "severidad": {{"xi": {literal}, "lam": 1, "gamma": 0, "delta": 1}}}}'
    campos = _campos(_post_crudo(cliente, texto))
    assert "no es un número finito" in campos["severidad.xi"]


@pytest.mark.parametrize("literal,fragmento", [
    ("0.999999999999999999", "cifras significativas"),
    ("1e9999", "no es finito"),
    ("1" * 40, "demasiado largo"),
])
def test_api_rechaza_literales_que_json_redondearia_en_silencio(cliente, cartera_id, literal, fragmento):
    campos = _campos(_post_crudo(cliente, f'{{"cartera_id": "{cartera_id}", "confianza": {literal}}}'))
    assert fragmento in campos["confianza"], campos


def test_api_campo_vacio_obligatorio(cliente):
    campos = _campos(cliente.post("/api/v1/simulations", json={"escenarios": 1000}))
    assert campos["cartera_id"] == "es obligatorio"


@pytest.mark.parametrize("campo", ["escenarios", "semilla", "confianza"])
def test_api_campo_null_es_obligatorio(cliente, cartera_id, campo):
    cuerpo = {"cartera_id": cartera_id, "escenarios": 1000, campo: None}
    assert _campos(cliente.post("/api/v1/simulations", json=cuerpo))[campo].startswith("es obligatorio")


def test_numero_de_miles_de_cifras_no_bloquea(cliente):
    r = _post_crudo(cliente, '{"cartera_id": "x", "escenarios": ' + "9" * 5000 + "}")
    assert r.status_code == 422


def test_cartera_sintetica_fuera_de_rango(cliente):
    assert "numero_creditos" in _campos(cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 1001}))
    assert "numero_creditos" in _campos(cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 9}))
    assert "semilla" in _campos(cliente.post("/api/v1/portfolios/sintetica", json={"semilla": 4294967296}))


def test_inspeccion_json_ignora_textos_y_cuerpo_malformado():
    verificar_literales_json(b'{"nombre": "NaN 1e9999 0.999999999999999999"}')
    verificar_literales_json(b"{malo")
    with pytest.raises(NumeroInvalido) as exc:
        verificar_literales_json(b'{"a": [1, {"b": NaN}]}')
    assert exc.value.campo == "a.1.b"


def test_analizar_literal_conserva_el_valor_exacto():
    assert str(analizar_literal("0.995", "c")) == "0.995"
    assert str(analizar_literal("123456789012345", "c")) == "123456789012345"
    with pytest.raises(NumeroInvalido):
        analizar_literal("1234567890123456", "c")


# Johnson SU: límites operativos -------------------------------------------------------------
def test_esquinas_de_severidad_no_desbordan_y_lgd_en_0_1():
    z = np.array([-6.338, -1.0, 0.0, 1.0, 6.338])  # |Z| máximo que produce el LCG
    xi_min, xi_max, _ = SEVERIDAD_LIMITES["xi"]
    g_min, g_max, _ = SEVERIDAD_LIMITES["gamma"]
    d_min = SEVERIDAD_LIMITES["delta"][0]
    with np.errstate(over="raise", invalid="raise"):
        for xi in (xi_min, xi_max):
            for gamma in (g_min, g_max):
                lgd = lgd_desde_normal(z, ParametrosSeveridad(xi=xi, lam=100.0, gamma=gamma, delta=d_min))
                assert np.all(np.isfinite(lgd)) and np.all((lgd >= 0) & (lgd <= 1))


@pytest.mark.parametrize("kwargs", [
    dict(xi=20.5, lam=1, gamma=0, delta=1), dict(xi=0, lam=101, gamma=0, delta=1),
    dict(xi=0, lam=1, gamma=10.5, delta=1), dict(xi=0, lam=1, gamma=0, delta=0.04),
    dict(xi=0, lam=1, gamma=0, delta=float("inf")),
])
def test_dominio_rechaza_severidad_fuera_de_limites_operativos(kwargs):
    with pytest.raises(ErrorDominio):
        ParametrosSeveridad(**kwargs)


# Protecciones del sistema -------------------------------------------------------------------
def test_cuerpo_demasiado_grande_413(cliente):
    from app.config import MAX_BYTES_PETICION
    r = cliente.post("/api/v1/portfolios", content=b"x" * (MAX_BYTES_PETICION + 1),
                     headers={"content-type": "application/json"})
    assert r.status_code == 413 and r.json()["codigo"] == "cuerpo_demasiado_grande"


def test_cuerpo_por_bloques_sin_content_length_413(tmp_path):
    """Sin Content-Length el middleware cuenta los bytes y corta al superar el límite."""
    import asyncio
    from app.config import MAX_BYTES_PETICION
    app = crear_app(tmp_path / "datos")
    trozo = b"x" * 1_000_000
    pendientes = [trozo] * (MAX_BYTES_PETICION // len(trozo) + 2)
    enviados = []

    async def recibir():
        return {"type": "http.request", "body": pendientes.pop(), "more_body": bool(pendientes)}

    async def enviar(mensaje):
        enviados.append(mensaje)

    alcance = {"type": "http", "method": "POST", "path": "/api/v1/portfolios", "headers": [(b"content-type", b"application/json")],
               "query_string": b"", "http_version": "1.1", "scheme": "http", "server": ("t", 80), "client": ("c", 1), "root_path": ""}
    asyncio.run(app(alcance, recibir, enviar))
    assert enviados[0]["status"] == 413
    assert b"cuerpo_demasiado_grande" in enviados[1]["body"]
    assert len(pendientes) >= 1  # no leyó todo el cuerpo


def test_mensajes_de_rango_incluyen_el_rango_y_simbolos(cliente, cartera_id):
    campos = _campos(cliente.post("/api/v1/simulations", json=_cuerpo(cartera_id, escenarios=999, confianza=45,
                                                                       severidad={"delta": 0.001})))
    assert campos["escenarios"] == "debe ser mayor o igual que 1000 (rango permitido: [1000, 1000000])"
    assert campos["confianza"] == "debe ser uno de 0.95, 0.99, 0.995."
    assert campos["severidad.delta"] == "δ = 0.001 está fuera del rango permitido [0.05, 100]."
    with pytest.raises(ValidacionCSV) as exc:
        parsear_cartera_csv("identificador,EAD,PD,rho\nA,100,0.5,1\n")
    assert exc.value.errores[0]["mensaje"] == "ρ = 1 está fuera del rango permitido [0, 1)."


def test_cola_llena_409(cliente, cartera_id, monkeypatch):
    from app.services import casos_uso as cu
    monkeypatch.setattr(cu, "MAX_SIMULACIONES_ACTIVAS", 0)
    r = cliente.post("/api/v1/simulations", json=_cuerpo(cartera_id, aceptar_advertencia_calidad=True))
    assert r.status_code == 409 and r.json()["codigo"] == "cola_llena"
    assert cliente.get("/api/v1/simulations").json() == []


def test_limites_publicados(cliente):
    lim = cliente.get("/api/v1/limits").json()
    v = lim["variables"]
    assert v["pd"]["rango"] == "(0, 1)" and v["rho"]["rango"] == "[0, 1)"
    assert v["confianza"]["permitidos"] == [0.95, 0.99, 0.995]
    assert (v["escenarios"]["minimo"], v["escenarios"]["maximo"]) == (1000, 1000000)
    assert (v["semilla"]["minimo"], v["semilla"]["maximo"]) == (0, 4294967295)
    assert (v["numero_creditos"]["minimo"], v["numero_creditos"]["maximo"]) == (10, 1000)
    assert v["delta"]["minimo"] == 0.05 and v["lam"]["min_inclusivo"] is False
    assert lim["digitos_significativos_max"] == 15
