"""Casos de uso: orquestan carteras, validación del generador, simulación y resultados.

Regla: la validación del backend es la autoridad. Los errores de datos o configuración
bloquean; un rechazo estadístico del generador produce una advertencia que el usuario
debe aceptar explícitamente (aceptar_advertencia_calidad).
"""

import hashlib
import json
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from app.config import (
    ALFA_SIGNIFICANCIA,
    CONFIANZA_DEFECTO,
    INTERVALO_PROGRESO_SQLITE_S,
    PUNTOS_ECDF,
    PUNTOS_HISTOGRAMA,
    SEVERIDAD_DEFECTO,
)
from app.domain.cartera import Cartera, Credito
from app.domain.modelo import ParametrosSeveridad
from app.domain.sintetica import ETIQUETA_SINTETICA, generar_cartera_sintetica
from app.errores import ConflictoError, ErrorDominio, NoEncontrado, SimulacionCancelada
from app.repositories.almacen import Almacen
from app.risk import metricas
from app.services.cartera_csv import parsear_cartera_csv
from app.simulation.cadencia import LimitadorCadencia
from app.simulation.instantaneas import ConstructorInstantaneas
from app.simulation.montecarlo import ResultadoSimulacion, simular, validar_capacidad_generador
from app.simulation.registro import RegistroProgreso
from app.validation import montecarlo as val_mc
from app.validation.pruebas_generador import validar_generador

_EJECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix="simulacion")

ESTADOS_TERMINALES = ("completada", "fallida", "cancelada")

# Registro en memoria de las instantáneas de las simulaciones en curso (ronda 3, B1). Vive en este
# proceso: el seguimiento en vivo exige un único proceso de Uvicorn (ver simulation/registro.py).
_REGISTRO = RegistroProgreso()


def registro_progreso() -> RegistroProgreso:
    return _REGISTRO


# Carteras ----------------------------------------------------------------------
def _cartera_desde_registro(reg: dict) -> Cartera:
    creditos = tuple(Credito(**c) for c in reg["creditos"])
    return Cartera(id=reg["id"], nombre=reg["nombre"], origen=reg["origen"], creditos=creditos)


def obtener_cartera(almacen: Almacen, cartera_id: str) -> Cartera:
    reg = almacen.obtener_cartera(cartera_id)
    if reg is None:
        raise NoEncontrado(f"No existe la cartera {cartera_id}.")
    return _cartera_desde_registro(reg)


def crear_cartera_csv(almacen: Almacen, nombre: str, contenido_csv: str) -> dict:
    creditos = parsear_cartera_csv(contenido_csv)
    cartera_id = str(uuid.uuid4())
    almacen.guardar_cartera(
        cartera_id, nombre, "real", [{"identificador": c.identificador, "ead": c.ead, "pd": c.pd, "rho": c.rho} for c in creditos]
    )
    return resumen_cartera(obtener_cartera(almacen, cartera_id))


def crear_cartera_sintetica(almacen: Almacen, n: int, semilla: int) -> dict:
    cartera_id = str(uuid.uuid4())
    cartera = generar_cartera_sintetica(cartera_id, n, semilla)
    almacen.guardar_cartera(
        cartera_id, cartera.nombre, "sintetica",
        [{"identificador": c.identificador, "ead": c.ead, "pd": c.pd, "rho": c.rho} for c in cartera.creditos],
    )
    return resumen_cartera(cartera)


def resumen_cartera(cartera: Cartera) -> dict:
    v = cartera.vectores()
    return {
        "id": cartera.id,
        "nombre": cartera.nombre,
        "origen": cartera.origen,
        "es_sintetica": cartera.es_sintetica,
        "etiqueta": ETIQUETA_SINTETICA if cartera.es_sintetica else "Cartera cargada (origen declarado: real)",
        "numero_creditos": cartera.n,
        "ead_total": float(v["ead"].sum()),
        "pd_media_ponderada_ead": float(np.sum(v["ead"] * v["pd"]) / v["ead"].sum()),
        "pd_media": float(v["pd"].mean()),
        "rho_media": float(v["rho"].mean()),
    }


def listar_carteras(almacen: Almacen) -> list[dict]:
    return [resumen_cartera(_cartera_desde_registro(r)) for r in almacen.listar_carteras()]


def creditos_de_cartera(almacen: Almacen, cartera_id: str, desplazamiento: int, limite: int) -> dict:
    cartera = obtener_cartera(almacen, cartera_id)
    filas = [
        {"identificador": c.identificador, "ead": c.ead, "pd": c.pd, "rho": c.rho}
        for c in cartera.creditos[desplazamiento:desplazamiento + limite]
    ]
    return {"total": cartera.n, "desplazamiento": desplazamiento, "limite": limite, "creditos": filas}


