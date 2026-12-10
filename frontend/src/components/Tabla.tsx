import type { ReactNode } from "react";

// Tabla sobre un inserto de vidrio N0 (ronda 3, A2; tema claro en A1-R1). Misma API que en main 9ff375b.
export function Tabla({ encabezados, filas, alineacion = [] }: {
  encabezados: string[];
  filas: ReactNode[][];
  alineacion?: ("izq" | "der")[];
}) {
  return (
    <div className="glass-n0 overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--lg-contorno-fuerte)]">
            {encabezados.map((h, i) => (
              <th key={i} scope="col" className={`px-3 py-2 text-xs font-semibold uppercase tracking-wide text-lg-texto-2 ${alineacion[i] === "der" ? "text-right" : "text-left"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, r) => (
            <tr key={r} className="border-b border-[var(--lg-separador)] last:border-b-0 hover:bg-[var(--lg-fila-hover)]">
              {fila.map((celda, c) => (
                <td key={c} className={`whitespace-nowrap px-3 py-2 tabular-nums text-lg-texto-1 ${alineacion[c] === "der" ? "text-right" : "text-left"}`}>
                  {celda}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
