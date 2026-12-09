"""Limitador de cadencia para publicar instantáneas parciales (ronda 3, B5).

Calcular una instantánea cuesta tiempo (VaR, ES, histogramas sobre el prefijo simulado). Para que
el seguimiento en vivo no ralentice el motor, se publica como máximo una instantánea cada

    intervalo = max(intervalo_minimo_s, factor_coste × coste de la última publicación)

Con factor_coste = 10, el tiempo dedicado a publicar es como mucho ≈ 1/(1 + 10) ≈ 9 % del total
(sobrecoste ≤ 10 %, criterio del plan). La publicación FINAL (hechos == total) nunca se descarta:
la última instantánea debe existir siempre y coincidir con el resultado final.

El reloj es inyectable para poder probar la cadencia sin esperas reales. No consume el generador ni
toca la muestra: solo decide CUÁNDO publicar.
"""

import time
from typing import Callable

INTERVALO_MINIMO_S = 0.1
FACTOR_COSTE = 10.0


class LimitadorCadencia:
    def __init__(self, intervalo_minimo_s: float = INTERVALO_MINIMO_S, factor_coste: float = FACTOR_COSTE,
                 reloj: Callable[[], float] = time.perf_counter):
        if intervalo_minimo_s < 0 or factor_coste < 0:
            raise ValueError("El intervalo mínimo y el factor de coste no pueden ser negativos.")
        self.intervalo_minimo_s = float(intervalo_minimo_s)
        self.factor_coste = float(factor_coste)
        self._reloj = reloj
        self._ultima_fin: float | None = None
        self._ultimo_coste = 0.0
        self.publicaciones = 0
        self.descartadas = 0

    @property
    def intervalo_actual(self) -> float:
        return max(self.intervalo_minimo_s, self.factor_coste * self._ultimo_coste)

    def debe_publicar(self, hechos: int, total: int) -> bool:
        """True si toca publicar: la primera vez, la final (hechos == total) o si ya pasó el intervalo."""
        if hechos >= total or self._ultima_fin is None:
            return True
        if self._reloj() - self._ultima_fin >= self.intervalo_actual:
            return True
        self.descartadas += 1
        return False

    def registrar_publicacion(self, inicio: float, fin: float) -> None:
        """Registra una publicación hecha entre `inicio` y `fin` (medidos con el mismo reloj)."""
        if fin < inicio:
            raise ValueError("El fin de la publicación no puede ser anterior a su inicio.")
        self._ultimo_coste = fin - inicio
        self._ultima_fin = fin
        self.publicaciones += 1

    def ahora(self) -> float:
        return self._reloj()
