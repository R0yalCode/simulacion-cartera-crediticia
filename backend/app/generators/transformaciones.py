"""Transformaciones de uniformes a normales y de la normal a la severidad.

- Normal estándar: Z = Φ⁻¹(U), inversa de la función de distribución normal.
- Johnson SU: Y = ξ + λ·sinh((Z − γ)/δ), con λ > 0 y δ > 0.
- Transformación logística: LGD = 1 / (1 + exp(−Y)), que sitúa la LGD en (0, 1).
"""

import numpy as np
from scipy.special import expit
from scipy.stats import norm


def uniforme_a_normal(u: np.ndarray) -> np.ndarray:
    return norm.ppf(np.asarray(u, dtype=np.float64))


def johnson_su(z: np.ndarray, xi: float, lam: float, gamma: float, delta: float) -> np.ndarray:
    return xi + lam * np.sinh((np.asarray(z, dtype=np.float64) - gamma) / delta)


def logistica(y: np.ndarray) -> np.ndarray:
    # expit es numéricamente estable para valores grandes en valor absoluto.
    return expit(np.asarray(y, dtype=np.float64))
