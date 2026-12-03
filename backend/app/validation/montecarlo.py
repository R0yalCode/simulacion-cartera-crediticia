"""Validación de la pérdida esperada de la simulación.

Teórica: E[L] = Σ_i EAD_i · E[D_i] · E[LGD_i].
- E[D_i] = PD_i, porque X_i ~ N(0,1) y P(X_i < Φ⁻¹(PD_i)) = PD_i.
- Se usa E[D_i·LGD_i] = E[D_i]·E[LGD_i]: exige independencia entre el incumplimiento
  y la severidad. Por construcción, LGD_i depende solo de su normal propia, distinta de
  Z y de ε_i. Esta es la hipótesis que se verifica aquí.
- E[LGD] no tiene forma cerrada con Johnson SU y logística, así que se estima con una
  muestra grande e independiente (otra semilla derivada) y se propaga su error estándar.
"""

import math

import numpy as np
from scipy.stats import norm

from app.config import DESPLAZAMIENTO_SEMILLA_REFERENCIA, MUESTRA_REFERENCIA_LGD, SEMILLA_MAXIMA
from app.domain.modelo import ParametrosSeveridad, lgd_desde_normal
from app.generators.lcg import LCG


def validar_perdida_esperada(
    ead: np.ndarray,
    pd: np.ndarray,
    severidad: ParametrosSeveridad,
    perdidas: np.ndarray,
    semilla: int,
    muestra_referencia: int = MUESTRA_REFERENCIA_LGD,
    sigmas: float = 4.0,
) -> dict:
    semilla_ref = (semilla + DESPLAZAMIENTO_SEMILLA_REFERENCIA) % (SEMILLA_MAXIMA + 1)
    z_lgd = norm.ppf(LCG(semilla_ref).uniformes(muestra_referencia))
    lgd = lgd_desde_normal(z_lgd, severidad)
    media_lgd = float(lgd.mean())
    se_lgd = float(lgd.std(ddof=1) / math.sqrt(muestra_referencia))

    suma_ead_pd = float(np.sum(ead * pd))
    el_teorica = suma_ead_pd * media_lgd
    se_teorica = suma_ead_pd * se_lgd

    el_mc = float(perdidas.mean())
    se_mc = float(perdidas.std(ddof=1) / math.sqrt(perdidas.shape[0]))
    diferencia = el_mc - el_teorica
    tolerancia = sigmas * math.sqrt(se_mc ** 2 + se_teorica ** 2)
    return {
        "perdida_esperada_mc": el_mc,
        "perdida_esperada_teorica": el_teorica,
        "diferencia": diferencia,
        "tolerancia": tolerancia,
        "media_lgd_referencia": media_lgd,
        "muestra_referencia_lgd": muestra_referencia,
        "supuesto": "Incumplimiento y LGD independientes; LGD ~ normal independiente por crédito y escenario.",
        "aprobado": abs(diferencia) <= tolerancia,
    }
