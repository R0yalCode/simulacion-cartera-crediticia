import { startTransition, useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import type { EstadoSimulacion, EventoFin, InstantaneaPublicada } from "../types/api";

// Seguimiento en vivo de una simulación (ronda 3, B4).
// - Canal principal: Server-Sent Events (GET /simulations/{id}/stream): eventos «progreso»
//   (instantánea completa), «estado» ({estado}) y «fin» ({estado, indicadores | error}).
// - Las instantáneas se guardan en una ref y se vuelcan al estado como mucho una vez por fotograma
//   (requestAnimationFrame) y dentro de startTransition, para no bloquear la interfaz.
// - Si el flujo falla (cerrado por el servidor o sin soporte de EventSource), se pasa a consultar
//   GET /simulations/{id}/progress cada `intervaloPollingMs`.
// - Al recibir «fin» se cierra la conexión: EventSource se reconectaría solo si no se cerrara.
// - Sirve también para reanudar el seguimiento de una simulación ya en curso (basta su id).

export type ModoSeguimiento = "inactivo" | "sse" | "polling" | "terminado";

export interface EstadoEnVivo {
  instantanea: InstantaneaPublicada | null;
  estado: EstadoSimulacion | null;
  fin: EventoFin | null;
  modo: ModoSeguimiento;
  error: string | null;
}

export interface OpcionesEnVivo {
  intervaloPollingMs?: number;
  /** Errores consecutivos del flujo antes de pasar a polling (EventSource reintenta solo). */
  erroresAntesDePolling?: number;
}

const INICIAL: EstadoEnVivo = { instantanea: null, estado: null, fin: null, modo: "inactivo", error: null };

const programar = (f: () => void): number =>
  typeof requestAnimationFrame === "function" ? requestAnimationFrame(f) : (setTimeout(f, 16) as unknown as number);
const cancelarProgramado = (h: number) =>
  typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(h) : clearTimeout(h);

export function useSimulacionEnVivo(simulacionId: string | null, opciones: OpcionesEnVivo = {}): EstadoEnVivo {
  const { intervaloPollingMs = 1000, erroresAntesDePolling = 3 } = opciones;
  const [estado, setEstado] = useState<EstadoEnVivo>(INICIAL);
  const pendiente = useRef<InstantaneaPublicada | null>(null);
  const fotograma = useRef<number | null>(null);

  useEffect(() => {
    if (!simulacionId) {
      setEstado(INICIAL);
      return;
    }
    let activo = true;
    let fuente: EventSource | null = null;
    let temporizador: ReturnType<typeof setInterval> | null = null;
    let errores = 0;
    let ultimaVersion = -1;
    setEstado({ ...INICIAL, modo: "sse" });

    const volcar = () => {
      fotograma.current = null;
      const inst = pendiente.current;
      pendiente.current = null;
      if (!inst || !activo) return;
      startTransition(() => setEstado((s) => ({ ...s, instantanea: inst, estado: s.fin ? s.estado : inst.estado })));
    };

    const recibirInstantanea = (inst: InstantaneaPublicada) => {
      if (inst.version <= ultimaVersion) return; // eventos repetidos o fuera de orden
      ultimaVersion = inst.version;
      pendiente.current = inst;
      if (fotograma.current === null) fotograma.current = programar(volcar);
    };

    const terminar = (fin: EventoFin) => {
      if (fotograma.current !== null) {
        cancelarProgramado(fotograma.current);
        volcar(); // la última instantánea se vuelca antes del fin
      }
      fuente?.close();
      if (temporizador) clearInterval(temporizador);
      setEstado((s) => ({ ...s, fin, estado: fin.estado, modo: "terminado" }));
    };

    const consultar = async () => {
      try {
        const p = await api.progreso(simulacionId);
        if (!activo) return;
        if (p.instantanea) recibirInstantanea(p.instantanea);
        if (p.fin) terminar(p.fin);
        else setEstado((s) => ({ ...s, estado: p.estado, error: null }));
      } catch (e) {
        if (activo) setEstado((s) => ({ ...s, error: e instanceof Error ? e.message : "Error al consultar el progreso" }));
      }
    };

    const pasarAPolling = () => {
      fuente?.close();
      fuente = null;
      if (temporizador || !activo) return;
      setEstado((s) => ({ ...s, modo: "polling" }));
      void consultar();
      temporizador = setInterval(consultar, intervaloPollingMs);
    };

    if (typeof EventSource === "undefined") {
      pasarAPolling();
    } else {
      fuente = new EventSource(api.urlStream(simulacionId));
      fuente.addEventListener("progreso", (e) => {
        errores = 0;
        recibirInstantanea(JSON.parse((e as MessageEvent).data));
      });
      fuente.addEventListener("estado", (e) => {
        const { estado: est } = JSON.parse((e as MessageEvent).data) as { estado: EstadoSimulacion };
        setEstado((s) => ({ ...s, estado: est }));
      });
      fuente.addEventListener("fin", (e) => terminar(JSON.parse((e as MessageEvent).data)));
      fuente.onerror = () => {
        errores += 1;
        if (!fuente || fuente.readyState === EventSource.CLOSED || errores >= erroresAntesDePolling) pasarAPolling();
      };
    }

    return () => {
      activo = false;
      fuente?.close();
      if (temporizador) clearInterval(temporizador);
      if (fotograma.current !== null) cancelarProgramado(fotograma.current);
      fotograma.current = null;
      pendiente.current = null;
    };
  }, [simulacionId, intervaloPollingMs, erroresAntesDePolling]);

  return estado;
}
