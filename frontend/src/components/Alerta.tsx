import type { ReactNode } from "react";

type Tipo = "info" | "exito" | "advertencia" | "error";

const ESTILOS: Record<Tipo, string> = {
  info: "border-indigo-200 bg-indigo-50 text-indigo-900",
  exito: "border-emerald-200 bg-emerald-50 text-emerald-900",
  advertencia: "border-amber-300 bg-amber-50 text-amber-900",
  error: "border-rose-200 bg-rose-50 text-rose-900",
};

export function Alerta({ tipo = "info", titulo, children }: { tipo?: Tipo; titulo?: string; children?: ReactNode }) {
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${ESTILOS[tipo]}`}>
      {titulo && <p className="font-semibold">{titulo}</p>}
      {children && <div className={titulo ? "mt-1" : ""}>{children}</div>}
    </div>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return <p className="text-sm text-slate-500" aria-live="polite">{texto}</p>;
}

export function BannerSintetica() {
  return (
    <Alerta tipo="advertencia" titulo="Datos sintéticos, no reales">
      Los resultados proceden de una cartera generada con rangos arbitrarios para pruebas. No son una
      estimación del riesgo de una cartera real.
    </Alerta>
  );
}
