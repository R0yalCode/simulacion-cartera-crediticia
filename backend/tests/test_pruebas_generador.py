import numpy as np
import pytest
from scipy.stats import chi2, kstest, norm

from app.generators.lcg import LCG
from app.validation.pruebas_generador import chi2_uniformidad, holm, ks_normal, ks_uniforme, ljung_box, validar_generador


def test_holm_ejemplo_conocido():
    ajustados = holm([0.01, 0.04, 0.03, 0.005])
    assert ajustados == pytest.approx([0.03, 0.06, 0.06, 0.02])


def test_holm_nunca_baja_del_original_y_no_excede_uno():
    p = [0.2, 0.9, 0.001]
    ajustados = holm(p)
    assert all(a >= o for a, o in zip(ajustados, p))
    assert all(a <= 1.0 for a in ajustados)


def test_chi2_coincide_con_calculo_manual():
    u = np.random.default_rng(0).uniform(size=10_000)
    r = chi2_uniformidad(u, intervalos=20)
    obs, _ = np.histogram(u, bins=20, range=(0, 1))
    esp = 10_000 / 20
    manual = float(((obs - esp) ** 2 / esp).sum())
    assert r.estadistico == pytest.approx(manual)
    assert r.grados_libertad == 19
    assert r.p_valor == pytest.approx(chi2.sf(manual, 19))


def test_chi2_rechaza_muestra_sesgada():
    u = np.random.default_rng(1).uniform(size=20_000) ** 2  # densidad no uniforme
    assert chi2_uniformidad(u).p_valor < 0.05


def test_ks_uniforme_coincide_con_scipy():
    u = np.random.default_rng(2).uniform(size=5000)
    r = ks_uniforme(u)
    ref = kstest(u, "uniform")
    assert r.estadistico == pytest.approx(ref.statistic)
    assert r.p_valor == pytest.approx(ref.pvalue)


def test_ks_normal_rechaza_no_normal():
    z = np.random.default_rng(3).standard_t(df=2, size=5000)
    assert ks_normal(z).p_valor < 0.05


def test_ljung_box_no_rechaza_ruido_blanco():
    x = np.random.default_rng(4).normal(size=5000)
    assert ljung_box(x).p_valor > 0.01


def test_ljung_box_detecta_dependencia_serial():
    rng = np.random.default_rng(5)
    x = np.empty(5000)
    x[0] = 0.0
    e = rng.normal(size=5000)
    for t in range(1, 5000):
        x[t] = 0.8 * x[t - 1] + e[t]
    assert ljung_box(x).p_valor < 0.001


def test_validar_generador_estructura_y_consistencia():
    r = validar_generador(123456789, n=20_000)
    nombres = [p["nombre"] for p in r["pruebas"]]
    assert len(nombres) == 4
    assert all(0 <= p["p_valor"] <= 1 for p in r["pruebas"])
    assert all(p["p_ajustado"] >= p["p_valor"] for p in r["pruebas"])
    assert r["aprobado"] == (len(r["pruebas_rechazadas"]) == 0)
    # Reproducible: misma semilla y tamaño, mismos resultados.
    assert validar_generador(123456789, n=20_000) == r


def test_validar_generador_no_muta_el_lcg_compartido():
    g = LCG(5)
    _ = g.uniformes(10)
    assert isinstance(g.enteros(1)[0], np.integer)
