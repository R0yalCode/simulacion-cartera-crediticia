"""Esquemas de entrada de la API (Pydantic v2). Las restricciones replican las del dominio.

Los números son estrictos: un entero no se acepta como texto ("5"), como decimal (1000.0) ni como
booleano, y un decimal no se acepta como texto. NaN e Infinity se rechazan. Dominio, rango y decimales
de cada variable proceden de app/validation/entradas.py (REGLAS), la misma tabla que usa el lector de
CSV y que la API publica en GET /api/v1/limits para el frontend.
"""

from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, Strict

from app.config import (
    CONFIANZA_DEFECTO,
    CREDITOS_SINTETICOS_MAX,
    CREDITOS_SINTETICOS_MIN,
    ESCENARIOS_DEFECTO,
    ESCENARIOS_MAX,
    ESCENARIOS_MIN,
    MAX_BYTES_CSV,
    SEMILLA_DEFECTO,
    SEMILLA_MAXIMA,
    SEVERIDAD_DEFECTO,
)
from app.validation.entradas import NumeroInvalido, validar_valor


def _regla(clave: str):
    """Validador Pydantic que aplica la regla de REGLAS[clave] (dominio y decimales)."""

    def validar(valor):
        try:
            return validar_valor(clave, valor)
        except NumeroInvalido as exc:
            raise ValueError(exc.mensaje) from None

    return AfterValidator(validar)


Entero = Annotated[int, Strict()]
Decimal64 = Annotated[float, Strict(), Field(allow_inf_nan=False)]


class _Entrada(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CargaCSV(_Entrada):
    nombre: str = Field(min_length=1, max_length=120)
    contenido_csv: str = Field(min_length=1, max_length=MAX_BYTES_CSV)


class CreacionSintetica(_Entrada):
    numero_creditos: Annotated[Entero, Field(ge=CREDITOS_SINTETICOS_MIN, le=CREDITOS_SINTETICOS_MAX)] = 200
    semilla: Annotated[Entero, Field(ge=0, le=SEMILLA_MAXIMA)] = SEMILLA_DEFECTO


class SeveridadIn(_Entrada):
    xi: Annotated[Decimal64, _regla("xi")] = SEVERIDAD_DEFECTO["xi"]
    lam: Annotated[Decimal64, Field(gt=0), _regla("lam")] = SEVERIDAD_DEFECTO["lam"]
    gamma: Annotated[Decimal64, _regla("gamma")] = SEVERIDAD_DEFECTO["gamma"]
    delta: Annotated[Decimal64, Field(gt=0), _regla("delta")] = SEVERIDAD_DEFECTO["delta"]


class ConfiguracionSimulacion(_Entrada):
    """Parámetros de una corrida. La comparten la simulación y los escenarios personalizados."""

    cartera_id: str = Field(min_length=1, max_length=120)
    escenarios: Annotated[Entero, Field(ge=ESCENARIOS_MIN, le=ESCENARIOS_MAX)] = ESCENARIOS_DEFECTO
    confianza: Annotated[Decimal64, _regla("confianza")] = CONFIANZA_DEFECTO
    semilla: Annotated[Entero, Field(ge=0, le=SEMILLA_MAXIMA)] = SEMILLA_DEFECTO
    severidad: SeveridadIn = Field(default_factory=SeveridadIn)


class SimulacionIn(ConfiguracionSimulacion):
    aceptar_advertencia_calidad: Annotated[bool, Strict()] = False


class EscenarioPersonalizadoIn(_Entrada):
    nombre: str = Field(min_length=1, max_length=80)
    descripcion: str = Field(default="", max_length=300)
    configuracion: ConfiguracionSimulacion


class ValidacionIn(_Entrada):
    semilla: Annotated[Entero, Field(ge=0, le=SEMILLA_MAXIMA)] = SEMILLA_DEFECTO
    muestra: Annotated[Entero, Field(ge=10_000, le=1_000_000)] = 100_000
