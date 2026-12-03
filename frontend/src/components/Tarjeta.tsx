import type { ReactNode } from "react";

interface Props {
  titulo: string;
  valor?: ReactNode;
  detalle?: ReactNode;
  acento?: "indigo" | "rose" | "amber" | "teal" | "slate";
  className?: string;
  children?: ReactNode;
}

const ACENTOS: Record<NonNullable<Props["acento"]>, string> = {
  indigo: "border-l-indigo-500",
  rose: "border-l-rose-500",
  amber: "border-l-amber-500",
  teal: "border-l-teal-500",
  slate: "border-l-slate-400",
};

export function Tarjeta({ titulo, valor, detalle, acento = "slate", className = "", children }: Props) {
  return (
    <section className={`rounded-xl border border-slate-200 border-l-4 bg-white p-5 shadow-sm ${ACENTOS[acento]} ${className}`}>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</h3>
      {valor !== undefined && <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{valor}</p>}
      {detalle !== undefined && <div className="mt-1 text-sm text-slate-500">{detalle}</div>}
      {children}
    </section>
  );
}

export function Panel({ titulo, descripcion, children, className = "" }: {
  titulo: string; descripcion?: string; children: ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-6 shadow-sm ${className}`}>
      <header className="mb-4">
        <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
        {descripcion && <p className="mt-1 text-sm text-slate-500">{descripcion}</p>}
      </header>
      {children}
    </section>
  );
}
