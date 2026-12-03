import { useEffect, useState } from "react";
import { api } from "../services/api";
import type { Modelos } from "../types/api";
import { Alerta, Cargando } from "../components/Alerta";
import { Panel } from "../components/Tarjeta";

export function ModelosPage() {
  const [datos, setDatos] = useState<Modelos | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.modelos().then(setDatos).catch((e: Error) => setError(e.message)); }, []);

  if (error) return <Alerta tipo="error" titulo="No se pudieron cargar los modelos">{error}</Alerta>;
  if (!datos) return <Cargando texto="Cargando modelos…" />;

  const sev = datos.parametros_por_defecto.severidad_johnson_su;
  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Modelos matemáticos</h1>
        <p className="mt-1 text-sm text-slate-500">Fórmulas y parámetros tal como los usa el backend. Las fórmulas son informativas: el cálculo se realiza en el servidor.</p>
      </header>

      <Alerta tipo="advertencia" titulo="Parámetros de severidad no calibrados">
        Johnson SU (ξ = {sev.xi}, λ = {sev.lam}, γ = {sev.gamma}, δ = {sev.delta}) son valores de arranque. {sev.nota}
      </Alerta>

      <div className="grid gap-4 lg:grid-cols-2">
        {datos.modelos.map((m) => (
          <Panel key={m.id} titulo={m.nombre}>
            <p className="mono rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-800 ring-1 ring-slate-200 overflow-x-auto">{m.formula}</p>
            {Object.keys(m.parametros).length > 0 && (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {Object.entries(m.parametros).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="font-medium text-slate-600">{k}</dt>
                    <dd className="mono text-slate-800">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>
        ))}
      </div>

      <Panel titulo="Supuestos del modelo" descripcion="Hipótesis necesarias para interpretar los resultados.">
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
          {datos.supuestos.map((s) => <li key={s}>{s}</li>)}
        </ul>
      </Panel>
    </>
  );
}