# Simulaciones -------------------------------------------------------------------
def _clave_configuracion(cartera_id: str, configuracion: dict) -> str:
    canonica = json.dumps({"cartera": cartera_id, **configuracion}, sort_keys=True)
    return hashlib.sha256(canonica.encode("utf-8")).hexdigest()


def _severidad(entrada: dict) -> ParametrosSeveridad:
    return ParametrosSeveridad(xi=entrada["xi"], lam=entrada["lam"], gamma=entrada["gamma"], delta=entrada["delta"])


def iniciar_simulacion(almacen: Almacen, cartera_id: str, escenarios: int, confianza: float, semilla: int,
                       severidad: dict, aceptar_advertencia_calidad: bool) -> dict:
    cartera = obtener_cartera(almacen, cartera_id)
    _severidad(severidad)  # valida parámetros antes de registrar nada
    if not 0.0 < confianza < 1.0:
        raise ErrorDominio("El nivel de confianza debe estar en (0, 1).")
    validar_capacidad_generador(cartera.n, escenarios)  # antes de encolar: K = N·(1+2n) ≤ 2^32

    configuracion = {
        "escenarios": escenarios,
        "confianza": confianza,
        "semilla": semilla,
        "severidad": severidad,
    }
    clave = _clave_configuracion(cartera_id, configuracion)
    activa = almacen.simulacion_activa_con_clave(clave)
    if activa is not None:
        raise ConflictoError(
            "simulacion_duplicada",
            "Ya hay una simulación idéntica en curso o en cola.",
            {"simulacion_id": activa["id"]},
        )

    validacion = validar_generador(semilla)
    advertencia = None
    if not validacion["aprobado"]:
        advertencia = {
            "mensaje": "Una o más pruebas del generador rechazan H0 con α = 0,05 tras la corrección de Holm.",
            "pruebas_rechazadas": validacion["pruebas_rechazadas"],
            "validacion": validacion,
        }
        if not aceptar_advertencia_calidad:
            raise ConflictoError(
                "advertencia_calidad",
                "El generador presenta rechazos estadísticos. Confirme la ejecución para continuar.",
                advertencia,
            )

    sim_id = str(uuid.uuid4())
    existente = almacen.insertar_simulacion_si_no_activa({
        "id": sim_id,
        "clave": clave,
        "cartera_id": cartera_id,
        "configuracion": {**configuracion, "cartera_nombre": cartera.nombre, "origen": cartera.origen},
        "estado": "en_cola",
        "advertencia_calidad": advertencia,
    })
    if existente is not None:  # otra petición idéntica se insertó mientras se validaba el generador
        raise ConflictoError(
            "simulacion_duplicada",
            "Ya hay una simulación idéntica en curso o en cola.",
            {"simulacion_id": existente["id"]},
        )
    _REGISTRO.registrar(sim_id)  # visible en el registro desde que se encola
    _EJECUTOR.submit(_ejecutar_simulacion, almacen, sim_id, cartera, escenarios, confianza, semilla, _severidad(severidad))
    return obtener_simulacion(almacen, sim_id)


