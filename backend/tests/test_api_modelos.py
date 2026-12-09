"""Descripción de los modelos para la interfaz (ronda 3, A10)."""

import re

import pytest
from fastapi.testclient import TestClient

from app.config import LCG_A, LCG_C, LCG_M
from app.main import crear_app

CADENA = ["lcg", "normal", "incumplimiento", "johnson_su", "perdida", "var", "es"]


@pytest.fixture(scope="module")
def datos(tmp_path_factory):
    with TestClient(crear_app(tmp_path_factory.mktemp("datos"))) as c:
        return c.get("/api/v1/models").json()


def test_todos_los_modelos_tienen_los_campos_nuevos(datos):
    for m in datos["modelos"]:
        assert isinstance(m["formula_latex"], str) and m["formula_latex"].strip()
        assert set(m["etapa"]) == {"numero", "nombre"} and 1 <= m["etapa"]["numero"] <= 7
        assert m["uso"] in ("calculo", "explicativa")
        assert isinstance(m["relaciones"], list)
        assert m["formula"].strip()                       # el campo anterior se conserva


def test_ids_unicos_y_relaciones_validas(datos):
    ids = [m["id"] for m in datos["modelos"]]
    assert len(ids) == len(set(ids))
    for m in datos["modelos"]:
        assert set(m["relaciones"]) <= set(ids) and m["id"] not in m["relaciones"]


def test_cadena_de_calculo_en_orden_y_conectada(datos):
    por_id = {m["id"]: m for m in datos["modelos"]}
    calculo = [m["id"] for m in datos["modelos"] if m["uso"] == "calculo"]
    assert calculo == CADENA
    etapas = [por_id[i]["etapa"]["numero"] for i in CADENA]
    assert etapas == sorted(etapas) and etapas[0] == 1 and etapas[-1] == 7
    for origen, destino in [("lcg", "normal"), ("normal", "incumplimiento"), ("normal", "johnson_su"),
                            ("incumplimiento", "perdida"), ("johnson_su", "perdida"), ("perdida", "var"),
                            ("perdida", "es"), ("var", "es")]:
        assert destino in por_id[origen]["relaciones"]


def test_probabilidad_condicional_es_explicativa(datos):
    m = next(m for m in datos["modelos"] if m["id"] == "probabilidad_condicional")
    assert m["uso"] == "explicativa" and m["etapa"]["numero"] == 3


def test_latex_con_llaves_y_delimitadores_equilibrados(datos):
    for m in datos["modelos"]:
        s = m["formula_latex"].replace(r"\{", "").replace(r"\}", "")
        assert s.count("{") == s.count("}"), m["id"]
        assert len(re.findall(r"\\left", s)) == len(re.findall(r"\\right", s)), m["id"]


def test_formulas_coinciden_con_lo_implementado(datos):
    por_id = {m["id"]: m for m in datos["modelos"]}
    assert por_id["lcg"]["parametros"] == {"a": LCG_A, "c": LCG_C, "m": LCG_M}
    assert r"\bmod m" in por_id["lcg"]["formula_latex"] and "X_n + 1/2" in por_id["lcg"]["formula_latex"]
    assert por_id["normal"]["formula_latex"] == r"Z = \Phi^{-1}(U)"
    assert r"\lceil \alpha N \rceil" in por_id["var"]["formula_latex"]
    assert r"(L_s - \mathrm{VaR}_\alpha)^+" in por_id["es"]["formula_latex"]
    assert r"\frac{1}{1+e^{-Y}}" in por_id["johnson_su"]["formula_latex"]


def test_no_se_mencionan_metodos_no_implementados(datos):
    texto = str(datos).lower()
    for prohibido in ("box", "muller", "aceptación", "aceptacion", "rechazo", "marsaglia", "polar"):
        assert prohibido not in texto, prohibido


def test_severidad_sigue_declarada_no_calibrada(datos):
    assert "NO CALIBRADOS" in datos["parametros_por_defecto"]["severidad_johnson_su"]["nota"]
