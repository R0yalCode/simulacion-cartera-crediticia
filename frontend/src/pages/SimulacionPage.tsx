import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../services/api";
import type { AdvertenciaCalidad, Cartera, Simulacion } from "../types/api";
import { Alerta, BannerSintetica } from "../components/Alerta";
import { Panel } from "../components/Tarjeta";
import { EstadoBadge, OrigenBadge } from "../components/Badges";
import { CONFIANZA_OPCIONES, fmtNumero, fmtPorcentaje } from "../utils/formato";
import { SEVERIDAD_ARRANQUE } from "../utils/defaults";

interface Severidad { xi: string; lam: string; gamma: string; delta: string }

export function SimulacionPage() {
  const [params] = useSearchParams();
  const navegar = useNavigate();
  const [carteras, setCarteras] = useState<Cartera[]>([]);
  const [carteraId, setCarteraId] = useState(params.get("cartera") ?? "");
  const [escenarios, setEscenarios] = useState(100_000);
  const [confianza, setConfianza] = useState(0.99);
  const [semilla, setSemilla] = useState(123456789);
  const [sev, setSev] = useState<Severidad>({ ...SEVERIDAD_ARRANQUE });
  const [enviando, setEnviando] = useState(false);
  const [sim, setSim] = useState<Simulacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [duplicadaId, setDuplicadaId] = useState<string | null>(null);
  const [advertencia, setAdvertencia] = useState<AdvertenciaCalidad | null>(null);
  const [aceptarAdvertencia, setAceptarAdvertencia] = useState(false);

  useEffect(() => {
    api.listarCarteras().then((c) => {
      setCarteras(c);
      if (!carteraId && c.length > 0) setCarteraId(c[0].id);
    }).catch((e: Error) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cartera = useMemo(() => carteras.find((c) => c.id === carteraId), [carteras, carteraId]);

  // Seguimiento del trabajo: consulta de estado hasta que termina.
  useEffect(() => {
    if (!sim || sim.estado === "completada" || sim.estado === "fallida") return;
    const temporizador = window.setInterval(() => {
      api.obtenerSimulacion(sim.id).then((s) => {
        setSim(s);
        if (s.estado === "completada") navegar(`/resultados/${s.id}`);
        if (s.estado === "fallida") setError(s.error ?? "La simulación falló.");
      }).catch((e: Error) => setError(e.message));
    }, 500);
    return () => window.clearInterval(temporizador);
  }, [sim, navegar]);

  const severidadNumerica = () => ({
    xi: Number(sev.xi), lam: Number(sev.lam), gamma: Number(sev.gamma), delta: Number(sev.delta),
  });

  const lanzar = async (aceptar: boolean) => {
    setEnviando(true); setError(null); setDuplicadaId(null);
    try {
      const nueva = await api.iniciarSimulacion({
        cartera_id: carteraId, escenarios, confianza, semilla,
        severidad: severidadNumerica(),
        aceptar_advertencia_calidad: aceptar,
      });
      setAdvertencia(null); setAceptarAdvertencia(false);
      setSim(nueva);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.payload.codigo === "advertencia_calidad") {
        setAdvertencia(e.payload.detalles as AdvertenciaCalidad);
      } else if (e instanceof ApiError && e.status === 409 && e.payload.codigo === "simulacion_duplicada") {
        setDuplicadaId((e.payload.detalles as { simulacion_id: string }).simulacion_id);
      } else if (e instanceof ApiError && e.payload.errores) {
        setError(e.payload.mensaje);
      } else {
        setError(e instanceof Error ? e.message : "Error desconocido");
      }
    } finally { setEnviando(false); }
  };

  const enCurso = sim !== null && (sim.estado === "en_cola" || sim.estado === "ejecutando");
  const bloqueado = enviando || enCurso || !carteraId || advertencia !== null;

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Simulación Monte Carlo</h1>
        <p className="mt-1 text-sm text-slate-500">Configure la simulación, revise el resumen y ejecútela en el backend.</p>
      </header>

      {error && <Alerta tipo="error" titulo="No se pudo completar la operación">{error}</Alerta>}
      {duplicadaId && (
        <Alerta tipo="advertencia" titulo="Simulación idéntica ya en curso">
          Ya existe una simulación con la misma configuración. <a className="font-medium underline" href={`/resultados/${duplicadaId}`}>Ver su estado o resultados</a>.
        </Alerta>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel titulo="Configuración" className="xl:col-span-2" descripcion="Parámetros del modelo y del motor. Los valores de severidad son de arranque y no están calibrados.">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">Cartera
              <select value={carteraId} onChange={(e) => setCarteraId(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
                {carteras.length === 0 && <option value="">Sin carteras: cree una en «Cartera»</option>}
                {carteras.map((c) => <option key={c.id} value={c.id}>{c.nombre} ({fmtNumero(c.numero_creditos)} créditos)</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">Número de escenarios
              <input type="number" min={1000} max={1_000_000} step={1000} value={escenarios} onChange={(e) => setEscenarios(Number(e.target.value))}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              <span className="mt-1 block text-xs font-normal text-slate-500">Entre 1 000 y 1 000 000. Inicial: 100 000.</span>
            </label>
            <label className="text-sm font-medium text-slate-700">Nivel de confianza
              <select value={confianza} onChange={(e) => setConfianza(Number(e.target.value))}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm">
                {CONFIANZA_OPCIONES.map((c) => <option key={c} value={c}>{fmtPorcentaje(c, 1)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">Semilla
              <input type="number" min={0} value={semilla} onChange={(e) => setSemilla(Number(e.target.value))}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              <span className="mt-1 block text-xs font-normal text-slate-500">La misma semilla y configuración reproducen los mismos resultados.</span>
            </label>
          </div>

          <fieldset className="mt-6 rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-700">Severidad Johnson SU (no calibrada)</legend>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {(["xi", "lam", "gamma", "delta"] as const).map((k) => (
                <label key={k} className="text-sm font-medium text-slate-700">{({ xi: "ξ (localización)", lam: "λ > 0 (escala)", gamma: "γ (forma)", delta: "δ > 0 (forma)" })[k]}
                  <input type="number" step="any" value={sev[k]} onChange={(e) => setSev({ ...sev, [k]: e.target.value })}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </label>
              ))}
            </div>
          </fieldset>

          {advertencia && (
            <div className="mt-6">
              <Alerta tipo="advertencia" titulo="Advertencia de calidad del generador">
                <p>{advertencia.mensaje}</p>
                <ul className="mt-2 list-disc pl-5">
                  {advertencia.pruebas_rechazadas.map((p) => <li key={p}>{p}</li>)}
                </ul>
                <label className="mt-3 flex items-start gap-2">
                  <input type="checkbox" checked={aceptarAdvertencia} onChange={(e) => setAceptarAdvertencia(e.target.checked)} className="mt-1" />
                  <span>Entiendo la advertencia y decido continuar con esta simulación.</span>
                </label>
                <button type="button" disabled={!aceptarAdvertencia || enviando} onClick={() => lanzar(true)}
                  className="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:bg-slate-300">
                  Continuar bajo mi decisión
                </button>
              </Alerta>
            </div>
          )}

          <div className="mt-6 flex items-center gap-4">
            <button type="button" onClick={() => lanzar(false)} disabled={bloqueado}
              className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300">
              {enviando ? "Enviando…" : "Ejecutar simulación"}
            </button>
            {enCurso && <span className="text-sm text-slate-500">Hay una simulación en curso; espere a que termine.</span>}
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel titulo="Resumen antes de ejecutar">
            {cartera ? (
              <>
                <div className="mb-3"><OrigenBadge esSintetica={cartera.es_sintetica} /></div>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-slate-500">Créditos</dt><dd className="font-medium tabular-nums">{fmtNumero(cartera.numero_creditos)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">EAD total</dt><dd className="font-medium tabular-nums">{fmtNumero(cartera.ead_total)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Escenarios</dt><dd className="font-medium tabular-nums">{fmtNumero(escenarios)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Confianza</dt><dd className="font-medium">{fmtPorcentaje(confianza, 1)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Semilla</dt><dd className="font-medium tabular-nums">{semilla}</dd></div>
                </dl>
                {cartera.es_sintetica && <div className="mt-4"><BannerSintetica /></div>}
              </>
            ) : (
              <p className="text-sm text-slate-500">Seleccione una cartera para ver el resumen.</p>
            )}
          </Panel>

          {sim && (
            <Panel titulo="Ejecución">
              <div className="flex items-center gap-3">
                <EstadoBadge estado={sim.estado} />
                <span className="font-mono text-xs text-slate-500">{sim.id.slice(0, 8)}</span>
              </div>
              <div className="mt-4" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(sim.progreso * 100)} aria-label="Progreso de la simulación">
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${Math.round(sim.progreso * 100)}%` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">Progreso medido por bloques de escenarios calculados: {Math.round(sim.progreso * 100)} %.</p>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
