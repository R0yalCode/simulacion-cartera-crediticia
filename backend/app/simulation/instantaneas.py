"""Instantáneas parciales de una simulación en curso (contrato del flujo en vivo).

Una instantánea resume el prefijo de la muestra ya simulado: pérdidas L_1..L_h y número de
incumplimientos por escenario. Es completa e idempotente (no incremental): la última recibida deja
al cliente al día aunque se haya perdido alguna.

Coherencia con el resultado final:
- Los indicadores se calculan con metricas.estadisticas(prefijo, α), la misma función que usa el
  resultado final; con h = N la instantánea coincide exactamente con los indicadores finales.
- La frecuencia media de incumplimiento es n_inc[:h].mean() / n, la misma expresión del resultado.

Datos solo de presentación (no cambian VaR ni ES):
- IC 95 % asintótico del VaR por estadísticos de orden: L_(k−), L_(k+) con
  k± = ⌊Nα − 1,96·√(Nα(1−α))⌋, ⌈Nα + 1,96·√(Nα(1−α))⌉ acotados a [1, N]. Como k− ≤ ⌈αN⌉ ≤ k+,
  siempre contiene al VaR.
- Histograma con aristas estables en [0, cota], donde la cota es un número «redondo» que solo crece
  cuando una pérdida la supera, para que las barras no cambien de escala en cada evento.
- Cola: histograma de las pérdidas estrictamente mayores que el VaR.
- Serie de convergencia: un punto por instantánea, diezmada a PUNTOS_SERIE conservando el primero y
  el último.

La versión monótona de cada instantánea la asigna el registro (simulation/registro.py).
"""

import math

import numpy as np

from app.risk import metricas

PUNTOS_SERIE = 200
INTERVALOS_HISTOGRAMA = 40
INTERVALOS_COLA = 20
Z_95 = 1.959963984540054

CLAVES = (
    "simulacion_id", "estado", "hechos", "total", "progreso", "transcurrido_s", "escenarios_por_s", "eta_s",
    "indicadores", "referencias", "histograma", "cola", "incumplimientos", "serie",
)


def _f(x) -> float | None:
    """Float de Python apto para JSON (None si no es finito)."""
    x = float(x)
    return x if math.isfinite(x) else None


def cota_redonda(maximo: float) -> float:
    """Menor número de la forma {1; 2; 2,5; 5}·10^k que es ≥ maximo (1 si maximo ≤ 0)."""
    if not maximo > 0:
        return 1.0
    base = 10.0 ** math.floor(math.log10(maximo))
    for m in (1.0, 2.0, 2.5, 5.0, 10.0):
        if m * base >= maximo:
            return m * base
    return 10.0 * base


def ic95_var(perdidas: np.ndarray, alfa: float) -> tuple[float, float]:
    """IC 95 % asintótico (no paramétrico) del cuantil α mediante estadísticos de orden."""
    n = perdidas.shape[0]
    centro = n * alfa
    amplitud = Z_95 * math.sqrt(n * alfa * (1.0 - alfa))
    k_bajo = min(max(math.floor(centro - amplitud), 1), n)
    k_alto = min(max(math.ceil(centro + amplitud), 1), n)
    ordenados = np.partition(perdidas, (k_bajo - 1, k_alto - 1))
    return float(ordenados[k_bajo - 1]), float(ordenados[k_alto - 1])


