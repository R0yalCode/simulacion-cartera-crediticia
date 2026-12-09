import type { EstadoSimulacion } from "../types/api";
import { etiquetaEstado } from "../utils/formato";

// Insignias sobre vidrio (ronda 3, A2; tintes del tema claro en A1-R1). Se conservan los textos.
const BASE = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1";
const TONO = {
  info: "bg-[rgb(29_78_216/0.08)] text-lg-info ring-[rgb(29_78_216/0.25)]",
  acento: "bg-[rgb(3_105_161/0.1)] text-lg-acento ring-[rgb(3_105_161/0.3)]",
  exito: "bg-[rgb(16_185_129/0.12)] text-lg-exito ring-[rgb(4_120_87/0.3)]",
  error: "bg-[rgb(239_68_68/0.1)] text-lg-error-texto ring-[rgb(185_28_28/0.3)]",
  advertencia: "bg-[rgb(245_158_11/0.14)] text-lg-advertencia ring-[rgb(180_83_9/0.35)]",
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
