"""Medidas de riesgo sobre la muestra de pérdidas simuladas.

VaR (cuantil empírico): VaR_α = inf{l : F_N(l) ≥ α} = L_(k), con k = ⌈αN⌉ y L_(·) el
estadístico de orden ascendente. Con empates, F_N es escalonada y la definición sigue
siendo válida: el resultado es siempre un valor observado de la muestra.

Expected Shortfall (estimador de Rockafellar–Uryasev):
    ES_α = VaR_α + Σ_s (L_s − VaR_α)⁺ / ((1 − α)·N)
Este estimador coincide exactamente con la integral de la función cuantil empírica
q(u) = L_(⌈uN⌉) sobre [α, 1] dividida entre (1 − α), así que trata correctamente los
empates y el caso en que αN no es entero (peso fraccionario en el átomo del VaR).
"""

import math

import numpy as np


def _validar_alfa(alfa: float) -> None:
    if not 0.0 < alfa < 1.0:
        raise ValueError("El nivel de confianza debe estar en (0, 1).")


def var_empirico(perdidas: np.ndarray, alfa: float) -> float:
    _validar_alfa(alfa)
    n = perdidas.shape[0]
    # Redondeo previo para evitar que 0,99·N = 99000,0000000001 produzca un orden extra.
    k = math.ceil(round(alfa * n, 9))
    k = min(max(k, 1), n)
    return float(np.partition(perdidas, k - 1)[k - 1])


def es_empirico(perdidas: np.ndarray, alfa: float, var: float | None = None) -> float:
    _validar_alfa(alfa)
    n = perdidas.shape[0]
    if var is None:
        var = var_empirico(perdidas, alfa)
    exceso = np.maximum(perdidas - var, 0.0).sum()
    return float(var + exceso / ((1.0 - alfa) * n))


def estadisticas(perdidas: np.ndarray, alfa: float) -> dict:
    var = var_empirico(perdidas, alfa)
    return {
        "perdida_esperada": float(perdidas.mean()),
        "perdida_minima": float(perdidas.min()),
        "perdida_maxima": float(perdidas.max()),
        "desviacion_estandar": float(perdidas.std(ddof=1)) if perdidas.size > 1 else 0.0,
        "var": var,
        "expected_shortfall": es_empirico(perdidas, alfa, var),
        "confianza": alfa,
    }


def convergencia(perdidas: np.ndarray, alfa: float, puntos: int = 50) -> dict:
    """VaR, ES y pérdida esperada calculados con prefijos crecientes de la muestra."""
    n = perdidas.shape[0]
    tamanos = np.unique(np.linspace(min(1000, n), n, puntos).astype(int))
    el, var, es = [], [], []
    for t in tamanos:
        prefijo = perdidas[:t]
        v = var_empirico(prefijo, alfa)
        el.append(float(prefijo.mean()))
        var.append(v)
        es.append(es_empirico(prefijo, alfa, v))
    return {
        "escenarios": tamanos.tolist(),
        "perdida_esperada": el,
        "var": var,
        "expected_shortfall": es,
    }


def histograma(perdidas: np.ndarray, bins: int) -> dict:
    cuentas, aristas = np.histogram(perdidas, bins=bins)
    return {"aristas": aristas.tolist(), "cuentas": cuentas.tolist()}


def ecdf(perdidas: np.ndarray, puntos: int) -> dict:
    """Función de distribución acumulada evaluada en cuantiles equiespaciados."""
    ordenada = np.sort(perdidas)
    n = ordenada.shape[0]
    indices = np.unique(np.linspace(0, n - 1, puntos).astype(int))
    return {
        "perdida": ordenada[indices].tolist(),
        "probabilidad_acumulada": ((indices + 1) / n).tolist(),
    }


def distribucion_incumplimientos(n_inc: np.ndarray, n_creditos: int) -> dict:
    cuentas = np.bincount(n_inc, minlength=n_creditos + 1)
    return {
        "numero_incumplimientos": list(range(n_creditos + 1)),
        "escenarios": cuentas.tolist(),
        "media": float(n_inc.mean()),
        "frecuencia_media": float(n_inc.mean() / n_creditos),
        "maximo": int(n_inc.max()),
    }