class ConstructorInstantaneas:
    """Construye las instantáneas de una simulación. Guarda solo la cota del histograma y la serie."""

    def __init__(self, simulacion_id: str, total: int, confianza: float, n_creditos: int, pd_media: float):
        if not 0.0 < confianza < 1.0:
            raise ValueError("El nivel de confianza debe estar en (0, 1).")
        self.simulacion_id = simulacion_id
        self.total = int(total)
        self.confianza = float(confianza)
        self.n_creditos = int(n_creditos)
        self.pd_media = float(pd_media)
        self._cota = 1.0
        self._serie: dict[str, list] = {k: [] for k in (
            "escenarios", "var", "expected_shortfall", "perdida_esperada", "frecuencia_incumplimiento",
            "var_ic_rel", "el_error_rel")}

    def construir(self, hechos: int, perdidas: np.ndarray, n_incumplimientos: np.ndarray,
                  estado: str = "ejecutando", transcurrido_s: float = 0.0) -> dict:
        """Instantánea del prefijo (perdidas y n_incumplimientos deben tener longitud `hechos`)."""
        if hechos < 1 or perdidas.shape[0] != hechos or n_incumplimientos.shape[0] != hechos:
            raise ValueError("El prefijo debe tener exactamente `hechos` escenarios (al menos uno).")
        est = metricas.estadisticas(perdidas, self.confianza)
        var, es, media = est["var"], est["expected_shortfall"], est["perdida_esperada"]
        ic_bajo, ic_alto = ic95_var(perdidas, self.confianza)
        frecuencia = float(n_incumplimientos.mean() / self.n_creditos)
        error_media = est["desviacion_estandar"] / math.sqrt(hechos)

        # Histograma con aristas estables: la cota solo crece.
        if est["perdida_maxima"] > self._cota:
            self._cota = cota_redonda(est["perdida_maxima"])
        aristas = np.linspace(0.0, self._cota, INTERVALOS_HISTOGRAMA + 1)
        cuentas, _ = np.histogram(perdidas, bins=aristas)

        # Cola: pérdidas estrictamente mayores que el VaR.
        cola = perdidas[perdidas > var]
        if cola.size:
            cuentas_cola, aristas_cola = np.histogram(cola, bins=INTERVALOS_COLA, range=(var, float(cola.max())))
        else:
            cuentas_cola, aristas_cola = np.zeros(0, dtype=np.int64), np.array([var])

        inc = np.bincount(n_incumplimientos)

        s = self._serie
        s["escenarios"].append(int(hechos))
        s["var"].append(_f(var))
        s["expected_shortfall"].append(_f(es))
        s["perdida_esperada"].append(_f(media))
        s["frecuencia_incumplimiento"].append(_f(frecuencia))
        s["var_ic_rel"].append(_f((ic_alto - ic_bajo) / var) if var > 0 else None)
        s["el_error_rel"].append(_f(error_media / media) if media > 0 else None)

        velocidad = hechos / transcurrido_s if transcurrido_s > 0 else None
        return {
            "simulacion_id": self.simulacion_id,
            "estado": estado,
            "hechos": int(hechos),
            "total": self.total,
            "progreso": hechos / self.total,
            "transcurrido_s": _f(transcurrido_s),
            "escenarios_por_s": _f(velocidad) if velocidad is not None else None,
            "eta_s": _f((self.total - hechos) / velocidad) if velocidad else None,
            "indicadores": {
                **{k: _f(v) for k, v in est.items()},
                "frecuencia_incumplimiento_media": _f(frecuencia),
                "var_ic95": [_f(ic_bajo), _f(ic_alto)],
            },
            "referencias": {"pd_media": _f(self.pd_media)},
            "histograma": {"aristas": [_f(a) for a in aristas], "cuentas": [int(c) for c in cuentas]},
            "cola": {
                "umbral": _f(var),
                "escenarios": int(cola.size),
                "aristas": [_f(a) for a in aristas_cola],
                "cuentas": [int(c) for c in cuentas_cola],
            },
            "incumplimientos": {
                "numero_incumplimientos": list(range(inc.shape[0])),
                "escenarios": [int(c) for c in inc],
            },
            "serie": self._serie_diezmada(),
        }

    def _serie_diezmada(self) -> dict:
        n = len(self._serie["escenarios"])
        if n <= PUNTOS_SERIE:
            return {k: list(v) for k, v in self._serie.items()}
        idx = np.unique(np.round(np.linspace(0, n - 1, PUNTOS_SERIE)).astype(int))
        return {k: [v[i] for i in idx] for k, v in self._serie.items()}
