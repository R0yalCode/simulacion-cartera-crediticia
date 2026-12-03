"""Pruebas de calidad del generador LCG.

Hipótesis (nivel de significancia α = 0,05):
- χ² de uniformidad. H0: U ~ U(0,1), con 100 intervalos iguales; estadístico χ² con 99 gl.
- KS de uniformidad. H0: F = F_U. Estadístico D de Kolmogórov–Smirnov, p-valor exacto.
- KS de normalidad sobre Z = Φ⁻¹(U). H0: Z ~ N(0,1). Parámetros conocidos (0 y 1),
  por lo que no se requiere corrección de Lilliefors. Si algún día se estimaran
  media o varianza con la muestra, habría que usar Lilliefors.
- Ljung–Box de autocorrelación. H0: ρ_1 = … = ρ_h = 0, con h = 10; χ² con h gl.

Limitaciones: χ² y KS solo miden la distribución marginal; un p-valor > α no demuestra
que la distribución sea perfecta ni que las observaciones sean independientes. Ljung–Box
aporta evidencia sobre la dependencia serial, pero tampoco prueba independencia.

Corrección por pruebas múltiples: Holm (controla el error de tipo I familiar). Se
muestran los p-valores originales y los ajustados; la decisión usa los ajustados.
"""

from dataclasses import asdict, dataclass, field
import math

import numpy as np
from scipy.stats import chi2, kstest, norm

from app.config import (
    ALFA_SIGNIFICANCIA,
    INTERVALOS_CHI2,
    MUESTRA_VALIDACION,
    REZAGOS_LJUNG_BOX,
)
from app.generators.lcg import LCG


@dataclass
class ResultadoPrueba:
    nombre: str
    propiedad: str
    hipotesis_nula: str
    hipotesis_alternativa: str
    estadistico_nombre: str
    estadistico: float
    grados_libertad: int | None
    p_valor: float
    alfa: float
    p_ajustado: float | None = None
    rechaza: bool = False
    interpretacion: str = ""
    datos: dict = field(default_factory=dict)


def holm(p_valores: list[float]) -> list[float]:
    """Ajuste de Holm: p_(j) ajustado = máx_{k ≤ j} min(1, (m − k + 1)·p_(k))."""
    m = len(p_valores)
    orden = sorted(range(m), key=lambda i: p_valores[i])
    ajustados = [0.0] * m
    acumulado = 0.0
    for rango, idx in enumerate(orden):
        valor = min(1.0, (m - rango) * p_valores[idx])
        acumulado = max(acumulado, valor)
        ajustados[idx] = acumulado
    return ajustados


def chi2_uniformidad(u: np.ndarray, intervalos: int = INTERVALOS_CHI2, alfa: float = ALFA_SIGNIFICANCIA) -> ResultadoPrueba:
    n = u.shape[0]
    observadas, _ = np.histogram(u, bins=intervalos, range=(0.0, 1.0))
    esperadas = np.full(intervalos, n / intervalos)
    estadistico = float(((observadas - esperadas) ** 2 / esperadas).sum())
    gl = intervalos - 1
    p = float(chi2.sf(estadistico, gl))
    return ResultadoPrueba(
        nombre="χ² de uniformidad",
        propiedad="Las frecuencias por intervalo de U(0,1) coinciden con las esperadas.",
        hipotesis_nula="H0: U ~ U(0,1)",
        hipotesis_alternativa="H1: la distribución de U difiere de U(0,1)",
        estadistico_nombre="χ²",
        estadistico=estadistico,
        grados_libertad=gl,
        p_valor=p,
        alfa=alfa,
        datos={
            "intervalos": [f"{i / intervalos:.2f}" for i in range(intervalos)],
            "observadas": observadas.tolist(),
            "esperadas": esperadas.tolist(),
        },
    )


def ks_uniforme(u: np.ndarray, alfa: float = ALFA_SIGNIFICANCIA) -> ResultadoPrueba:
    res = kstest(u, "uniform")
    return _ks_resultado(
        res, u, "KS de uniformidad", "La distribución empírica de U coincide con U(0,1).",
        "H0: F(u) = u para u en [0,1]", "H1: F(u) ≠ u para algún u", alfa,
        cdf=lambda x: np.clip(x, 0.0, 1.0),
    )


