import numpy as np
import pytest

from app.domain.cartera import Cartera, Credito
from app.domain.modelo import ParametrosSeveridad
from app.domain.sintetica import generar_cartera_sintetica
from app.errores import ErrorDominio
from app.simulation.montecarlo import simular
from app.validation.montecarlo import validar_perdida_esperada

SEV = ParametrosSeveridad(xi=0.0, lam=1.0, gamma=0.0, delta=1.0)


def _vectores(n=20):
    c = generar_cartera_sintetica("t", n, 5).vectores()
    return c["ead"], c["pd"], c["rho"]


def test_reproducible_con_la_misma_semilla():
    ead, pd, rho = _vectores()
    a = simular(ead, pd, rho, 3000, 11, SEV)
    b = simular(ead, pd, rho, 3000, 11, SEV)
    assert np.array_equal(a.perdidas, b.perdidas)


def test_tamano_de_bloque_no_altera_resultados():
    ead, pd, rho = _vectores()
    a = simular(ead, pd, rho, 2500, 3, SEV, tamano_bloque=10_000)
    b = simular(ead, pd, rho, 2500, 3, SEV, tamano_bloque=777)
    assert np.array_equal(a.perdidas, b.perdidas)
    assert np.array_equal(a.n_incumplimientos, b.n_incumplimientos)


def test_perdidas_no_negativas_y_acotadas_por_ead_total():
    ead, pd, rho = _vectores()
    r = simular(ead, pd, rho, 2000, 1, SEV)
    assert np.all(r.perdidas >= 0)
    assert np.all(r.perdidas <= ead.sum())


def test_sin_defaults_la_perdida_es_cero():
    ead = np.array([100.0, 200.0])
    pd = np.array([1e-9, 1e-9])
    rho = np.array([0.0, 0.0])
    r = simular(ead, pd, rho, 500, 2, SEV)
    assert r.n_incumplimientos.sum() == r.incumplimientos_por_credito.sum()
    assert np.all((r.n_incumplimientos > 0) | (r.perdidas == 0))


def test_frecuencia_de_incumplimiento_cercana_a_pd():
    # E[D_i] = PD_i exactamente; con 20 000 escenarios la desviación es pequeña.
    ead = np.full(5, 1.0)
    pd = np.array([0.02, 0.05, 0.1, 0.2, 0.3])
    rho = np.array([0.0, 0.1, 0.2, 0.3, 0.4])
    r = simular(ead, pd, rho, 20_000, 77, SEV)
    freq = r.incumplimientos_por_credito / r.escenarios
    assert np.all(np.abs(freq - pd) < 4 * np.sqrt(pd * (1 - pd) / r.escenarios) + 0.01)


def test_validacion_perdida_esperada_aprueba():
    cartera = generar_cartera_sintetica("t", 50, 9).vectores()
    r = simular(cartera["ead"], cartera["pd"], cartera["rho"], 20_000, 4, SEV)
    v = validar_perdida_esperada(cartera["ead"], cartera["pd"], SEV, r.perdidas, 4, muestra_referencia=200_000)
    assert v["aprobado"], v


@pytest.mark.parametrize("pd,rho,ead", [
    (np.array([0.0, 0.1]), np.array([0.1, 0.1]), np.array([1.0, 1.0])),   # PD = 0
    (np.array([0.1, 1.0]), np.array([0.1, 0.1]), np.array([1.0, 1.0])),   # PD = 1
    (np.array([0.1, 0.1]), np.array([1.0, 0.1]), np.array([1.0, 1.0])),   # ρ = 1
    (np.array([0.1, 0.1]), np.array([-0.1, 0.1]), np.array([1.0, 1.0])),  # ρ < 0
    (np.array([0.1, 0.1]), np.array([0.1, 0.1]), np.array([0.0, 1.0])),   # EAD = 0
])
def test_entradas_invalidas_bloquean(pd, rho, ead):
    with pytest.raises(ErrorDominio):
        simular(ead, pd, rho, 100, 1, SEV)


# --- Casos límite y reproducibilidad (ronda 2) --------------------------------

def test_semillas_distintas_dan_resultados_distintos():
    ead, pd, rho = _vectores()
    a = simular(ead, pd, rho, 2000, 11, SEV)
    b = simular(ead, pd, rho, 2000, 12, SEV)
    assert not np.array_equal(a.perdidas, b.perdidas)


def test_pd_muy_cercana_a_uno_casi_todos_incumplen():
    # Con PD = 1 − 1e-9 el umbral Φ⁻¹(PD) ≈ 5,99: casi todos los escenarios son incumplimiento.
    ead = np.full(4, 1.0)
    pd = np.full(4, 1.0 - 1e-9)
    rho = np.full(4, 0.5)
    r = simular(ead, pd, rho, 3000, 5, SEV)
    assert np.all(np.isfinite(r.perdidas))
    assert r.incumplimientos_por_credito.min() / r.escenarios > 0.999


def test_rho_muy_cercano_a_uno_produce_valores_finitos():
    ead, pd, _ = _vectores(10)
    rho = np.full(10, 1.0 - 1e-12)
    r = simular(ead, pd, rho, 2000, 6, SEV)
    assert np.all(np.isfinite(r.perdidas))
    assert np.all(r.perdidas >= 0)


def test_correlacion_extrema_engorda_la_cola_sin_cambiar_la_media():
    # La PD marginal y la severidad no cambian con ρ, así que E[L] es igual.
    # Con ρ alto los incumplimientos se agrupan y el VaR al 99 % sube.
    n = 50
    ead = np.full(n, 1.0)
    pd = np.full(n, 0.05)
    baja = simular(ead, pd, np.zeros(n), 20_000, 21, SEV)
    alta = simular(ead, pd, np.full(n, 0.9), 20_000, 21, SEV)
    assert abs(alta.perdidas.mean() - baja.perdidas.mean()) < 0.05 * baja.perdidas.mean()
    var_baja = np.quantile(baja.perdidas, 0.99)
    var_alta = np.quantile(alta.perdidas, 0.99)
    assert var_alta > var_baja * 1.5
