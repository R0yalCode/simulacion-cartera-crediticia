"""Motor Monte Carlo de la cartera.

Por cada escenario s se consumen 1 + 2n uniformes, en este orden fijo:
- U_0: genera el factor sistemático Z_s = Φ⁻¹(U_0).
- U_1..U_n: genera ε_{i,s} = Φ⁻¹(U_i); X_{i,s} = √ρ_i·Z_s + √(1−ρ_i)·ε_{i,s}.
  Incumplimiento: D_{i,s} = 1{X_{i,s} < Φ⁻¹(PD_i)}.
- U_{n+1}..U_{2n}: generan Z^LGD_{i,s} = Φ⁻¹(U). LGD independiente de Z y de ε.

Como el consumo es secuencial y por escenario, el resultado no depende del tamaño de bloque.
Total consumido por una simulación: K = N·(1+2n) uniformes de una única instancia del LCG.

Capacidad del generador: el LCG tiene periodo completo m = 2^32, así que una simulación solo
usa valores distintos del ciclo si K = N·(1+2n) ≤ 2^32; por encima reutilizaría uniformes (en
posiciones desalineadas, porque 1+2n es impar) y la muestra dejaría de ser independiente. Esas
configuraciones se rechazan. Un periodo completo NO demuestra independencia estadística: solo
garantiza que no se repite ningún valor; la calidad se evalúa, de forma limitada, con las pruebas
χ², KS y Ljung–Box del generador.

Observador (opcional): tras cada bloque recibe (hechos, total, pérdidas[:hechos], n_inc[:hechos])
como vistas de SOLO LECTURA; no recibe el generador, así que no puede alterar la secuencia ni la
muestra. Si lanza una excepción, la simulación se detiene y la excepción se propaga.
"""

from dataclasses import dataclass
from typing import Callable, Optional

import numpy as np
from scipy.stats import norm

from app.domain.modelo import ParametrosSeveridad, lgd_desde_normal, umbral_incumplimiento
from app.errores import ErrorDominio
from app.generators.lcg import LCG
from app.config import BLOQUE_MAXIMO, BLOQUE_MINIMO, LCG_M, PRESUPUESTO_UNIFORMES_BLOQUE

Observador = Callable[[int, int, np.ndarray, np.ndarray], None]


@dataclass(frozen=True)
class ResultadoSimulacion:
    perdidas: np.ndarray                       # L_s, forma (N,)
    n_incumplimientos: np.ndarray              # número de defaults por escenario, (N,)
    incumplimientos_por_credito: np.ndarray    # conteo de defaults por crédito, (n,)
    escenarios: int


def uniformes_necesarios(n: int, escenarios: int) -> int:
    """K = N·(1+2n): uniformes que consume simular() con n créditos y N escenarios."""
    return escenarios * (1 + 2 * n)


def maximo_escenarios(n: int) -> int:
    """Mayor N con N·(1+2n) ≤ 2^32 (periodo del LCG)."""
    return LCG_M // (1 + 2 * n)


def validar_capacidad_generador(n: int, escenarios: int) -> None:
    """Rechaza las configuraciones que agotarían el periodo del LCG (K > 2^32)."""
    if uniformes_necesarios(n, escenarios) > LCG_M:
        raise ErrorDominio(
            f"La simulación necesita {uniformes_necesarios(n, escenarios)} números del generador "
            f"(N·(1+2n) con N = {escenarios} escenarios y n = {n} créditos) y el periodo del LCG es "
            f"2^32 = {LCG_M}. Con {n} créditos el máximo es {maximo_escenarios(n)} escenarios."
        )


def tamano_bloque_adaptativo(n: int) -> int:
    """Escenarios por bloque para una cartera de n créditos (no afecta a los resultados)."""
    return max(BLOQUE_MINIMO, min(BLOQUE_MAXIMO, PRESUPUESTO_UNIFORMES_BLOQUE // (1 + 2 * n)))


def _solo_lectura(a: np.ndarray) -> np.ndarray:
    v = a.view()
    v.setflags(write=False)
    return v


def simular(
    ead: np.ndarray,
    pd: np.ndarray,
    rho: np.ndarray,
    escenarios: int,
    semilla: int,
    severidad: ParametrosSeveridad,
    progreso: Optional[Callable[[int, int], None]] = None,
    tamano_bloque: Optional[int] = None,
    observador: Optional[Observador] = None,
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
    validar_capacidad_generador(n, escenarios)

    if tamano_bloque is None:
        tamano_bloque = tamano_bloque_adaptativo(n)
    if tamano_bloque < 1:
        raise ErrorDominio("El tamaño de bloque debe ser positivo.")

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
        if observador is not None:
            observador(hechos, escenarios, _solo_lectura(perdidas[:hechos]), _solo_lectura(n_inc[:hechos]))
        if progreso is not None:
            progreso(hechos, escenarios)

    return ResultadoSimulacion(
        perdidas=perdidas,
        n_incumplimientos=n_inc,
        incumplimientos_por_credito=por_credito,
        escenarios=escenarios,
    )
