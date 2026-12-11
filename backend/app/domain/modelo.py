"""Modelo de riesgo: incumplimiento de un factor gaussiano y severidad Johnson SU.

Supuestos documentados en docs/metodologia/modelo.md:
- Activo latente: X_i = √ρ_i·Z + √(1−ρ_i)·ε_i, con Z y ε_i normales estándar independientes.
- Incumplimiento: D_i = 1{X_i < Φ⁻¹(PD_i)}; entonces P(D_i = 1 | Z = z) = p_i(z).
- LGD: normal independiente por crédito y escenario, distinta de Z y de ε_i.
- Pérdida: L_i = EAD_i · LGD_i · D_i; L = Σ_i L_i.
"""

from dataclasses import dataclass
import math

import numpy as np
from scipy.stats import norm

from app.errores import ErrorDominio
from app.generators.transformaciones import johnson_su, logistica
from app.validation.entradas import validar_valor


@dataclass(frozen=True)
class ParametrosSeveridad:
    xi: float
    lam: float
    gamma: float
    delta: float

    def __post_init__(self):
        for nombre in ("xi", "lam", "gamma", "delta"):
            valor = getattr(self, nombre)
            if not math.isfinite(valor):
                raise ErrorDominio(f"El parámetro Johnson SU '{nombre}' debe ser finito.")
        if self.lam <= 0:
            raise ErrorDominio("El parámetro Johnson SU 'lambda' debe ser mayor que cero.")
        if self.delta <= 0:
            raise ErrorDominio("El parámetro Johnson SU 'delta' debe ser mayor que cero.")
        # Límites operativos (config.SEVERIDAD_LIMITES): garantizan que sinh((Z−γ)/δ) no desborda
        # para ningún Z que pueda producir el LCG. Los decimales son política de entrada (API/CSV).
        for nombre in ("xi", "lam", "gamma", "delta"):
            validar_valor(nombre, float(getattr(self, nombre)), comprobar_decimales=False)


def umbral_incumplimiento(pd: np.ndarray) -> np.ndarray:
    """Φ⁻¹(PD): umbral del activo latente para el incumplimiento."""
    return norm.ppf(np.asarray(pd, dtype=np.float64))


def probabilidad_condicional(pd: np.ndarray, rho: np.ndarray, z: np.ndarray) -> np.ndarray:
    """p_i(z) = Φ((Φ⁻¹(PD_i) − √ρ_i·z) / √(1 − ρ_i)). Requiere 0 < PD < 1 y 0 ≤ ρ < 1."""
    pd = np.asarray(pd, dtype=np.float64)
    rho = np.asarray(rho, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    return norm.cdf((norm.ppf(pd) - np.sqrt(rho) * z) / np.sqrt(1.0 - rho))


def lgd_desde_normal(z_lgd: np.ndarray, severidad: ParametrosSeveridad) -> np.ndarray:
    """LGD = logística(Johnson SU(Z_LGD)), siempre dentro de (0, 1)."""
    y = johnson_su(z_lgd, severidad.xi, severidad.lam, severidad.gamma, severidad.delta)
    return logistica(y)
