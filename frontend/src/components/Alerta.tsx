import type { ReactNode } from "react";

type Tipo = "info" | "exito" | "advertencia" | "error";

// Alertas sobre vidrio con fondo tintado (ronda 3, A2; tintes semánticos Graphite & Petroleum Blue en A1-R2). Se conservan textos y roles.
const ESTILOS: Record<Tipo, string> = {
  info: "border-[rgb(143_174_204/0.3)] bg-[rgb(143_174_204/0.1)] text-lg-texto-1 [&_.alerta-titulo]:text-lg-info",
  exito: "border-[rgb(131_165_139/0.35)] bg-[rgb(131_165_139/0.1)] text-lg-texto-1 [&_.alerta-titulo]:text-lg-exito",
  advertencia: "border-[rgb(198_163_106/0.35)] bg-[rgb(198_163_106/0.1)] text-lg-texto-1 [&_.alerta-titulo]:text-lg-advertencia",
  error: "border-[rgb(184_121_128/0.35)] bg-[rgb(184_121_128/0.1)] text-lg-texto-1 [&_.alerta-titulo]:text-lg-error-texto",
};

export function Alerta({ tipo = "info", titulo, children }: { tipo?: Tipo; titulo?: string; children?: ReactNode }) {
  return (
    <div role={tipo === "error" ? "alert" : "status"} data-tipo={tipo} className={`rounded-xl border px-4 py-3 text-sm ${ESTILOS[tipo]}`}>
      {titulo && <p className="alerta-titulo font-semibold">{titulo}</p>}
      {children && <div className={titulo ? "mt-1" : ""}>{children}</div>}
    </div>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return <p className="text-sm text-lg-texto-2" aria-live="polite">{texto}</p>;
}

export function BannerSintetica() {
  return (
    <Alerta tipo="advertencia" titulo="Datos sintéticos, no reales">
      Los resultados proceden de una cartera generada con rangos arbitrarios para pruebas. No son una
      estimación del riesgo de una cartera real.
    </Alerta>
  );
}
