"""Aplicación FastAPI: monta rutas, manejo de errores y almacén persistente."""

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.rutas import router
from app.config import DIR_DATOS
from app.errores import ConflictoError, ErrorDominio, NoEncontrado, ValidacionCSV
from app.repositories.almacen import Almacen

# Mensajes en español para los tipos de error de validación más frecuentes de Pydantic v2.
_MENSAJES_VALIDACION = {
    "missing": "es obligatorio",
    "greater_than": "debe ser mayor que {gt}",
    "greater_than_equal": "debe ser mayor o igual que {ge}",
    "less_than": "debe ser menor que {lt}",
    "less_than_equal": "debe ser menor o igual que {le}",
    "int_parsing": "debe ser un número entero",
    "int_type": "debe ser un número entero",
    "int_from_float": "debe ser un número entero",
    "float_parsing": "debe ser un número",
    "float_type": "debe ser un número",
    "bool_parsing": "debe ser verdadero o falso",
    "bool_type": "debe ser verdadero o falso",
    "string_type": "debe ser un texto",
    "string_too_short": "debe tener al menos {min_length} caracteres",
    "string_too_long": "debe tener como máximo {max_length} caracteres",
    "json_invalid": "el cuerpo de la petición no es JSON válido",
    "model_attributes_type": "debe ser un objeto",
    "dict_type": "debe ser un objeto",
}


def _errores_validacion(exc: RequestValidationError) -> list[dict]:
    """Convierte los errores de Pydantic en [{campo, mensaje}] legibles."""
    errores = []
    for e in exc.errors():
        loc = [str(x) for x in e.get("loc", ()) if x not in ("body", "query", "path")]
        campo = ".".join(loc) if loc and e.get("type") != "json_invalid" else "cuerpo"
        plantilla = _MENSAJES_VALIDACION.get(e.get("type", ""))
        try:
            mensaje = plantilla.format(**(e.get("ctx") or {})) if plantilla else str(e.get("msg", "valor no válido"))
        except (KeyError, IndexError):
            mensaje = str(e.get("msg", "valor no válido"))
        errores.append({"campo": campo, "mensaje": mensaje})
    return errores


def crear_app(directorio_datos: Path | None = None) -> FastAPI:
    app = FastAPI(title="Simulación de cartera crediticia", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    almacen = Almacen(directorio_datos or DIR_DATOS)
    almacen.marcar_huerfanas_como_fallidas()
    app.state.almacen = almacen
    app.include_router(router)

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError):
        errores = _errores_validacion(exc)
        detalle = "; ".join(f"{e['campo']}: {e['mensaje']}" for e in errores)
        return JSONResponse(status_code=422, content={
            "codigo": "dato_invalido",
            "mensaje": f"Los datos enviados no son válidos ({detalle}).",
            "errores": errores,
        })

    @app.exception_handler(ValidacionCSV)
    async def _csv(_: Request, exc: ValidacionCSV):
        return JSONResponse(status_code=422, content={"codigo": "csv_invalido", "mensaje": exc.args[0], "errores": exc.errores})

    @app.exception_handler(ErrorDominio)
    async def _dominio(_: Request, exc: ErrorDominio):
        return JSONResponse(status_code=422, content={"codigo": "dato_invalido", "mensaje": str(exc)})

    @app.exception_handler(NoEncontrado)
    async def _no_encontrado(_: Request, exc: NoEncontrado):
        return JSONResponse(status_code=404, content={"codigo": "no_encontrado", "mensaje": str(exc)})

    @app.exception_handler(ConflictoError)
    async def _conflicto(_: Request, exc: ConflictoError):
        return JSONResponse(status_code=409, content={"codigo": exc.codigo, "mensaje": exc.mensaje, "detalles": exc.detalles})

    return app


app = crear_app()