def _ejecutar_simulacion(almacen: Almacen, sim_id: str, cartera: Cartera, escenarios: int,
                         confianza: float, semilla: int, severidad: ParametrosSeveridad,
                         registro: RegistroProgreso | None = None) -> None:
    """Ejecuta la simulación y publica su progreso.

    El observador del motor (vistas de solo lectura, entre bloques) construye instantáneas con
    ConstructorInstantaneas y las publica en el registro según LimitadorCadencia; la instantánea con
    hechos == total se publica siempre. El progreso en SQLite se escribe como máximo una vez por
    segundo. Al terminar se publica el evento `fin` con los indicadores del resultado persistido.
    """
    registro = registro or _REGISTRO
    cancelar = registro.registrar(sim_id)
    inicio = time.perf_counter()
    if cancelar.is_set() or not almacen.transicion_estado(sim_id, ("en_cola",), "ejecutando", progreso=0.0):
        return  # cancelada mientras esperaba en la cola: no se ejecuta
    try:
        v = cartera.vectores()
        constructor = ConstructorInstantaneas(sim_id, escenarios, confianza, cartera.n, float(v["pd"].mean()))
        cadencia = LimitadorCadencia()
        cadencia_sqlite = LimitadorCadencia(intervalo_minimo_s=INTERVALO_PROGRESO_SQLITE_S, factor_coste=0.0)

        def observador(hechos: int, total: int, perdidas, n_incumplimientos) -> None:
            if cancelar.is_set() and hechos < total:
                raise SimulacionCancelada  # entre bloques: la aritmética del motor no se interrumpe
            if cadencia.debe_publicar(hechos, total):
                t0 = cadencia.ahora()
                instantanea = constructor.construir(hechos, perdidas, n_incumplimientos, "ejecutando", t0 - inicio)
                registro.publicar(sim_id, instantanea)
                cadencia.registrar_publicacion(t0, cadencia.ahora())
            if hechos < total and cadencia_sqlite.debe_publicar(hechos, total):
                t1 = cadencia_sqlite.ahora()
                almacen.actualizar_simulacion(sim_id, progreso=hechos / total)
                cadencia_sqlite.registrar_publicacion(t1, cadencia_sqlite.ahora())

        r: ResultadoSimulacion = simular(v["ead"], v["pd"], v["rho"], escenarios, semilla, severidad,
                                         observador=observador)
        resultado = _calcular_resultados(r, cartera, confianza)
        resultado["tiempo_calculo_s"] = round(time.perf_counter() - inicio, 3)
        almacen.guardar_perdidas(sim_id, r.perdidas)
        if almacen.transicion_estado(sim_id, ("ejecutando",), "completada", progreso=1.0, resultado=resultado):
            registro.finalizar(sim_id, {"estado": "completada", "indicadores": resultado["indicadores"]})
    except SimulacionCancelada:
        # Antes que `except Exception`: una cancelación no es un fallo. Sin .npy ni resultado.
        almacen.transicion_estado(sim_id, ("en_cola", "ejecutando"), "cancelada")
        registro.finalizar(sim_id, {"estado": "cancelada"})
    except Exception as exc:  # noqa: BLE001 - el fallo se registra y se comunica al usuario
        almacen.transicion_estado(sim_id, ("en_cola", "ejecutando"), "fallida", error=str(exc))
        registro.finalizar(sim_id, {"estado": "fallida", "error": str(exc)})


def cancelar_simulacion(almacen: Almacen, sim_id: str) -> dict:
    """Solicita la cancelación (ronda 3, B3).

    - En cola: pasa a «cancelada» inmediatamente y no llega a ejecutarse.
    - Ejecutándose: se activa la bandera; el motor se detiene al terminar el bloque en curso
      (como mucho un bloque) y queda «cancelada», sin pérdidas ni resultado guardados.
    - Ya terminada (completada, fallida o cancelada): 409 «simulacion_finalizada».
    Si la cancelación llega cuando ya no quedan bloques, la simulación termina como «completada».
    """
    sim = almacen.obtener_simulacion(sim_id)
    if sim is None:
        raise NoEncontrado(f"No existe la simulación {sim_id}.")
    if sim["estado"] in ESTADOS_TERMINALES:
        raise ConflictoError("simulacion_finalizada", f"La simulación ya terminó en estado '{sim['estado']}'.",
                             {"estado": sim["estado"]})
    _REGISTRO.registrar(sim_id)
    _REGISTRO.solicitar_cancelacion(sim_id)
    if almacen.transicion_estado(sim_id, ("en_cola",), "cancelada"):
        _REGISTRO.finalizar(sim_id, {"estado": "cancelada"})
    return obtener_simulacion(almacen, sim_id)


def _calcular_resultados(r: ResultadoSimulacion, cartera: Cartera, confianza: float) -> dict:
    perdidas = r.perdidas
    est = metricas.estadisticas(perdidas, confianza)
    n = cartera.n
    pd = np.array([c.pd for c in cartera.creditos])
    por_credito = [
        {
            "identificador": c.identificador,
            "pd": c.pd,
            "incumplimientos": int(r.incumplimientos_por_credito[i]),
            "frecuencia": float(r.incumplimientos_por_credito[i] / r.escenarios),
        }
        for i, c in enumerate(cartera.creditos)
    ]
    return {
        "indicadores": {
            **est,
            "ead_total": float(sum(c.ead for c in cartera.creditos)),
            "frecuencia_incumplimiento_media": float(r.n_incumplimientos.mean() / n),
            "pd_media": float(pd.mean()),
            "incumplimientos_medios": float(r.n_incumplimientos.mean()),
        },
        "escenarios": r.escenarios,
        "histograma": metricas.histograma(perdidas, PUNTOS_HISTOGRAMA),
        "ecdf": metricas.ecdf(perdidas, PUNTOS_ECDF),
        "convergencia": metricas.convergencia(perdidas, confianza),
        "incumplimientos": metricas.distribucion_incumplimientos(r.n_incumplimientos, n),
        "frecuencia_por_credito": por_credito,
        "cartera": {
            "id": cartera.id,
            "nombre": cartera.nombre,
            "origen": cartera.origen,
            "es_sintetica": cartera.es_sintetica,
            "etiqueta": ETIQUETA_SINTETICA if cartera.es_sintetica else "Cartera cargada (origen declarado: real)",
            "numero_creditos": n,
        },
        "alfa_significancia": ALFA_SIGNIFICANCIA,
    }


