"""Esquemas de entrada de la API (Pydantic v2). Las restricciones replican las del dominio."""

from pydantic import BaseModel, Field

from app.config import (
    ESCENARIOS_DEFECTO,
    ESCENARIOS_MAX,
    ESCENARIOS_MIN,
    CONFIANZA_DEFECTO,
    MAX_BYTES_CSV,
    SEMILLA_DEFECTO,
    SEMILLA_MAXIMA,
    SEVERIDAD_DEFECTO,
)


class CargaCSV(BaseModel):
    nombre: str = Field(min_length=1, max_length=120)
    contenido_csv: str = Field(min_length=1, max_length=MAX_BYTES_CSV)


class CreacionSintetica(BaseModel):
    numero_creditos: int = Field(default=200, ge=10, le=1000)
    semilla: int = Field(default=SEMILLA_DEFECTO, ge=0, le=SEMILLA_MAXIMA)


class SeveridadIn(BaseModel):
    xi: float = SEVERIDAD_DEFECTO["xi"]
    lam: float = Field(default=SEVERIDAD_DEFECTO["lam"], gt=0)
    gamma: float = SEVERIDAD_DEFECTO["gamma"]
    delta: float = Field(default=SEVERIDAD_DEFECTO["delta"], gt=0)


class SimulacionIn(BaseModel):
    cartera_id: str = Field(min_length=1)
    escenarios: int = Field(default=ESCENARIOS_DEFECTO, ge=ESCENARIOS_MIN, le=ESCENARIOS_MAX)
    confianza: float = Field(default=CONFIANZA_DEFECTO, gt=0, lt=1)
    semilla: int = Field(default=SEMILLA_DEFECTO, ge=0, le=SEMILLA_MAXIMA)
    severidad: SeveridadIn = Field(default_factory=SeveridadIn)
    aceptar_advertencia_calidad: bool = False


class ValidacionIn(BaseModel):
    semilla: int = Field(default=SEMILLA_DEFECTO, ge=0, le=SEMILLA_MAXIMA)
    muestra: int = Field(default=100_000, ge=10_000, le=1_000_000)
