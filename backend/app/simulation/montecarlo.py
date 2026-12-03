"""Motor Monte Carlo de la cartera.

Por cada escenario s se consumen 1 + 2n uniformes, en este orden fijo:
- U_0: genera el factor sistemático Z_s = Φ⁻¹(U_0).
- U_1..U_n: genera ε_{i,s} = Φ⁻¹(U_i); X_{i,s} = √ρ_i·Z_s + √(1−ρ_i)·ε_{i,s}.
  Incumplimiento: D_{i,s} = 1{X_{i,s} < Φ⁻¹(PD_i)}.
- U_{n+1}..U_{2n}: generan Z^LGD_{i,s} = Φ⁻¹(U). LGD independiente de Z y de ε.

Como el consumo es secuencial y por escenario, el resultado no depende del tamaño de bloque.
"""

from dataclasses import dataclass
from typing import Callable, Optional

import numpy as np
from scipy.stats import norm

from app.domain.modelo import ParametrosSeveridad, lgd_desde_normal, umbral_incumplimiento
from app.errores import ErrorDominio
from app.generators.lcg import LCG
from app.config import TAMANO_BLOQUE


@dataclass(frozen=True)
class ResultadoSimulacion:
    perdidas: np.ndarray                       # L_s, forma (N,)
    n_incumplimientos: np.ndarray              # número de defaults por escenario, (N,)
    incumplimientos_por_credito: np.ndarray    # conteo de defaults por crédito, (n,)
    escenarios: int


def simular(
    ead: np.ndarray,
    pd: np.ndarray,
    rho: np.ndarray,
    escenarios: int,
    semilla: int,
    severidad: ParametrosSeveridad,
    progreso: Optional[Callable[[int, int], None]] = None,
    tamano_bloque: int = TAMANO_BLOQUE,
) -> ResultadoSimulacion:
    ead = np.asarray(ead, dtype=np.float64)
    pd = np.asarray(pd, dtype=np.float64)
    rho = np.asarray(rho, dtype=np.float64)
    n = ead.shape[0]
    if n == 0:
        raise ErrorDominio("La simulación requiere al menos un crédito.")
    if escenarios < 1:
        raise ErrorDominio("El número de escenarios debe ser positivo.")
    if np.any(~((pd > 0) & (pd < 1))):
        raise ErrorDominio("Cada PD debe estar estrictamente entre 0 y 1.")
    if np.any(~((rho >= 0) & (rho < 1))):
        raise ErrorDominio("Cada ρ debe estar en [0, 1).")
    if np.any(~(ead > 0)):
        raise ErrorDominio("Cada EAD debe ser positiva.")

    umbral = umbral_incumplimiento(pd)
    raiz_rho = np.sqrt(rho)
    raiz_resto = np.sqrt(1.0 - rho)
    generador = LCG(semilla)

    perdidas = np.empty(escenarios, dtype=np.float64)
    n_inc = np.empty(escenarios, dtype=np.int64)
    por_credito = np.zeros(n, dtype=np.int64)

    hechos = 0
    while hechos < escenarios:
        b = min(tamano_bloque, escenarios - hechos)
        u = generador.uniformes(b * (1 + 2 * n)).reshape(b, 1 + 2 * n)
        z = norm.ppf(u[:, 0])
        eps = norm.ppf(u[:, 1:1 + n])
        z_lgd = norm.ppf(u[:, 1 + n:])

        x = raiz_rho * z[:, None] + raiz_resto * eps
        defaults = x < umbral
        lgd = lgd_desde_normal(z_lgd, severidad)

        perdidas[hechos:hechos + b] = (defaults * lgd * ead).sum(axis=1)
        n_inc[hechos:hechos + b] = defaults.sum(axis=1)
        por_credito += defaults.sum(axis=0)

        hechos += b
        if progreso is not None:
            progreso(hechos, escenarios)

    return ResultadoSimulacion(
        perdidas=perdidas,
        n_incumplimientos=n_inc,
        incumplimientos_por_credito=por_credito,
        escenarios=escenarios,
    )
