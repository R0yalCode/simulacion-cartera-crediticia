"""Rutas REST de la primera fase. Todo cálculo ocurre en el backend."""

import asyncio
import json
import time

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response, StreamingResponse

from app.api.schemas import CargaCSV, CreacionSintetica, EscenarioPersonalizadoIn, SimulacionIn, ValidacionIn
from app.config import ALFA_SIGNIFICANCIA, CONFIANZA_DEFECTO, SEVERIDAD_DEFECTO, SEMILLA_DEFECTO
from app.domain import modelo as dm
from app.services import casos_uso as cu
from app.validation.entradas import limites_publicos, verificar_literales_json


async def _verificar_numeros(request: Request) -> None:
    """Examina el texto original de cada número del cuerpo JSON antes de que se convierta a float.

    json.loads acepta NaN/Infinity y redondea en silencio literales como 0.999999999999999999 → 1.0;
    esta comprobación los rechaza (422 con el campo concreto) antes de la validación de Pydantic.
    """
    if request.method in ("POST", "PUT", "PATCH"):
        verificar_literales_json(await request.body())


router = APIRouter(prefix="/api/v1", dependencies=[Depends(_verificar_numeros)])


def _almacen(request: Request):
    return request.app.state.almacen


@router.get("/health")
def salud():
    return {"estado": "ok"}


# Carteras -----------------------------------------------------------------------
@router.post("/portfolios", status_code=201)
def crear_cartera(cuerpo: CargaCSV, request: Request):
    return cu.crear_cartera_csv(_almacen(request), cuerpo.nombre, cuerpo.contenido_csv)


@router.post("/portfolios/sintetica", status_code=201)
def crear_cartera_sintetica(cuerpo: CreacionSintetica, request: Request):
    return cu.crear_cartera_sintetica(_almacen(request), cuerpo.numero_creditos, cuerpo.semilla)


@router.get("/portfolios")
def listar_carteras(request: Request):
    return cu.listar_carteras(_almacen(request))


@router.get("/portfolios/{cartera_id}")
def obtener_cartera(cartera_id: str, request: Request):
    return cu.resumen_cartera(cu.obtener_cartera(_almacen(request), cartera_id))


@router.get("/portfolios/{cartera_id}/credits")
def creditos(cartera_id: str, request: Request,
             desplazamiento: int = Query(0, ge=0), limite: int = Query(100, ge=1, le=500)):
    return cu.creditos_de_cartera(_almacen(request), cartera_id, desplazamiento, limite)


# Simulaciones --------------------------------------------------------------------
@router.post("/simulations", status_code=202)
def iniciar_simulacion(cuerpo: SimulacionIn, request: Request):
    return cu.iniciar_simulacion(
        _almacen(request),
        cuerpo.cartera_id,
        cuerpo.escenarios,
        cuerpo.confianza,
        cuerpo.semilla,
        cuerpo.severidad.model_dump(),
        cuerpo.aceptar_advertencia_calidad,
    )


@router.get("/simulations")
def listar_simulaciones(request: Request):
    return cu.listar_simulaciones(_almacen(request))


@router.get("/simulations/{sim_id}")
def estado_simulacion(sim_id: str, request: Request):
    return cu.obtener_simulacion(_almacen(request), sim_id)


# Seguimiento en vivo (ronda 3, B2) --------------------------------------------------
# El flujo SSE lee el registro en memoria (services/casos_uso.registro_progreso): exige un único
# proceso de Uvicorn. Es asíncrono para no ocupar un hilo del servidor por cliente conectado.
INTERVALO_SONDEO_S = 0.1
INTERVALO_LATIDO_S = 15.0
REINTENTO_MS = 2000


def _evento(tipo: str, datos: str, version: int | None = None) -> str:
    cabecera = f"id: {version}\n" if version is not None else ""
    return f"{cabecera}event: {tipo}\ndata: {datos}\n\n"


@router.post("/simulations/{sim_id}/cancel", status_code=202)
def cancelar(sim_id: str, request: Request):
    return cu.cancelar_simulacion(_almacen(request), sim_id)


@router.get("/simulations/{sim_id}/progress")
def progreso(sim_id: str, request: Request):
    return cu.progreso_simulacion(_almacen(request), sim_id)


