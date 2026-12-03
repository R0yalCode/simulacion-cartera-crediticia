import numpy as np
import pytest
from scipy import integrate
from scipy.stats import johnsonsu, norm

from app.domain.modelo import (
    ParametrosSeveridad,
    lgd_desde_normal,
    probabilidad_condicional,
    umbral_incumplimiento,
)
from app.errores import ErrorDominio
from app.generators.transformaciones import johnson_su, logistica, uniforme_a_normal


def test_uniforme_a_normal_es_inversa_de_phi():
    u = np.array([0.025, 0.5, 0.975])
    assert np.allclose(norm.cdf(uniforme_a_normal(u)), u)


def test_johnson_su_coincide_con_scipy():
    z = np.linspace(-3, 3, 41)
    xi, lam, gamma, delta = 0.3, 1.7, -0.4, 1.2
    y = johnson_su(z, xi, lam, gamma, delta)
    # Convención scipy: Z = a + b·asinh((X − loc)/scale) con a=γ, b=δ, loc=ξ, scale=λ.
    assert np.allclose(johnsonsu(gamma, delta, loc=xi, scale=lam).cdf(y), norm.cdf(z))


def test_lgd_en_0_1_y_estrictamente_interior_para_z_moderado():
    # La logística satura en coma flotante cuando |Y| es grande: la LGD queda en [0, 1]
    # (intervalo cerrado). Con λ = δ = 1, Y = sinh(z) satura ya hacia |z| ≈ 4.
    sev = ParametrosSeveridad(xi=0.0, lam=1.0, gamma=0.0, delta=1.0)
    z = np.linspace(-8, 8, 2001)
    lgd = lgd_desde_normal(z, sev)
    assert np.all(lgd >= 0) and np.all(lgd <= 1)
    moderado = lgd_desde_normal(np.linspace(-3, 3, 2001), sev)
    assert np.all(moderado > 0) and np.all(moderado < 1)


def test_logistica_en_cero_es_un_medio():
    assert logistica(np.array([0.0]))[0] == pytest.approx(0.5)


def test_probabilidad_condicional_con_rho_cero_es_pd():
    pd = np.array([0.01, 0.2])
    z = np.array([-2.0, 0.0, 3.0])
    p = probabilidad_condicional(pd[:, None], np.zeros((2, 1)), z[None, :])
    assert np.allclose(p, pd[:, None] * np.ones((1, 3)))


def test_probabilidad_condicional_promedio_igual_a_pd():
    # E[p(Z)] = PD: integración numérica respecto a la densidad normal estándar.
    for pd, rho in [(0.02, 0.1), (0.15, 0.4), (0.5, 0.9)]:
        f = lambda z: float(probabilidad_condicional(np.array([pd]), np.array([rho]), np.array([z]))[0]) * norm.pdf(z)
        valor, _ = integrate.quad(f, -12, 12)
        assert valor == pytest.approx(pd, abs=1e-7)


def test_probabilidad_condicional_decrece_con_z():
    z = np.linspace(-3, 3, 50)
    p = probabilidad_condicional(np.full(50, 0.05), np.full(50, 0.2), z)
    assert np.all(np.diff(p) < 0)


def test_umbral_es_phi_inversa():
    assert umbral_incumplimiento(np.array([0.05]))[0] == pytest.approx(norm.ppf(0.05))


@pytest.mark.parametrize("kwargs", [
    dict(xi=0, lam=0, gamma=0, delta=1),
    dict(xi=0, lam=-1, gamma=0, delta=1),
    dict(xi=0, lam=1, gamma=0, delta=0),
    dict(xi=float("nan"), lam=1, gamma=0, delta=1),
])
def test_severidad_invalida_bloquea(kwargs):
    with pytest.raises(ErrorDominio):
        ParametrosSeveridad(**kwargs)
