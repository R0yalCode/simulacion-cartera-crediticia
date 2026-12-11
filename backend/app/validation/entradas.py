"""Política numérica de las entradas: una única definición de dominio, límites y precisión por variable.

La usan el lector de CSV, los esquemas de la API y la inspección de literales JSON. Pasos, en orden:
1. El texto debe ser un literal decimal (sin «nan», «inf», hexadecimales ni separadores «_»).
2. Su longitud y sus cifras significativas deben caber en un float64 sin redondeo silencioso.
3. El valor debe ser finito y estar dentro del dominio de la variable.
4. No puede tener más decimales de los permitidos para la variable.
Ninguna entrada inválida se redondea ni se recorta para volverla válida: se rechaza con un mensaje que
nombra la variable y el rango permitido. Justificación de cada límite: docs/metodologia/limites.md.
"""

import json
import math
import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

from app.config import (
    CONFIANZAS_PERMITIDAS,
    CREDITOS_SINTETICOS_MAX,
    CREDITOS_SINTETICOS_MIN,
    DECIMALES,
    DIGITOS_SIGNIFICATIVOS_MAX,
    EAD_MAXIMA,
    ESCENARIOS_MAX,
    ESCENARIOS_MIN,
    LONGITUD_LITERAL_MAX,
    SEMILLA_MAXIMA,
    SEVERIDAD_LIMITES,
)
from app.errores import ErrorDominio

