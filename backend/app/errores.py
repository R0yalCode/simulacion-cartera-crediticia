"""Excepciones de dominio. La API las traduce a códigos HTTP."""


class ErrorDominio(ValueError):
    """Dato o configuración inválidos. Bloquea la ejecución (HTTP 422)."""


class NoEncontrado(LookupError):
    """Recurso inexistente (HTTP 404)."""


class ConflictoError(RuntimeError):
    """Estado incompatible o advertencia que requiere decisión (HTTP 409)."""

    def __init__(self, codigo: str, mensaje: str, detalles=None):
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.detalles = detalles


class SimulacionCancelada(Exception):
    """El usuario canceló la simulación; la lanza el observador del motor entre bloques (ronda 3, B3)."""


class ValidacionCSV(ErrorDominio):
    """Errores por fila en la carga de una cartera CSV (HTTP 422)."""

    def __init__(self, errores: list[dict]):
        super().__init__("La cartera contiene errores de validación.")
        self.errores = errores
