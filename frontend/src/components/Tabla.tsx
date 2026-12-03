import type { ReactNode } from "react";

export function Tabla({ encabezados, filas, alineacion = [] }: {
  encabezados: string[];
  filas: ReactNode[][];
  alineacion?: ("izq" | "der")[];
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {encabezados.map((h, i) => (
              <th key={i} scope="col" className={`px-3 py-2 font-semibold text-slate-600 ${alineacion[i] === "der" ? "text-right" : "text-left"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {filas.map((fila, r) => (
            <tr key={r} className="hover:bg-slate-50">
              {fila.map((celda, c) => (
                <td key={c} className={`whitespace-nowrap px-3 py-2 tabular-nums text-slate-800 ${alineacion[c] === "der" ? "text-right" : "text-left"}`}>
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
