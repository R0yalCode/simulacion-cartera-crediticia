"""Entidades de cartera. El origen distingue datos reales de datos sintéticos."""

from dataclasses import dataclass, field

import numpy as np

from app.config import ORIGENES_VALIDOS
from app.errores import ErrorDominio


@dataclass(frozen=True)
class Credito:
    identificador: str
    ead: float
    pd: float
    rho: float


@dataclass(frozen=True)
class Cartera:
    id: str
    nombre: str
    origen: str
    creditos: tuple[Credito, ...] = field(default_factory=tuple)

    def __post_init__(self):
        if self.origen not in ORIGENES_VALIDOS:
            raise ErrorDominio(f"Origen de cartera no válido: {self.origen}.")
        if not self.creditos:
            raise ErrorDominio("La cartera no contiene créditos.")
        ids = [c.identificador for c in self.creditos]
        if len(set(ids)) != len(ids):
            raise ErrorDominio("Los identificadores de crédito deben ser únicos.")

    @property
    def es_sintetica(self) -> bool:
        return self.origen == "sintetica"

    @property
    def n(self) -> int:
        return len(self.creditos)

    def vectores(self) -> dict[str, np.ndarray]:
        return {
            "ead": np.array([c.ead for c in self.creditos], dtype=np.float64),
            "pd": np.array([c.pd for c in self.creditos], dtype=np.float64),
            "rho": np.array([c.rho for c in self.creditos], dtype=np.float64),
        }
