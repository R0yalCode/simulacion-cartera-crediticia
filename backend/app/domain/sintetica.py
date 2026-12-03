"""Cartera SINTÉTICA para pruebas y demostración.

ADVERTENCIA: los valores se generan con rangos arbitrarios, NO representan datos reales
ni una calibración. Siempre se identifica con origen 'sintetica' y nombre de advertencia.
"""

from app.domain.cartera import Cartera, Credito
from app.generators.lcg import LCG

ETIQUETA_SINTETICA = "SINTÉTICA – solo pruebas"


def generar_cartera_sintetica(identificador: str, n: int, semilla: int) -> Cartera:
    if n < 1:
        raise ValueError("El número de créditos debe ser positivo.")
    u = LCG(semilla).uniformes(3 * n).reshape(n, 3)
    creditos = []
    for i in range(n):
        creditos.append(
            Credito(
                identificador=f"SINT-{i + 1:04d}",
                ead=round(1_000 + 49_000 * float(u[i, 0]), 2),   # EAD en [1 000, 50 000)
                pd=round(0.005 + 0.045 * float(u[i, 1]), 6),     # PD en [0,5 %, 5 %)
                rho=round(0.05 + 0.20 * float(u[i, 2]), 6),      # ρ en [0,05, 0,25)
            )
        )
    return Cartera(
        id=identificador,
        nombre=f"Cartera {ETIQUETA_SINTETICA} (semilla {semilla})",
        origen="sintetica",
        creditos=tuple(creditos),
    )

