"""Aplicación FastAPI: monta rutas, manejo de errores y almacén persistente."""

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.rutas import router
from app.config import DIR_DATOS
from app.errores import ConflictoError, ErrorDominio, NoEncontrado, ValidacionCSV
from app.repositories.almacen import Almacen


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
