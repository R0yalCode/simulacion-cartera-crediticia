import { useState } from "react";
import { api } from "../services/api";
import type { PruebaValidacion, ValidacionGenerador } from "../types/api";
import { Alerta } from "../components/Alerta";
import { Panel, Tarjeta } from "../components/Tarjeta";
import { DecisionBadge } from "../components/Badges";
import { GraficoBarras, GraficoLineasNumericas, COLORES } from "../charts/graficos";
import { fmtDecimal, fmtNumero, fmtP } from "../utils/formato";

const MUESTRAS = [50_000, 100_000, 500_000];

function GraficoPrueba({ p }: { p: PruebaValidacion }) {
  const d = p.datos;
  if (d.observadas && d.esperadas && d.intervalos) {
    const datos = d.intervalos.map((x, i) => ({ x, observadas: d.observadas![i], esperadas: d.esperadas![i] }));
    return (
      <GraficoBarras datos={datos} ejeX="Intervalo de U(0,1)" alto={240}
        formatoY={(v) => fmtNumero(v)}
        claves={[
          { clave: "observadas", nombre: "Observadas", color: COLORES.observado },
          { clave: "esperadas", nombre: "Esperadas", color: COLORES.esperado },
        ]} />
    );
  }
  if (d.x && d.ecdf && d.cdf_teorica) {
    return (
      <GraficoLineasNumericas alto={240} ejeX="Valor" ejeY="Probabilidad acumulada"
        formatoX={(v) => fmtDecimal(v, 2)} formatoY={(v) => fmtDecimal(v, 2)}
        series={[
          { nombre: "F empírica", color: COLORES.primario, puntos: d.x.map((x, i) => ({ x, y: d.ecdf![i] })) },
          { nombre: "F teórica", color: COLORES.es, trazo: "6 4", puntos: d.x.map((x, i) => ({ x, y: d.cdf_teorica![i] })) },
        ]} />
    );
  }
  if (d.autocorrelacion && d.rezagos && d.banda !== undefined) {
    const banda = d.banda;
    const datos = d.rezagos.map((r, i) => ({ x: String(r), acf: d.autocorrelacion![i] }));
    return (
      <GraficoBarras datos={datos} ejeX="Rezago k" alto={240}
        formatoY={(v) => fmtDecimal(v, 3)}
        lineasHorizontales={[
          { valor: banda, etiqueta: "+1,96/√N", color: COLORES.var },
          { valor: -banda, etiqueta: "−1,96/√N", color: COLORES.var },
        ]}
        claves={[{ clave: "acf", nombre: "Autocorrelación ρ_k", color: COLORES.primario }]} />
    );
  }
  return null;
}

export function ValidacionPage() {
  const [semilla, setSemilla] = useState(123456789);
  const [muestra, setMuestra] = useState(100_000);
  const [resultado, setResultado] = useState<ValidacionGenerador | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ejecutar = async () => {
    setCargando(true); setError(null);
    try {
      setResultado(await api.validar(semilla, muestra));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally { setCargando(false); }
  };

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Validación del generador LCG</h1>
        <p className="mt-1 text-sm text-slate-500">
          Las pruebas se ejecutan en el backend sobre la secuencia real del LCG. Son verificaciones de calidad del
          generador, no una demostración de independencia estadística.
        </p>
      </header>

      <Panel titulo="Parámetros de la prueba" descripcion="α = 0,05 · corrección de Holm para pruebas múltiples">
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm font-medium text-slate-700">Semilla
            <input type="number" min={0} value={semilla} onChange={(e) => setSemilla(Number(e.target.value))}
              className="mt-1 block w-44 rounded-md border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="text-sm font-medium text-slate-700">Tamaño de muestra
            <select value={muestra} onChange={(e) => setMuestra(Number(e.target.value))}
              className="mt-1 block w-44 rounded-md border border-slate-300 px-3 py-2 text-sm">
              {MUESTRAS.map((m) => <option key={m} value={m}>{fmtNumero(m)}</option>)}
            </select>
          </label>
          <button type="button" onClick={ejecutar} disabled={cargando}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300">
            {cargando ? "Ejecutando pruebas…" : "Ejecutar pruebas"}
          </button>
        </div>
        {error && <div className="mt-4"><Alerta tipo="error" titulo="No se pudieron ejecutar las pruebas">{error}</Alerta></div>}
      </Panel>

      {resultado && (
        <>
          <Alerta
            tipo={resultado.aprobado ? "exito" : "advertencia"}
            titulo={resultado.aprobado
              ? "Ninguna prueba rechaza H0 con α = 0,05 tras la corrección de Holm."
              : `Rechazo de H0 en: ${resultado.pruebas_rechazadas.join(", ")}.`}>
            {resultado.aprobado
              ? "No rechazar H0 no demuestra que el generador sea perfecto; solo indica que no hay evidencia contra la hipótesis en estas pruebas."
              : "Una simulación con esta semilla exige confirmación explícita del usuario antes de ejecutarse."}
          </Alerta>

          <div className="grid gap-4 sm:grid-cols-3">
            <Tarjeta titulo="Semilla" valor={resultado.semilla} />
            <Tarjeta titulo="Muestra" valor={fmtNumero(resultado.muestra)} />
            <Tarjeta titulo="Nivel de significancia" valor={fmtDecimal(resultado.alfa, 2)} detalle={`Corrección: ${resultado.correccion_multiple}`} acento="indigo" />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            {resultado.pruebas.map((p) => (
              <Panel key={p.nombre} titulo={p.nombre} descripcion={p.propiedad}>
                <div className="flex flex-wrap items-center gap-2">
                  <DecisionBadge rechaza={p.rechaza} />
                  <span className="text-xs text-slate-500">Decisión con p ajustado por Holm</span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                  <div><dt className="text-slate-500">{p.estadistico_nombre}</dt><dd className="font-semibold tabular-nums">{fmtDecimal(p.estadistico, 4)}</dd></div>
                  {p.grados_libertad !== null && <div><dt className="text-slate-500">Grados de libertad</dt><dd className="font-semibold tabular-nums">{p.grados_libertad}</dd></div>}
                  <div><dt className="text-slate-500">p-valor original</dt><dd className="font-semibold tabular-nums">{fmtP(p.p_valor)}</dd></div>
                  <div><dt className="text-slate-500">p-valor ajustado</dt><dd className="font-semibold tabular-nums">{p.p_ajustado !== null ? fmtP(p.p_ajustado) : "—"}</dd></div>
                  <div><dt className="text-slate-500">Nivel α</dt><dd className="font-semibold tabular-nums">{fmtDecimal(p.alfa, 2)}</dd></div>
                </dl>
                <div className="mt-4 space-y-1 text-xs text-slate-600">
                  <p><span className="font-semibold">Hipótesis nula:</span> {p.hipotesis_nula}</p>
                  <p><span className="font-semibold">Alternativa:</span> {p.hipotesis_alternativa}</p>
                </div>
                <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-200">{p.interpretacion}</p>
                <div className="mt-4"><GraficoPrueba p={p} /></div>
              </Panel>
            ))}
          </div>
        </>
      )}
    </>
  );
}
