import type { EstadoSimulacion } from "../types/api";
import { etiquetaEstado } from "../utils/formato";

export function OrigenBadge({ esSintetica }: { esSintetica: boolean }) {
  return esSintetica ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-800 ring-1 ring-amber-300">
      Datos sintéticos
    </span>
  ) : (
    <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
      Cartera cargada
    </span>
  );
}

const COLORES: Record<EstadoSimulacion, string> = {
  en_cola: "bg-slate-100 text-slate-700 ring-slate-300",
  ejecutando: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  completada: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  fallida: "bg-rose-50 text-rose-700 ring-rose-200",
};

export function EstadoBadge({ estado }: { estado: EstadoSimulacion }) {
  return (
    <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${COLORES[estado]}`}>
      {etiquetaEstado(estado)}
    </span>
  );
}

export function DecisionBadge({ rechaza }: { rechaza: boolean }) {
  return rechaza ? (
    <span className="inline-flex rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
      Rechazar H0
    </span>
  ) : (
    <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
      No rechazar H0
    </span>
  );
}
