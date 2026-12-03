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
