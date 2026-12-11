"""Aplicación FastAPI: monta rutas, manejo de errores y almacén persistente."""

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.rutas import router
from app.config import DIR_DATOS, MAX_BYTES_PETICION
from app.errores import ConflictoError, ErrorDominio, NoEncontrado, ValidacionCSV
from app.repositories.almacen import Almacen
from app.validation.entradas import REGLAS, NumeroInvalido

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
    "finite_number": "debe ser un número finito (NaN e Infinity no se admiten)",
    "extra_forbidden": "no es un campo admitido",
}


def _respuesta_413() -> JSONResponse:
    return JSONResponse(status_code=413, content={
        "codigo": "cuerpo_demasiado_grande",
        "mensaje": f"La petición supera el tamaño máximo de {MAX_BYTES_PETICION} bytes.",
    })


class LimiteCuerpo:
    """Middleware ASGI: rechaza con 413 los cuerpos mayores que `maximo` bytes.

    Comprueba Content-Length antes de leer nada y, si falta (transferencia por bloques), cuenta los
    bytes recibidos y corta al superar el límite, para que un cuerpo enorme no llegue a memoria.
    """

    class _Excedido(StarletteHTTPException):
        # HTTPException: FastAPI la deja pasar al leer el cuerpo (cualquier otra excepción la convierte
        # en un 400 «error parsing the body») y la atiende el manejador _http de crear_app.
        def __init__(self):
            super().__init__(status_code=413)

    def __init__(self, app, maximo: int):
        self.app = app
        self.maximo = maximo

    async def _rechazar(self, send) -> None:
        await _respuesta_413()({"type": "http"}, None, send)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        longitud = dict(scope.get("headers") or []).get(b"content-length")
        if longitud is not None and (not longitud.isdigit() or int(longitud) > self.maximo):
            return await self._rechazar(send)
        recibidos = 0
        iniciada = False

        async def recibir():
            nonlocal recibidos
            mensaje = await receive()
            if mensaje["type"] == "http.request":
                recibidos += len(mensaje.get("body", b""))
                if recibidos > self.maximo:
                    raise LimiteCuerpo._Excedido()
            return mensaje

        async def enviar(mensaje):
            nonlocal iniciada
            iniciada = iniciada or mensaje["type"] == "http.response.start"
            await send(mensaje)

        try:
            await self.app(scope, recibir, enviar)
        except LimiteCuerpo._Excedido:
            if not iniciada:
                await self._rechazar(send)


_TIPOS_RANGO = ("greater_than", "greater_than_equal", "less_than", "less_than_equal")


def _errores_validacion(exc: RequestValidationError) -> list[dict]:
    """Convierte los errores de Pydantic en [{campo, mensaje}] legibles."""
    errores = []
    for e in exc.errors():
        loc = [str(x) for x in e.get("loc", ()) if x not in ("body", "query", "path")]
        campo = ".".join(loc) if loc and e.get("type") != "json_invalid" else "cuerpo"
        if e.get("type") == "value_error" and (e.get("ctx") or {}).get("error") is not None:
            errores.append({"campo": campo, "mensaje": str(e["ctx"]["error"])})
            continue
        if "input" in e and e["input"] is None and str(e.get("type", "")).endswith("_type"):
            # null en un campo numérico u obligatorio: equivale a dejarlo vacío.
            errores.append({"campo": campo, "mensaje": "es obligatorio (no puede estar vacío ni ser null)"})
            continue
        plantilla = _MENSAJES_VALIDACION.get(e.get("type", ""))
        try:
            mensaje = plantilla.format(**(e.get("ctx") or {})) if plantilla else str(e.get("msg", "valor no válido"))
        except (KeyError, IndexError):
            mensaje = str(e.get("msg", "valor no válido"))
        regla = REGLAS.get(loc[-1]) if loc else None
        if regla is not None and e.get("type") in _TIPOS_RANGO:
            mensaje += f" (rango permitido: {regla.rango()})"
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
    app.add_middleware(LimiteCuerpo, maximo=MAX_BYTES_PETICION)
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

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException):
        # FastAPI responde 400 «There was an error parsing the body» cuando json.loads falla con algo que
        # no es un JSONDecodeError, p. ej. un entero de miles de cifras (límite de conversión de Python).
        if exc.status_code == 413:
            return _respuesta_413()
        if exc.status_code == 400 and exc.detail == "There was an error parsing the body":
            return JSONResponse(status_code=422, content={
                "codigo": "dato_invalido",
                "mensaje": "Los datos enviados no son válidos (cuerpo: contiene un número no representable).",
                "errores": [{"campo": "cuerpo", "mensaje": "contiene un número no representable"}],
            })
        return await http_exception_handler(request, exc)

    @app.exception_handler(NumeroInvalido)
    async def _numero(_: Request, exc: NumeroInvalido):
        return JSONResponse(status_code=422, content={
            "codigo": "dato_invalido",
            "mensaje": f"Los datos enviados no son válidos ({exc.campo}: {exc.mensaje}).",
            "errores": [{"campo": exc.campo, "mensaje": exc.mensaje}],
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
