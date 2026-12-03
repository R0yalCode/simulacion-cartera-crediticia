"""Generador congruencial lineal (LCG).

Recurrencia: X(n+1) = (a·X(n) + c) mod m, con X(0) = semilla.
La salida son los valores X(1), X(2), ... convertidos a uniformes U(0,1) mediante
U = (X + 1/2) / m, lo que garantiza U estrictamente dentro de (0, 1).

Implementación: la secuencia es exactamente la del LCG secuencial, pero se calcula
por bloques con potencias precomputadas: X(k+j) = (A_j·X(k) + C_j) mod m, donde
A_j = a^j mod m y C_j = c·(a^(j-1) + ... + 1) mod m. Con m ≤ 2^32 todas las
operaciones caben exactamente en uint64.
"""

from functools import lru_cache

import numpy as np

from app.config import LCG_A, LCG_C, LCG_M, SEMILLA_MAXIMA

TAMANO_BLOQUE_LCG = 65_536


@lru_cache(maxsize=8)
def _potencias(a: int, c: int, m: int, bloque: int) -> tuple[np.ndarray, np.ndarray]:
    A = np.empty(bloque, dtype=np.uint64)
    C = np.empty(bloque, dtype=np.uint64)
    a_j, c_j = 1, 0
    for j in range(bloque):
        a_j = (a_j * a) % m
        c_j = (a * c_j + c) % m
        A[j] = a_j
        C[j] = c_j
    A.setflags(write=False)
    C.setflags(write=False)
    return A, C


class LCG:
    """Generador congruencial lineal con semilla configurable y reproducible."""

    def __init__(
        self,
        semilla: int,
        a: int = LCG_A,
        c: int = LCG_C,
        m: int = LCG_M,
        tamano_bloque: int = TAMANO_BLOQUE_LCG,
    ):
        if not 0 < m <= 2**32:
            raise ValueError("El módulo m debe estar en (0, 2^32].")
        if not 0 <= semilla <= SEMILLA_MAXIMA:
            raise ValueError("La semilla debe estar entre 0 y 2^32 - 1.")
        if tamano_bloque < 1:
            raise ValueError("El tamaño de bloque debe ser positivo.")
        self.a, self.c, self.m = int(a), int(c), int(m)
        self._estado = int(semilla) % self.m
        self._bloque = int(tamano_bloque)
        self._A, self._C = _potencias(self.a, self.c, self.m, self._bloque)

    @property
    def semilla_inicial_estado(self) -> int:
        return self._estado

    def enteros(self, n: int) -> np.ndarray:
        """Devuelve X(1), ..., X(n) como uint64, avanzando el estado."""
        if n < 0:
            raise ValueError("n no puede ser negativo.")
        salida = np.empty(n, dtype=np.uint64)
        m = np.uint64(self.m)
        pos = 0
        while pos < n:
            k = min(self._bloque, n - pos)
            x = (self._A[:k] * np.uint64(self._estado) + self._C[:k]) % m
            salida[pos:pos + k] = x
            self._estado = int(x[-1])
            pos += k
        return salida

    def uniformes(self, n: int) -> np.ndarray:
        """Devuelve n uniformes U(0,1) estrictamente interiores."""
        return (self.enteros(n).astype(np.float64) + 0.5) / self.m


def secuencia_referencia(semilla: int, n: int, a: int = LCG_A, c: int = LCG_C, m: int = LCG_M) -> list[int]:
    """Implementación secuencial directa, usada como referencia en las pruebas."""
    x = int(semilla) % m
    salida = []
    for _ in range(n):
        x = (a * x + c) % m
        salida.append(x)
    return salida