@router.get("/simulations/{sim_id}/stream")
async def flujo(sim_id: str, request: Request):
    almacen = _almacen(request)
    if await asyncio.to_thread(almacen.obtener_simulacion, sim_id) is None:
        cu.progreso_simulacion(almacen, sim_id)  # lanza NoEncontrado → 404
    registro = cu.registro_progreso()

    async def eventos():
        yield f"retry: {REINTENTO_MS}\n\n"
        version_enviada, estado_enviado, ultimo_envio = 0, None, time.monotonic()
        while not await request.is_disconnected():
            lectura = registro.leer(sim_id)
            if lectura is None:
                # Fuera del registro: terminada hace tiempo o servidor reiniciado → estado desde SQLite.
                sim = await asyncio.to_thread(almacen.obtener_simulacion, sim_id)
                if sim["estado"] in cu.ESTADOS_TERMINALES:
                    yield _evento("fin", json.dumps(cu.evento_fin_desde_almacen(sim), ensure_ascii=False))
                    return
                if sim["estado"] != estado_enviado:
                    estado_enviado = sim["estado"]
                    yield _evento("estado", json.dumps({"estado": estado_enviado}))
                    ultimo_envio = time.monotonic()
            else:
                if lectura.datos and json.loads(lectura.datos)["version"] > version_enviada:
                    version_enviada = json.loads(lectura.datos)["version"]
                    yield _evento("progreso", lectura.datos, version_enviada)
                    ultimo_envio = time.monotonic()
                elif not lectura.datos and estado_enviado is None:
                    sim = await asyncio.to_thread(almacen.obtener_simulacion, sim_id)
                    estado_enviado = sim["estado"]
                    yield _evento("estado", json.dumps({"estado": estado_enviado}))
                    ultimo_envio = time.monotonic()
                if lectura.fin:
                    yield _evento("fin", lectura.fin, lectura.version)
                    return
            if time.monotonic() - ultimo_envio >= INTERVALO_LATIDO_S:
                yield ": latido\n\n"
                ultimo_envio = time.monotonic()
            await asyncio.sleep(INTERVALO_SONDEO_S)

    return StreamingResponse(eventos(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.get("/simulations/{sim_id}/results")
def resultados(sim_id: str, request: Request):
    return cu.resultados_simulacion(_almacen(request), sim_id)


@router.get("/simulations/{sim_id}/expected-loss-check")
def validar_perdida_esperada(sim_id: str, request: Request):
    return cu.validacion_perdida_esperada(_almacen(request), sim_id)


# Escenarios -------------------------------------------------------------------------
@router.get("/scenarios")
def escenarios_base():
    return cu.listar_escenarios_base()


@router.post("/scenarios/{escenario_id}/prepare")
def preparar_escenario(escenario_id: str, request: Request):
    return cu.preparar_escenario(_almacen(request), escenario_id)


@router.get("/scenarios/custom")
def escenarios_personalizados(request: Request):
    return cu.listar_escenarios_personalizados(_almacen(request))


@router.post("/scenarios/custom", status_code=201)
def crear_escenario_personalizado(cuerpo: EscenarioPersonalizadoIn, request: Request):
    return cu.crear_escenario_personalizado(
        _almacen(request), cuerpo.nombre, cuerpo.descripcion, cuerpo.configuracion.model_dump())


@router.delete("/scenarios/custom/{esc_id}", status_code=204)
def eliminar_escenario_personalizado(esc_id: str, request: Request):
    cu.eliminar_escenario_personalizado(_almacen(request), esc_id)
    return Response(status_code=204)


@router.get("/limits")
def limites():
    return limites_publicos()


# Modelos (documentación viva con los valores de configuración) --------------------
@router.get("/models")
def modelos():
    return {
        "parametros_por_defecto": {
            "confianza": CONFIANZA_DEFECTO,
            "semilla": SEMILLA_DEFECTO,
            "alfa_significancia": ALFA_SIGNIFICANCIA,
            "severidad_johnson_su": {**SEVERIDAD_DEFECTO, "nota": "NO CALIBRADOS: valores de arranque."},
        },
        "modelos": [
            {"id": "lcg", "nombre": "Generador congruencial lineal",
             "formula": "X(n+1) = (a·X(n) + c) mod m;  U = (X + 1/2)/m",
             "parametros": {"a": 1664525, "c": 1013904223, "m": 2**32},
             "formula_latex": r"X_{n+1} = (a X_n + c) \bmod m,\quad U_n = \frac{X_n + 1/2}{m}",
             "etapa": {"numero": 1, "nombre": "Generación"}, "uso": "calculo", "relaciones": ["normal"]},
            {"id": "normal", "nombre": "Transformación a normal estándar",
             "formula": "Z = Φ⁻¹(U)", "parametros": {},
             "formula_latex": r"Z = \Phi^{-1}(U)",
             "etapa": {"numero": 2, "nombre": "Transformación"}, "uso": "calculo", "relaciones": ["incumplimiento", "johnson_su"]},
            {"id": "incumplimiento", "nombre": "Incumplimiento de un factor gaussiano",
             "formula": "X_i = √ρ_i·Z + √(1−ρ_i)·ε_i;  D_i = 1{X_i < Φ⁻¹(PD_i)}",
             "parametros": {"PD_i": "por crédito", "ρ_i": "por crédito"},
             "formula_latex": r"X_i = \sqrt{\rho_i}\,Z + \sqrt{1-\rho_i}\,\varepsilon_i,\quad D_i = \mathbb{1}\{X_i < \Phi^{-1}(PD_i)\}",
             "etapa": {"numero": 3, "nombre": "Incumplimiento"}, "uso": "calculo", "relaciones": ["perdida"]},
            {"id": "probabilidad_condicional", "nombre": "Probabilidad condicional de incumplimiento",
             "formula": "p_i(z) = Φ((Φ⁻¹(PD_i) − √ρ_i·z)/√(1−ρ_i))", "parametros": {},
             "formula_latex": r"p_i(z) = \Phi\!\left(\frac{\Phi^{-1}(PD_i) - \sqrt{\rho_i}\,z}{\sqrt{1-\rho_i}}\right)",
             "etapa": {"numero": 3, "nombre": "Incumplimiento"}, "uso": "explicativa", "relaciones": ["incumplimiento"]},
            {"id": "johnson_su", "nombre": "Severidad Johnson SU con transformación logística",
             "formula": "Y = ξ + λ·sinh((Z−γ)/δ);  LGD = 1/(1 + exp(−Y))",
             "parametros": {"xi": "ξ", "lam": "λ > 0", "gamma": "γ", "delta": "δ > 0"},
             "formula_latex": r"Y = \xi + \lambda \sinh\!\left(\frac{Z_{LGD} - \gamma}{\delta}\right),\quad LGD = \frac{1}{1+e^{-Y}}",
             "etapa": {"numero": 4, "nombre": "Severidad"}, "uso": "calculo", "relaciones": ["perdida"]},
            {"id": "perdida", "nombre": "Pérdida individual y agregada",
             "formula": "L_i = EAD_i·LGD_i·D_i;  L = Σ_i L_i", "parametros": {"EAD_i": "por crédito"},
             "formula_latex": r"L_i = EAD_i \cdot LGD_i \cdot D_i,\quad L = \sum_{i=1}^{n} L_i",
             "etapa": {"numero": 5, "nombre": "Agregación"}, "uso": "calculo", "relaciones": ["var", "es"]},
            {"id": "var", "nombre": "Value at Risk",
             "formula": "VaR_α = F_L⁻¹(α)  (estadístico de orden ⌈αN⌉)", "parametros": {"alfa": "confianza"},
             "formula_latex": r"\mathrm{VaR}_\alpha = L_{(\lceil \alpha N \rceil)}",
             "etapa": {"numero": 6, "nombre": "Medición"}, "uso": "calculo", "relaciones": ["es"]},
            {"id": "es", "nombre": "Expected Shortfall",
             "formula": "ES_α = VaR_α + Σ(L_s − VaR_α)⁺ / ((1−α)N)", "parametros": {"alfa": "confianza"},
             "formula_latex": r"\mathrm{ES}_\alpha = \mathrm{VaR}_\alpha + \frac{1}{(1-\alpha)N}\sum_{s=1}^{N}(L_s - \mathrm{VaR}_\alpha)^+",
             "etapa": {"numero": 7, "nombre": "Medición"}, "uso": "calculo", "relaciones": []},
        ],
        "supuestos": [
            "LGD normal independiente por crédito y escenario, distinta de Z y de ε_i.",
            "EAD determinista.",
            "Severidad Johnson SU global para toda la cartera.",
        ],
    }


# Validación del generador ----------------------------------------------------------
@router.post("/validation")
def validar_generador(cuerpo: ValidacionIn, request: Request):
    return cu.ejecutar_validacion(_almacen(request), cuerpo.semilla, cuerpo.muestra)
