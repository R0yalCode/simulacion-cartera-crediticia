import numpy as np
import pytest

from app.risk.metricas import convergencia, ecdf, es_empirico, estadisticas, histograma, var_empirico


def test_var_es_el_estadistico_de_orden_ceil_alfa_n():
    perdidas = np.arange(1, 101, dtype=float)  # 1..100
    # k = ⌈0,99·100⌉ = 99 → VaR = L_(99) = 99
    assert var_empirico(perdidas, 0.99) == 99.0


def test_var_no_entero_redondea_hacia_arriba():
    perdidas = np.arange(1, 11, dtype=float)  # N = 10
    # k = ⌈0,95·10⌉ = ⌈9,5⌉ = 10 → VaR = 10
    assert var_empirico(perdidas, 0.95) == 10.0


def test_var_con_redondeo_numerico_no_salta_un_puesto():
    perdidas = np.arange(1, 100_001, dtype=float)  # N = 100 000
    # 0,99·100 000 = 99 000 exacto; sin corrección numérica daría k = 99 001.
    assert var_empirico(perdidas, 0.99) == 99_000.0


def test_var_constante_con_empates():
    perdidas = np.full(50, 3.0)
    assert var_empirico(perdidas, 0.99) == 3.0
    assert es_empirico(perdidas, 0.99) == pytest.approx(3.0)


def test_var_con_empates_es_valor_observado():
    perdidas = np.array([0, 0, 0, 1, 1, 1, 1, 5, 5, 9], dtype=float)
    v = var_empirico(perdidas, 0.8)
    assert v in perdidas


def test_es_coincide_con_integral_de_la_cuantil_empirica():
    # ES exacto: (1/(1−α)) ∫_α^1 q(u) du, con q(u) = L_(⌈uN⌉), calculado por malla fina.
    rng = np.random.default_rng(0)
    perdidas = np.round(rng.gamma(2.0, 3.0, size=37), 1)  # incluye empates
    alfa = 0.9
    orden = np.sort(perdidas)
    n = orden.size
    u = (np.arange(2_000_000) + 0.5) / 2_000_000
    u = alfa + (1 - alfa) * u
    q = orden[np.clip(np.ceil(u * n).astype(int) - 1, 0, n - 1)]
    exacto = q.mean()
    assert es_empirico(perdidas, alfa) == pytest.approx(exacto, rel=1e-5)


def test_es_mayor_o_igual_que_var():
    rng = np.random.default_rng(1)
    perdidas = rng.exponential(10.0, size=5000)
    for alfa in (0.5, 0.9, 0.99):
        assert es_empirico(perdidas, alfa) >= var_empirico(perdidas, alfa)


def test_var_es_monotono_en_alfa():
    rng = np.random.default_rng(2)
    perdidas = rng.lognormal(size=2000)
    valores = [var_empirico(perdidas, a) for a in (0.5, 0.8, 0.95, 0.99)]
    assert valores == sorted(valores)


def test_alfa_fuera_de_rango_se_rechaza():
    with pytest.raises(ValueError):
        var_empirico(np.ones(10), 1.0)
    with pytest.raises(ValueError):
        es_empirico(np.ones(10), 0.0)


def test_estadisticas_basicas():
    perdidas = np.array([1.0, 2.0, 3.0, 4.0])
    e = estadisticas(perdidas, 0.99)
    assert e["perdida_esperada"] == pytest.approx(2.5)
    assert e["perdida_minima"] == 1.0 and e["perdida_maxima"] == 4.0
    assert e["desviacion_estandar"] == pytest.approx(np.std(perdidas, ddof=1))


def test_convergencia_termina_con_la_muestra_completa():
    rng = np.random.default_rng(3)
    perdidas = rng.uniform(size=5000)
    c = convergencia(perdidas, 0.99, puntos=10)
    assert c["escenarios"][-1] == 5000
    assert c["var"][-1] == var_empirico(perdidas, 0.99)


def test_histograma_y_ecdf_son_consistentes():
    perdidas = np.linspace(0, 1, 1000)
    h = histograma(perdidas, 10)
    assert sum(h["cuentas"]) == 1000 and len(h["aristas"]) == 11
    e = ecdf(perdidas, 100)
    assert e["probabilidad_acumulada"][-1] == pytest.approx(1.0)
    assert all(a <= b for a, b in zip(e["perdida"], e["perdida"][1:]))


def test_convergencia_es_siempre_mayor_o_igual_que_var():
    rng = np.random.default_rng(8)
    perdidas = rng.lognormal(mean=0.0, sigma=0.8, size=8000)
    c = convergencia(perdidas, 0.99, puntos=25)
    assert all(es >= v - 1e-12 for es, v in zip(c["expected_shortfall"], c["var"]))


def test_convergencia_usa_prefijos_exactos_de_la_muestra():
    rng = np.random.default_rng(4)
    perdidas = rng.uniform(size=3000)
    c = convergencia(perdidas, 0.95, puntos=8)
    for t, el in zip(c["escenarios"], c["perdida_esperada"]):
        assert el == pytest.approx(perdidas[:t].mean(), abs=1e-12)
