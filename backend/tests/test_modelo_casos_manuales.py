"""Casos calculados a mano para el modelo de incumplimiento y la severidad.

Cada valor esperado se deriva de las fórmulas de docs/metodologia/modelo.md antes de
comprobar el código. Las tolerancias reflejan la precisión de las tablas normales.
"""

import numpy as np
import pytest

from app.domain.modelo import (
    ParametrosSeveridad,
    lgd_desde_normal,
    probabilidad_condicional,
    umbral_incumplimiento,
)

SEVERIDAD_ARRANQUE = ParametrosSeveridad(xi=0.0, lam=1.0, gamma=0.0, delta=1.0)


def _p(pd, rho, z):
    return float(probabilidad_condicional(np.array([pd]), np.array([rho]), np.array([z]))[0])


def _lgd(z, sev=SEVERIDAD_ARRANQUE):
    return float(lgd_desde_normal(np.array([z]), sev)[0])


# --- Umbral de incumplimiento: Φ⁻¹(PD) ---------------------------------------

def test_umbral_con_pd_medio_es_cero():
    # Φ⁻¹(0,5) = 0 por simetría de la normal estándar.
    assert umbral_incumplimiento(np.array([0.5]))[0] == pytest.approx(0.0, abs=1e-12)


# --- Probabilidad condicional p_i(z) -----------------------------------------
# (ρ = 0 y la monotonía en z ya están en test_transformaciones_y_modelo.py.)

def test_con_factor_cero_la_probabilidad_es_la_pd():
    # z = 0 → p = Φ(Φ⁻¹(PD)/√(1−ρ)). Con PD = 0,5 el numerador es 0 → p = 0,5.
    assert _p(0.5, 0.25, 0.0) == pytest.approx(0.5, abs=1e-12)


def test_caso_manual_con_factor_dos():
    # PD = 0,5, ρ = 0,25, z = 2:
    #   numerador   = Φ⁻¹(0,5) − √0,25·2 = 0 − 1 = −1
    #   denominador = √(1 − 0,25) = √0,75 ≈ 0,8660254
    #   p = Φ(−1/0,8660254) = Φ(−1,1547005) ≈ 0,1241065
    assert _p(0.5, 0.25, 2.0) == pytest.approx(0.1241065, abs=1e-6)


def test_para_pd_medio_la_probabilidad_es_simetrica_en_el_factor():
    # Con PD = 0,5 se cumple p(z) + p(−z) = 1 porque Φ(−x) = 1 − Φ(x).
    for z in (0.5, 1.0, 2.5):
        assert _p(0.5, 0.3, z) + _p(0.5, 0.3, -z) == pytest.approx(1.0, abs=1e-12)


# --- Severidad: LGD = logística(Johnson SU(z)) --------------------------------

def test_lgd_con_parametros_no_triviales_caso_manual():
    # ξ = 1, λ = 2, γ = 0,5, δ = 2, z = 0,5:
    #   Y = 1 + 2·sinh((0,5 − 0,5)/2) = 1 + 0 = 1
    #   LGD = 1/(1 + e⁻¹) ≈ 0,7310586
    sev = ParametrosSeveridad(xi=1.0, lam=2.0, gamma=0.5, delta=2.0)
    assert _lgd(0.5, sev) == pytest.approx(0.7310586, abs=1e-7)


def test_lgd_con_arranque_en_z_uno_caso_manual():
    # Y = sinh(1) ≈ 1,1752012 → LGD = 1/(1 + e^−1,1752012) ≈ 0,7640839.
    assert _lgd(1.0) == pytest.approx(0.7640839, abs=1e-7)


# --- Saturación numérica (contrasta docs/metodologia/modelo.md, §2) ----------

@pytest.mark.parametrize("z", [4.5, 5.0, 6.0])
def test_lgd_satura_exactamente_a_uno_en_la_cola_superior(z):
    assert _lgd(z) == 1.0


def test_lgd_no_satura_todavia_en_z_cuatro():
    # En z = 4 la LGD está cerca de 1, pero no es exactamente 1 en coma flotante.
    assert 0.0 < 1.0 - _lgd(4.0) < 1e-10


def test_la_saturacion_inferior_es_asimetrica():
    # Con arranque, la cola inferior tarda mucho más en llegar a 0 exacto.
    assert _lgd(-4.0) > 0.0
    assert _lgd(-7.0) > 0.0
    assert _lgd(-8.0) == 0.0
