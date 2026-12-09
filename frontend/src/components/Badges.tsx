import type { EstadoSimulacion } from "../types/api";
import { etiquetaEstado } from "../utils/formato";

// Insignias sobre vidrio (ronda 3, A2). Se conservan los textos.
const BASE = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1";
const TONO = {
  info: "bg-[rgb(147_197_253/0.1)] text-lg-info ring-[rgb(147_197_253/0.3)]",
  acento: "bg-[rgb(56_189_248/0.12)] text-lg-acento ring-[rgb(56_189_248/0.4)]",
  exito: "bg-[rgb(52_211_153/0.12)] text-lg-exito ring-[rgb(52_211_153/0.35)]",
  error: "bg-[rgb(248_113_113/0.12)] text-lg-error-texto ring-[rgb(248_113_113/0.35)]",
  advertencia: "bg-[rgb(251_191_36/0.12)] text-lg-advertencia ring-[rgb(251_191_36/0.35)]",
} as const;

export function OrigenBadge({ esSintetica }: { esSintetica: boolean }) {
  return esSintetica ? (
    <span className={`${BASE} uppercase tracking-wide ${TONO.advertencia}`}>Datos sintéticos</span>
  ) : (
    <span className={`${BASE} uppercase tracking-wide ${TONO.exito}`}>Cartera cargada</span>
  );
}

// Tono por estado. Se indexa por cadena para admitir estados futuros (p. ej. «cancelada», ciclo B)
// sin romper la compilación: un estado sin tono propio usa el tono informativo.
const TONO_ESTADO: Record<string, string> = {
  en_cola: TONO.info,
  ejecutando: TONO.acento,
  completada: TONO.exito,
  fallida: TONO.error,
  cancelada: TONO.info,
};

export function EstadoBadge({ estado }: { estado: EstadoSimulacion }) {
  return <span className={`${BASE} ${TONO_ESTADO[estado] ?? TONO.info}`} data-estado={estado}>{etiquetaEstado(estado)}</span>;
}

export function DecisionBadge({ rechaza }: { rechaza: boolean }) {
  return rechaza ? (
    <span className={`${BASE} ${TONO.error}`}>Rechazar H0</span>
  ) : (
    <span className={`${BASE} ${TONO.exito}`}>No rechazar H0</span>
  );
}
