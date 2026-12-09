import type { ReactNode } from "react";
import { GlassCard, type AcentoVidrio } from "./ui/GlassCard";
import { TarjetaMetrica } from "./ui/TarjetaMetrica";

// Tarjeta y Panel conservan su API de main 9ff375b y pasan a ser envoltorios del sistema
// Liquid Glass (ronda 3, A2): las páginas existentes adoptan el estilo sin cambiar sus llamadas.

type AcentoAnterior = "indigo" | "rose" | "amber" | "teal" | "slate";

interface Props {
  titulo: string;
  valor?: ReactNode;
  detalle?: ReactNode;
  acento?: AcentoAnterior;
  className?: string;
  children?: ReactNode;
}

/** Traducción de los acentos anteriores a los acentos semánticos del tema. */
export const ACENTO_EQUIVALENTE: Record<AcentoAnterior, AcentoVidrio> = {
  indigo: "acento",
  rose: "var",
  amber: "es",
  teal: "el",
  slate: "neutro",
};

export function Tarjeta({ titulo, valor, detalle, acento = "slate", className = "", children }: Props) {
  return (
    <TarjetaMetrica titulo={titulo} valor={valor} detalle={detalle} acento={ACENTO_EQUIVALENTE[acento]} className={className}>
      {children}
    </TarjetaMetrica>
  );
}

export function Panel({ titulo, descripcion, children, className = "" }: {
  titulo: string; descripcion?: string; children: ReactNode; className?: string;
}) {
  return (
    <GlassCard nivel="n1" titulo={titulo} descripcion={descripcion} className={className}>
      {children}
    </GlassCard>
  );
}