_LITERAL = re.compile(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?")


class NumeroInvalido(ErrorDominio):
    """Entrada numérica fuera de la política (HTTP 422 con el campo concreto)."""

    def __init__(self, campo: str, mensaje: str):
        super().__init__(f"{campo}: {mensaje}")
        self.campo = campo
        self.mensaje = mensaje


@dataclass(frozen=True)
class Regla:
    """Dominio de una variable. None en un extremo = sin cota por ese lado."""

    nombre: str
    minimo: float | None = None
    maximo: float | None = None
    min_inclusivo: bool = True
    max_inclusivo: bool = True
    decimales: int | None = None
    entero: bool = False
    permitidos: tuple[float, ...] | None = None

    def rango(self) -> str:
        if self.permitidos is not None:
            return "uno de " + ", ".join(_fmt(v) for v in self.permitidos)
        izq = "[" if self.min_inclusivo else "("
        der = "]" if self.max_inclusivo else ")"
        return f"{izq}{_fmt(self.minimo)}, {_fmt(self.maximo)}{der}"

    def a_dict(self) -> dict:
        return {
            "minimo": self.minimo, "maximo": self.maximo,
            "min_inclusivo": self.min_inclusivo, "max_inclusivo": self.max_inclusivo,
            "decimales": self.decimales, "entero": self.entero,
            "permitidos": list(self.permitidos) if self.permitidos is not None else None,
            "rango": self.rango(),
        }


def _fmt(v: float | None) -> str:
    if v is None:
        return "∞"
    return str(int(v)) if float(v).is_integer() and abs(v) < 1e16 else repr(v)


_SIMBOLOS = {"xi": "ξ", "lam": "λ", "gamma": "γ", "delta": "δ"}


def _regla_severidad(nombre: str) -> Regla:
    minimo, maximo, min_incl = SEVERIDAD_LIMITES[nombre]
    return Regla(_SIMBOLOS[nombre], minimo, maximo, min_incl, True, DECIMALES["severidad"])


REGLAS: dict[str, Regla] = {
    "pd": Regla("PD", 0.0, 1.0, False, False, DECIMALES["pd"]),
    "rho": Regla("ρ", 0.0, 1.0, True, False, DECIMALES["rho"]),
    "ead": Regla("EAD", 0.0, EAD_MAXIMA, False, True, DECIMALES["ead"]),
    "lgd": Regla("LGD", 0.0, 1.0, True, True),  # resultado del modelo, no entrada: se documenta y se prueba
    "confianza": Regla("Nivel de confianza", permitidos=CONFIANZAS_PERMITIDAS),
    "escenarios": Regla("Número de escenarios", ESCENARIOS_MIN, ESCENARIOS_MAX, entero=True),
    "semilla": Regla("Semilla", 0, SEMILLA_MAXIMA, entero=True),
    "numero_creditos": Regla("Número de créditos sintéticos", CREDITOS_SINTETICOS_MIN, CREDITOS_SINTETICOS_MAX, entero=True),
    "xi": _regla_severidad("xi"),
    "lam": _regla_severidad("lam"),
    "gamma": _regla_severidad("gamma"),
    "delta": _regla_severidad("delta"),
}


def decimales_de(valor: Decimal) -> int:
    exponente = valor.as_tuple().exponent
    return max(0, -exponente) if isinstance(exponente, int) else 0


def _cifras_significativas(valor: Decimal) -> int:
    digitos = valor.as_tuple().digits
    sin_ceros = "".join(map(str, digitos)).lstrip("0").rstrip("0")
    return max(1, len(sin_ceros))


def analizar_literal(texto: str, campo: str) -> Decimal:
    """Pasos 1 y 2: literal decimal representable sin pérdida. Devuelve el valor exacto escrito."""
    bruto = texto.strip()
    if not bruto:
        raise NumeroInvalido(campo, "es obligatorio.")
    if len(bruto) > LONGITUD_LITERAL_MAX:
        raise NumeroInvalido(campo, f"el número es demasiado largo (más de {LONGITUD_LITERAL_MAX} caracteres).")
    if not _LITERAL.fullmatch(bruto):
        raise NumeroInvalido(campo, f"'{bruto}' no es un número válido (NaN e Infinity no se admiten).")
    try:
        valor = Decimal(bruto)
    except InvalidOperation as exc:  # el patrón ya lo impide; defensa en profundidad
        raise NumeroInvalido(campo, f"'{bruto}' no es un número válido.") from exc
    if _cifras_significativas(valor) > DIGITOS_SIGNIFICATIVOS_MAX:
        raise NumeroInvalido(
            campo,
            f"tiene más de {DIGITOS_SIGNIFICATIVOS_MAX} cifras significativas; la precisión de doble "
            "precisión no puede representarlo sin redondearlo.",
        )
    if not math.isfinite(float(valor)):
        raise NumeroInvalido(campo, "está fuera de los límites representables (no es finito).")
    return valor


def validar_valor(clave: str, valor: Decimal | float | int, campo: str | None = None,
                  comprobar_decimales: bool = True) -> float:
    """Pasos 3 y 4 para la variable `clave` de REGLAS. Devuelve el valor como float (o int)."""
    regla = REGLAS[clave]
    campo = campo or clave
    if isinstance(valor, bool):
        raise NumeroInvalido(campo, "debe ser un número, no verdadero/falso.")
    if isinstance(valor, float) and not math.isfinite(valor):
        raise NumeroInvalido(campo, "debe ser un número finito (NaN e Infinity no se admiten).")
    exacto = valor if isinstance(valor, Decimal) else Decimal(repr(valor) if isinstance(valor, float) else valor)
    if regla.entero and exacto != exacto.to_integral_value():
        raise NumeroInvalido(campo, "debe ser un número entero.")
    numero = float(exacto)
    if regla.permitidos is not None:
        if numero not in regla.permitidos:
            raise NumeroInvalido(campo, f"debe ser {regla.rango()}.")
        return numero
    fuera = (
        (regla.minimo is not None and (numero < regla.minimo or (not regla.min_inclusivo and numero == regla.minimo)))
        or (regla.maximo is not None and (numero > regla.maximo or (not regla.max_inclusivo and numero == regla.maximo)))
    )
    if fuera:
        raise NumeroInvalido(campo, f"{regla.nombre} = {_fmt_entrada(exacto)} está fuera del rango permitido {regla.rango()}.")
    if comprobar_decimales and regla.decimales is not None and decimales_de(exacto.normalize() if exacto != 0 else Decimal(0)) > regla.decimales:
        raise NumeroInvalido(campo, f"{regla.nombre} admite como máximo {regla.decimales} decimales.")
    return int(exacto) if regla.entero else numero


def _fmt_entrada(v: Decimal) -> str:
    texto = format(v, "f") if abs(v.adjusted()) < 20 else format(v, "e")
    return texto if len(texto) <= 24 else texto[:21] + "…"


def leer_numero(texto: str, clave: str, campo: str | None = None) -> float:
    """Texto → número validado según la variable (usado por el lector de CSV)."""
    campo = campo or clave
    return validar_valor(clave, analizar_literal(texto, campo), campo)


def limites_publicos() -> dict:
    """Tabla de límites que expone la API para que el frontend valide con los mismos valores."""
    return {
        "variables": {clave: regla.a_dict() for clave, regla in REGLAS.items()},
        "digitos_significativos_max": DIGITOS_SIGNIFICATIVOS_MAX,
        "longitud_literal_max": LONGITUD_LITERAL_MAX,
    }


# Inspección de literales JSON -------------------------------------------------------------------
class _Literal(str):
    """Texto original de un número del JSON, antes de convertirlo a float."""


class _Constante(str):
    """NaN, Infinity o -Infinity: el módulo json de Python los acepta aunque no son JSON estándar."""


def verificar_literales_json(cuerpo: bytes) -> None:
    """Rechaza NaN/Infinity, números no representables y literales con precisión excesiva.

    json.loads convierte en silencio 0.999999999999999999 en 1.0 y 1e9999 en inf antes de que Pydantic
    vea el valor; aquí se examina el texto original de cada número con su ruta en el cuerpo. Si el
    cuerpo no es JSON válido no hace nada: FastAPI ya responde 422 «json_invalid».
    """
    if not cuerpo:
        return
    try:
        datos = json.loads(cuerpo, parse_float=_Literal, parse_int=_Literal, parse_constant=_Constante)
    except (ValueError, RecursionError):
        return
    _recorrer(datos, [])


def _recorrer(nodo, ruta: list[str]) -> None:
    campo = ".".join(ruta) or "cuerpo"
    if isinstance(nodo, _Constante):
        raise NumeroInvalido(campo, f"{nodo} no es un número finito válido.")
    if isinstance(nodo, _Literal):
        analizar_literal(nodo, campo)
    elif isinstance(nodo, dict):
        for clave, valor in nodo.items():
            _recorrer(valor, [*ruta, str(clave)])
    elif isinstance(nodo, list):
        for i, valor in enumerate(nodo):
            _recorrer(valor, [*ruta, str(i)])
