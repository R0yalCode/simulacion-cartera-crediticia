import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../services/api";
import type { Simulacion } from "../types/api";
import { Alerta, Cargando } from "../components/Alerta";
import { Panel } from "../components/Tarjeta";
import { EstadoBadge, OrigenBadge } from "../components/Badges";
import { fmtFecha, fmtNumero, fmtPorcentaje } from "../utils/formato";

const MAX_COMPARACION = 4;

export function HistorialPage() {
  const navegar = useNavigate();
  const [sims, setSims] = useState<Simulacion[] | null>(null);
  const [carteras, setCarteras] = useState<Record<string, { nombre: string; es_sintetica: boolean }>>({});
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listarSimulaciones(), api.listarCarteras()])
      .then(([s, c]) => {
        setSims(s);
        setCarteras(Object.fromEntries(c.map((x) => [x.id, { nombre: x.nombre, es_sintetica: x.es_sintetica }])));
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Alerta tipo="error" titulo="No se pudo cargar el historial">{error}</Alerta>;
  if (!sims) return <Cargando texto="Cargando historial…" />;

  const alternar = (id: string) =>
    setSeleccion((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= MAX_COMPARACION ? prev : [...prev, id]);

  const seleccionables = sims.filter((s) => s.estado === "completada");

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Historial y comparación</h1>
          <p className="mt-1 text-sm text-slate-500">Seleccione de 2 a {MAX_COMPARACION} ejecuciones completadas para compararlas.</p>
        </div>
        <button type="button" disabled={seleccion.length < 2}
          onClick={() => navegar(`/comparacion?ids=${seleccion.join(",")}`)}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300">
          Comparar seleccionadas ({seleccion.length})
        </button>
      </header>

      <Panel titulo="Ejecuciones">
        {sims.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay simulaciones. Ejecute una desde «Simulación».</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2"><span className="sr-only">Seleccionar</span></th>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Cartera</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Escenarios</th>
                  <th className="px-3 py-2 text-right">Semilla</th>
                  <th className="px-3 py-2 text-right">VaR</th>
                  <th className="px-3 py-2 text-right">ES</th>
                  <th className="px-3 py-2"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {sims.map((s) => {
                  const c = carteras[s.cartera_id];
                  const completada = s.estado === "completada";
                  return (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <input type="checkbox" aria-label={`Seleccionar ejecución ${s.id.slice(0, 8)}`}
                          disabled={!completada} checked={seleccion.includes(s.id)} onChange={() => alternar(s.id)} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">{fmtFecha(s.creado)}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col gap-1">
                          <span>{c?.nombre ?? "Cartera desconocida"}</span>
                          {c && <OrigenBadge esSintetica={c.es_sintetica} />}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <EstadoBadge estado={s.estado} />
                        {s.estado !== "completada" && s.estado !== "fallida" && (
                          <span className="ml-2 text-xs text-slate-500">{fmtPorcentaje(s.progreso, 0)}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmtNumero(s.configuracion.escenarios)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.configuracion.semilla}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.indicadores ? fmtNumero(s.indicadores.var) : "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.indicadores ? fmtNumero(s.indicadores.expected_shortfall) : "—"}</td>
                      <td className="px-3 py-2 text-right">
                        <Link className="font-medium text-indigo-600 hover:text-indigo-800" to={completada ? `/resultados/${s.id}` : "/simulacion"}>
                          {completada ? "Ver" : "Estado"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">{seleccionables.length} ejecución(es) completada(s) disponibles para comparar.</p>
      </Panel>
    </>
  );
}
