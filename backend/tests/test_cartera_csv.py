import pytest

from app.errores import ErrorDominio, ValidacionCSV
from app.services.cartera_csv import parsear_cartera_csv


def test_carga_valida_coma():
    texto = "identificador,EAD,PD,rho\nA1,1000,0.02,0.1\nA2,2500.5,0.05,0.2\n"
    creditos = parsear_cartera_csv(texto)
    assert [c.identificador for c in creditos] == ["A1", "A2"]
    assert creditos[1].ead == 2500.5


def test_carga_valida_punto_y_coma_con_decimal_coma():
    texto = "identificador;EAD;PD;rho\nB1;1000,5;0,02;0,1\n"
    c = parsear_cartera_csv(texto)[0]
    assert c.ead == 1000.5 and c.pd == 0.02


def test_errores_por_fila_se_reportan_todos():
    texto = (
        "identificador,EAD,PD,rho\n"
        "A1,-5,0.02,0.1\n"       # EAD inválida
        "A2,1000,1.5,0.1\n"      # PD fuera de rango
        "A3,1000,0.02,1\n"       # ρ = 1
        "A1,1000,0.02,0.1\n"     # duplicado
        "A4,abc,0.02,0.1\n"      # no numérico
    )
    with pytest.raises(ValidacionCSV) as exc:
        parsear_cartera_csv(texto)
    filas = {e["fila"]: e["campo"] for e in exc.value.errores}
    assert filas == {2: "EAD", 3: "PD", 4: "rho", 5: "identificador", 6: "EAD"}


def test_faltan_columnas():
    with pytest.raises(ErrorDominio, match="rho"):
        parsear_cartera_csv("identificador,EAD,PD\nA1,1,0.1\n")


def test_archivo_vacio():
    with pytest.raises(ErrorDominio):
        parsear_cartera_csv("")


# --- Casos de borde añadidos (ronda 2) ---------------------------------------

def _errores_de(texto):
    with pytest.raises(ValidacionCSV) as exc:
        parsear_cartera_csv(texto)
    return {(e["fila"], e["campo"]) for e in exc.value.errores}


def test_pd_cero_exacto_se_rechaza():
    assert _errores_de("identificador,EAD,PD,rho\nA1,1000,0,0.1\n") == {(2, "PD")}


def test_pd_uno_exacto_se_rechaza():
    assert _errores_de("identificador,EAD,PD,rho\nA1,1000,1,0.1\n") == {(2, "PD")}


def test_rho_cero_es_valido():
    # ρ = 0 está en el dominio [0, 1): el crédito debe cargarse.
    c = parsear_cartera_csv("identificador,EAD,PD,rho\nA1,1000,0.02,0\n")[0]
    assert c.rho == 0.0


def test_ead_cero_se_rechaza():
    assert _errores_de("identificador,EAD,PD,rho\nA1,0,0.02,0.1\n") == {(2, "EAD")}


def test_identificador_vacio_se_rechaza():
    assert _errores_de("identificador,EAD,PD,rho\n ,1000,0.02,0.1\n") == {(2, "identificador")}


def test_bom_utf8_en_la_cabecera_se_acepta():
    # Excel suele guardar CSV con BOM. El BOM no debe impedir leer las columnas.
    texto = "\ufeffidentificador,EAD,PD,rho\nA1,1000,0.02,0.1\n"
    assert [c.identificador for c in parsear_cartera_csv(texto)] == ["A1"]


def test_bom_utf8_con_punto_y_coma_y_decimal_coma():
    # El BOM tampoco debe alterar la detección del separador ';' ni la decimal coma.
    texto = "\ufeffidentificador;EAD;PD;rho\nB1;1000,5;0,02;0,1\n"
    c = parsear_cartera_csv(texto)[0]
    assert c.identificador == "B1" and c.ead == 1000.5


def test_limite_de_creditos_exacto_se_acepta(monkeypatch):
    monkeypatch.setattr("app.services.cartera_csv.MAX_CREDITOS_CSV", 2)
    texto = "identificador,EAD,PD,rho\nA1,1,0.1,0.1\nA2,1,0.1,0.1\n"
    assert len(parsear_cartera_csv(texto)) == 2


def test_limite_de_creditos_superado_se_rechaza(monkeypatch):
    monkeypatch.setattr("app.services.cartera_csv.MAX_CREDITOS_CSV", 2)
    texto = "identificador,EAD,PD,rho\nA1,1,0.1,0.1\nA2,1,0.1,0.1\nA3,1,0.1,0.1\n"
    with pytest.raises(ErrorDominio, match="máximo de 2"):
        parsear_cartera_csv(texto)


def test_tamano_maximo_de_bytes_se_rechaza(monkeypatch):
    monkeypatch.setattr("app.services.cartera_csv.MAX_BYTES_CSV", 40)
    texto = "identificador,EAD,PD,rho\nA1,1000,0.02,0.1\n"
    with pytest.raises(ErrorDominio, match="tamaño máximo"):
        parsear_cartera_csv(texto)
