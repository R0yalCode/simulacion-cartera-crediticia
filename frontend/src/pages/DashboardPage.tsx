import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import type { Cartera, Simulacion } from "../types/api";
import { Alerta, Cargando } from "../components/Alerta";
import { Panel, Tarjeta } from "../components/Tarjeta";
import { EstadoBadge, OrigenBadge } from "../components/Badges";
import { fmtFecha, fmtNumero, fmtPorcentaje } from "../utils/formato";

export function DashboardPage() {
  const [carteras, setCarteras] = useState<Cartera[] | null>(null);
  const [simulaciones, setSimulaciones] = useState<Simulacion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listarCarteras(), api.listarSimulaciones()])
      .then(([c, s]) => { setCarteras(c); setSimulaciones(s); })
      .catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <Alerta tipo="error" titulo="No se pudo conectar con el backend">{error}</Alerta>;
  if (!carteras || !simulaciones) return <Cargando texto="Cargando panel…" />;

  const ultima = simulaciones.find((s) => s.estado === "completada") ?? null;
  const cartera = ultima ? carteras.find((c) => c.id === ultima.cartera_id) : undefined;

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Panel de riesgo</h1>
        <p className="mt-1 text-sm text-slate-500">Resumen de carteras y de la última simulación completada.</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tarjeta titulo="Carteras" valor={carteras.length} detalle={`${carteras.filter((c) => !c.es_sintetica).length} cargadas · ${carteras.filter((c) => c.es_sintetica).length} sintéticas`} acento="indigo" />
        <Tarjeta titulo="Simulaciones" valor={simulaciones.length} detalle={`${simulaciones.filter((s) => s.estado === "completada").length} completadas`} acento="slate" />
        <Tarjeta
          titulo="VaR 99 % (última)"
          valor={ultima?.indicadores ? fmtNumero(ultima.indicadores.var) : "—"}
          detalle={ultima ? `Confianza ${fmtPorcentaje(ultima.configuracion.confianza, 1)}` : "Sin simulaciones completadas"}
          acento="rose"
        />
        <Tarjeta
          titulo="Expected Shortfall (última)"
          valor={ultima?.indicadores ? fmtNumero(ultima.indicadores.expected_shortfall) : "—"}
          detalle={ultima ? `${fmtNumero(ultima.configuracion.escenarios)} escenarios` : "Sin simulaciones completadas"}
          acento="amber"
        />
      </div>

      {ultima && cartera && (
        <Panel titulo="Última simulación completada" descripcion="Valores calculados por el backend.">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <OrigenBadge esSintetica={cartera.es_sintetica} />
            <span className="text-slate-700">{cartera.nombre}</span>
            <EstadoBadge estado={ultima.estado} />
            <span className="text-slate-500">{fmtFecha(ultima.creado)}</span>
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            <div><dt className="text-xs uppercase text-slate-500">Pérdida esperada</dt><dd className="text-lg font-semibold tabular-nums">{fmtNumero(ultima.indicadores!.perdida_esperada)}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Frecuencia de incumplimiento</dt><dd className="text-lg font-semibold tabular-nums">{fmtPorcentaje(ultima.indicadores!.frecuencia_incumplimiento_media)}</dd></div>
            <div><dt className="text-xs uppercase text-slate-500">Semilla</dt><dd className="text-lg font-semibold tabular-nums">{ultima.configuracion.semilla}</dd></div>
          </dl>
          <Link to={`/resultados/${ultima.id}`} className="mt-5 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-800">
            Ver resultados completos →
          </Link>
        </Panel>
      )}

      <Panel titulo="Accesos rápidos">
        <div className="flex flex-wrap gap-3 text-sm">
          <Link className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700" to="/simulacion">Nueva simulación</Link>
          <Link className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50" to="/carteras">Gestionar cartera</Link>
          <Link className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50" to="/validacion">Validar generador</Link>
          <Link className="rounded-lg border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50" to="/historial">Comparar ejecuciones</Link>
        </div>
      </Panel>
    </>
  );
}
