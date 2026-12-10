import type { ElementType, ReactNode } from "react";

// Superficie de vidrio base del sistema Liquid Glass (ronda 3, A2).
// Anatomía fija: barra de acento opcional (3 px), etiqueta de sección, título, descripción,
// acciones, separador, contenido y nota al pie. Los niveles están definidos en index.css.

export type NivelVidrio = "n0" | "n1" | "n2";
export type AcentoVidrio =
  | "acento" | "var" | "es" | "el" | "incumplimiento" | "exito" | "advertencia" | "error" | "neutro";

const RELLENO: Record<NivelVidrio, string> = { n0: "p-4", n1: "p-5 sm:p-6", n2: "p-6 sm:p-8" };

export const COLOR_ACENTO: Record<AcentoVidrio, string> = {
  acento: "bg-lg-acento",
  var: "bg-lg-serie-var",
  es: "bg-lg-serie-es",
  el: "bg-lg-serie-el",
  incumplimiento: "bg-lg-serie-incumplimiento",
  exito: "bg-lg-exito",
  advertencia: "bg-lg-advertencia",
  error: "bg-lg-error",
  neutro: "bg-lg-texto-3",
};

export interface GlassCardProps {
  nivel?: NivelVidrio;
  as?: "section" | "article" | "div";
  acento?: AcentoVidrio;
  etiqueta?: ReactNode;
  titulo?: ReactNode;
  /** Nivel del encabezado del título (por defecto h2). */
  nivelTitulo?: 2 | 3;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  pie?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function GlassCard({
  nivel = "n1", as = "section", acento, etiqueta, titulo, nivelTitulo = 2, descripcion, acciones, pie,
  className = "", children,
}: GlassCardProps) {
  const Contenedor = as as ElementType;
  const Titulo = (nivelTitulo === 3 ? "h3" : "h2") as ElementType;
  const conCabecera = etiqueta !== undefined || titulo !== undefined || descripcion !== undefined || acciones !== undefined;
  return (
    <Contenedor className={`glass-${nivel} relative overflow-hidden text-lg-texto-1 ${RELLENO[nivel]} ${className}`} data-nivel={nivel}>
      {acento && <span aria-hidden="true" data-acento={acento} className={`absolute inset-y-0 left-0 w-[3px] ${COLOR_ACENTO[acento]}`} />}
      {conCabecera && (
        <header className="mb-4 flex items-start justify-between gap-4 border-b border-[var(--lg-separador)] pb-4">
          <div className="min-w-0">
            {etiqueta !== undefined && <p className="text-xs font-semibold uppercase tracking-wide text-lg-texto-2">{etiqueta}</p>}
            {titulo !== undefined && <Titulo className="mt-0.5 text-base font-semibold text-lg-texto-1 sm:text-lg">{titulo}</Titulo>}
            {descripcion !== undefined && <p className="mt-1 text-sm text-lg-texto-2">{descripcion}</p>}
          </div>
          {acciones !== undefined && <div className="shrink-0">{acciones}</div>}
        </header>
      )}
      {children}
      {pie !== undefined && <p className="mt-4 text-xs text-lg-texto-3">{pie}</p>}
    </Contenedor>
  );
}