def ks_normal(z: np.ndarray, alfa: float = ALFA_SIGNIFICANCIA) -> ResultadoPrueba:
    res = kstest(z, "norm")
    return _ks_resultado(
        res, z, "KS de normalidad", "Los valores transformados Z = Φ⁻¹(U) siguen N(0,1).",
        "H0: Z ~ N(0,1)", "H1: la distribución de Z difiere de N(0,1)", alfa,
        cdf=norm.cdf,
    )


def _ks_resultado(res, muestra, nombre, propiedad, h0, h1, alfa, cdf) -> ResultadoPrueba:
    ordenada = np.sort(muestra)
    n = ordenada.shape[0]
    indices = np.unique(np.linspace(0, n - 1, 200).astype(int))
    return ResultadoPrueba(
        nombre=nombre,
        propiedad=propiedad,
        hipotesis_nula=h0,
        hipotesis_alternativa=h1,
        estadistico_nombre="D",
        estadistico=float(res.statistic),
        grados_libertad=None,
        p_valor=float(res.pvalue),
        alfa=alfa,
        datos={
            "x": ordenada[indices].tolist(),
            "ecdf": ((indices + 1) / n).tolist(),
            "cdf_teorica": cdf(ordenada[indices]).tolist(),
        },
    )


def ljung_box(x: np.ndarray, rezagos: int = REZAGOS_LJUNG_BOX, alfa: float = ALFA_SIGNIFICANCIA) -> ResultadoPrueba:
    n = x.shape[0]
    xc = x - x.mean()
    denominador = float((xc ** 2).sum())
    acf = [float((xc[:-k] * xc[k:]).sum() / denominador) for k in range(1, rezagos + 1)]
    q = n * (n + 2) * sum(r * r / (n - k) for k, r in enumerate(acf, start=1))
    p = float(chi2.sf(q, rezagos))
    banda = 1.96 / math.sqrt(n)
    return ResultadoPrueba(
        nombre="Ljung–Box de autocorrelación",
        propiedad=f"No hay autocorrelación serial en los primeros {rezagos} rezagos.",
        hipotesis_nula=f"H0: ρ_1 = … = ρ_{rezagos} = 0",
        hipotesis_alternativa="H1: existe autocorrelación en algún rezago hasta h",
        estadistico_nombre="Q",
        estadistico=float(q),
        grados_libertad=rezagos,
        p_valor=p,
        alfa=alfa,
        datos={
            "rezagos": list(range(1, rezagos + 1)),
            "autocorrelacion": acf,
            "banda": banda,
        },
    )


def _interpretacion(prueba: ResultadoPrueba) -> str:
    if prueba.rechaza:
        return (
            f"Se rechaza H0 con α = {prueba.alfa:.2f} tras el ajuste de Holm: hay evidencia "
            f"contra «{prueba.propiedad}». Revisar antes de usar el generador."
        )
    return (
        f"No se rechaza H0 con α = {prueba.alfa:.2f} tras el ajuste de Holm. Esto no demuestra "
        f"que «{prueba.propiedad}» se cumpla de forma perfecta."
    )


def validar_generador(semilla: int, n: int = MUESTRA_VALIDACION) -> dict:
    """Ejecuta las cuatro pruebas sobre n uniformes del LCG con la semilla indicada."""
    u = LCG(semilla).uniformes(n)
    z = norm.ppf(u)
    pruebas = [chi2_uniformidad(u), ks_uniforme(u), ks_normal(z), ljung_box(u)]
    ajustados = holm([p.p_valor for p in pruebas])
    for prueba, adj in zip(pruebas, ajustados):
        prueba.p_ajustado = adj
        prueba.rechaza = adj < ALFA_SIGNIFICANCIA
        prueba.interpretacion = _interpretacion(prueba)
    rechazos = [p.nombre for p in pruebas if p.rechaza]
    return {
        "semilla": semilla,
        "muestra": n,
        "alfa": ALFA_SIGNIFICANCIA,
        "correccion_multiple": "Holm",
        "pruebas": [asdict(p) for p in pruebas],
        "aprobado": not rechazos,
        "pruebas_rechazadas": rechazos,
    }
