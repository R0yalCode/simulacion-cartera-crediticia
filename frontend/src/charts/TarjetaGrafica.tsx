import type { ReactNode } from "react";
import { GlassCard, type AcentoVidrio } from "../components/ui/GlassCard";

// Contenedor común de las gráficas (ronda 3, A9): título, explicación, ejes con unidades, leyenda,
// insignia «En vivo · N %» o «Final», estado vacío y resumen textual para lectores de pantalla.

export interface ElementoLeyenda {
  nombre: string;
  color: string;
  /** Trazo discontinuo (p. ej. ES o referencias teóricas): la leyenda no distingue solo por color. */
  discontinuo?: boolean;
}

export interface TarjetaGraficaProps {
  titulo: string;
  explicacion: string;
  /** Rótulos de los ejes con sus unidades, p. ej. «Pérdida agregada L (u.m.)». */
  ejeX?: string;
  ejeY?: string;
  leyenda?: ElementoLeyenda[];
  /** «vivo» muestra el porcentaje de avance; «final», los resultados definitivos del backend. */
  modo?: "vivo" | "final";
  progreso?: number;
  vacio?: boolean;
  mensajeVacio?: string;
  /** Resumen textual de lo que muestra la gráfica (figcaption solo para lectores de pantalla). */
  resumen: string;
  nota?: ReactNode;
  acento?: AcentoVidrio;
  className?: string;
  children?: ReactNode;
}

export const MENSAJE_VACIO = "Las gráficas se dibujarán a medida que avance la simulación.";

export function insigniaModo(modo: "vivo" | "final" | undefined, progreso?: number): string | null {
  if (modo === "vivo") {
    const p = Math.min(100, Math.max(0, Math.round((progreso ?? 0) * 100)));
    return `En vivo · ${p} %`;
  }
  return modo === "final" ? "Final" : null;
}

export function TarjetaGrafica({
  titulo, explicacion, ejeX, ejeY, leyenda = [], modo, progreso, vacio = false, mensajeVacio = MENSAJE_VACIO,
  resumen, nota, acento, className = "", children,
}: TarjetaGraficaProps) {
  const insignia = insigniaModo(modo, progreso);
  const ejes = [ejeX && `Eje X: ${ejeX}`, ejeY && `Eje Y: ${ejeY}`].filter(Boolean).join(" · ");
  return (
    <GlassCard
      nivel="n1" titulo={titulo} descripcion={explicacion} acento={acento} className={className}
      acciones={insignia ? (
        <span data-modo={modo} className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          modo === "vivo" ? "border-[rgb(143_174_204/0.35)] bg-[rgb(143_174_204/0.1)] text-lg-acento-texto" : "border-[var(--lg-contorno-fuerte)] text-lg-texto-2"}`}>
          {insignia}
        </span>
      ) : undefined}
      pie={nota}
    >
      <figure className="m-0" aria-label={titulo}>
        {leyenda.length > 0 && (
          <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-lg-texto-2" aria-label="Leyenda">
            {leyenda.map((l) => (
              <li key={l.nombre} className="flex items-center gap-1.5">
                <svg width="18" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="18" y2="3" stroke={l.color} strokeWidth="2.5" strokeDasharray={l.discontinuo ? "5 3" : undefined} />
                </svg>
                {l.nombre}{l.discontinuo ? " (discontinua)" : ""}
              </li>
            ))}
          </ul>
        )}
        <div className="glass-n0 p-2">
          {vacio ? (
            <p role="status" className="flex min-h-[200px] items-center justify-center px-4 text-center text-sm text-lg-texto-2">{mensajeVacio}</p>
          ) : children}
        </div>
        {ejes && <p className="mt-2 text-xs text-lg-texto-3">{ejes}</p>}
        <figcaption className="sr-only">{vacio ? `${titulo}: sin datos todavía.` : resumen}</figcaption>
      </figure>
    </GlassCard>
  );
}