def obtener_simulacion(almacen: Almacen, sim_id: str) -> dict:
    sim = almacen.obtener_simulacion(sim_id)
    if sim is None:
        raise NoEncontrado(f"No existe la simulación {sim_id}.")
    return _resumen_simulacion(sim)


def _resumen_simulacion(sim: dict) -> dict:
    cfg = sim["configuracion"]
    return {
        "id": sim["id"],
        "cartera_id": sim["cartera_id"],
        "estado": sim["estado"],
        "progreso": sim["progreso"],
        "error": sim["error"],
        "advertencia_calidad": sim["advertencia_calidad"],
        "configuracion": cfg,
        "creado": sim["creado"],
        "actualizado": sim["actualizado"],
        "indicadores": (sim["resultado"] or {}).get("indicadores"),
    }


def evento_fin_desde_almacen(sim: dict) -> dict:
    """Evento fin reconstruido desde SQLite (simulación terminada que ya no está en el registro)."""
    fin = {"estado": sim["estado"], "version": 0}
    if sim["estado"] == "completada" and sim["resultado"]:
        fin["indicadores"] = sim["resultado"]["indicadores"]
    if sim["error"]:
        fin["error"] = sim["error"]
    return fin


def progreso_simulacion(almacen: Almacen, sim_id: str) -> dict:
    """Última instantánea y estado de una simulación (alternativa por polling al flujo SSE, B2).

    Si la simulación está en el registro en memoria se devuelve su última instantánea y, si ya
    terminó, su evento fin. Si no lo está (terminada hace tiempo o el servidor se reinició), se
    reconstruye el estado desde SQLite.
    """
    sim = almacen.obtener_simulacion(sim_id)
    if sim is None:
        raise NoEncontrado(f"No existe la simulación {sim_id}.")
    lectura = _REGISTRO.leer(sim_id)
    if lectura is None:
        fin = evento_fin_desde_almacen(sim) if sim["estado"] in ESTADOS_TERMINALES else None
        return {"estado": sim["estado"], "version": 0, "instantanea": None, "fin": fin}
    instantanea = json.loads(lectura.datos) if lectura.datos else None
    fin = json.loads(lectura.fin) if lectura.fin else None
    estado = fin["estado"] if fin else (instantanea["estado"] if instantanea else sim["estado"])
    return {"estado": estado, "version": lectura.version, "instantanea": instantanea, "fin": fin}


def listar_simulaciones(almacen: Almacen) -> list[dict]:
    return [_resumen_simulacion(s) for s in almacen.listar_simulaciones()]


def resultados_simulacion(almacen: Almacen, sim_id: str) -> dict:
    sim = almacen.obtener_simulacion(sim_id)
    if sim is None:
        raise NoEncontrado(f"No existe la simulación {sim_id}.")
    if sim["estado"] != "completada":
        raise ConflictoError("resultados_no_disponibles", f"La simulación está en estado '{sim['estado']}'.",
                             {"estado": sim["estado"], "progreso": sim["progreso"]})
    return {**_resumen_simulacion(sim), "resultado": sim["resultado"]}


# Validación del generador -------------------------------------------------------
def ejecutar_validacion(almacen: Almacen, semilla: int, muestra: int) -> dict:
    resultado = validar_generador(semilla, n=muestra)
    val_id = str(uuid.uuid4())
    almacen.guardar_validacion(val_id, semilla, muestra, resultado)
    return {"id": val_id, **resultado}


def validacion_perdida_esperada(almacen: Almacen, sim_id: str) -> dict:
    sim = almacen.obtener_simulacion(sim_id)
    if sim is None:
        raise NoEncontrado(f"No existe la simulación {sim_id}.")
    if sim["estado"] != "completada":
        raise ConflictoError("resultados_no_disponibles", "La simulación aún no ha terminado.")
    cartera = obtener_cartera(almacen, sim["cartera_id"])
    perdidas = almacen.cargar_perdidas(sim_id)
    if perdidas is None:
        raise NoEncontrado("No se encontraron las pérdidas simuladas.")
    v = cartera.vectores()
    cfg = sim["configuracion"]
    return val_mc.validar_perdida_esperada(v["ead"], v["pd"], _severidad(cfg["severidad"]), perdidas, cfg["semilla"])
