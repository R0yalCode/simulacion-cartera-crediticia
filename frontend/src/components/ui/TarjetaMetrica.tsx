import type { ReactNode } from "react";
import { GlassCard, type AcentoVidrio } from "./GlassCard";

// Tarjeta de indicador (KPI) sobre vidrio N1: etiqueta, cifra grande, detalle e insignia opcional
// (por ejemplo «Parcial» mientras la simulación está en curso).

export interface TarjetaMetricaProps {
  titulo: string;
  valor?: ReactNode;
  detalle?: ReactNode;
  acento?: AcentoVidrio;
  insignia?: string;
  className?: string;
  children?: ReactNode;
}

export function TarjetaMetrica({ titulo, valor, detalle, acento = "neutro", insignia, className = "", children }: TarjetaMetricaProps) {
  return (
    <GlassCard nivel="n1" acento={acento} className={className}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-lg-texto-2">{titulo}</h3>
        {insignia && (
          <span className="rounded-full border border-[var(--lg-contorno-fuerte)] px-2 py-0.5 text-[11px] font-medium text-lg-texto-2">{insignia}</span>
        )}
      </div>
      {valor !== undefined && <p className="mt-2 text-2xl font-semibold tabular-nums text-lg-texto-1 sm:text-3xl">{valor}</p>}
      {detalle !== undefined && <div className="mt-1 text-sm text-lg-texto-2">{detalle}</div>}
      {children}
    </GlassCard>
  );
}
