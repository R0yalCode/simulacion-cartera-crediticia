import type { EstadoSimulacion } from "../types/api";
import { etiquetaEstado } from "../utils/formato";

// Insignias sobre vidrio (ronda 3, A2; tintes semánticos Graphite & Petroleum Blue en A1-R2). Se conservan los textos.
const BASE = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1";
const TONO = {
  info: "bg-[rgb(143_174_204/0.1)] text-lg-info ring-[rgb(143_174_204/0.3)]",
  acento: "bg-[rgb(143_174_204/0.1)] text-lg-acento-texto ring-[rgb(143_174_204/0.35)]",
  exito: "bg-[rgb(131_165_139/0.1)] text-lg-exito ring-[rgb(131_165_139/0.35)]",
  error: "bg-[rgb(184_121_128/0.1)] text-lg-error-texto ring-[rgb(184_121_128/0.35)]",
  advertencia: "bg-[rgb(198_163_106/0.1)] text-lg-advertencia ring-[rgb(198_163_106/0.35)]",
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
