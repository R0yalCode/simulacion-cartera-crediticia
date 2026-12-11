import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../services/api";
import type { AdvertenciaCalidad, Cartera, EscenarioBase, EscenarioPersonalizado, Limites, Simulacion } from "../types/api";
import { Alerta, BannerSintetica } from "../components/Alerta";
import { Panel } from "../components/Tarjeta";
import { EstadoBadge, OrigenBadge } from "../components/Badges";
import { CampoNumerico, CLASE_CONTROL } from "../components/simulacion/CampoNumerico";
import { NivelRiesgoBadge, SelectorEscenarios } from "../components/simulacion/SelectorEscenarios";
import { PanelPersonalizado } from "../components/simulacion/PanelPersonalizado";
import { CONFIANZA_OPCIONES, fmtNumero, fmtPorcentaje } from "../utils/formato";
import { SEVERIDAD_ARRANQUE } from "../utils/defaults";
import {
  LIMITES_POR_DEFECTO, aConfiguracion, aNumero, campoDesdeBackend, desdeConfiguracion, mismosValores,
  validarFormulario, type ErroresFormulario, type ValoresFormulario,
} from "../utils/validacion";

const VALORES_INICIALES: Omit<ValoresFormulario, "carteraId"> = {
  escenarios: "100000", confianza: "0.99", semilla: "123456789", ...SEVERIDAD_ARRANQUE,
};

/** Escenario cuyo valores están cargados en el formulario (copia: editar el formulario no lo altera). */
type Activo =
  | { tipo: "base"; escenario: EscenarioBase; valores: ValoresFormulario }
  | { tipo: "personalizado"; nombre: string; descripcion: string; id: string | null; valores: ValoresFormulario };

const ETIQUETAS_SEVERIDAD = { xi: "ξ (localización)", lam: "λ > 0 (escala)", gamma: "γ (forma)", delta: "δ > 0 (forma)" } as const;

function mensajeError(e: unknown): string {
  return e instanceof Error ? e.message : "Error desconocido";
}

export function SimulacionPage() {
  const [params] = useSearchParams();
  const navegar = useNavigate();
  const [carteras, setCarteras] = useState<Cartera[]>([]);
  const [valores, setValores] = useState<ValoresFormulario>({ carteraId: params.get("cartera") ?? "", ...VALORES_INICIALES });
  const [limites, setLimites] = useState<Limites>(LIMITES_POR_DEFECTO);
  const [enviando, setEnviando] = useState(false);
  const [sim, setSim] = useState<Simulacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [erroresServidor, setErroresServidor] = useState<ErroresFormulario>({});
  const [duplicadaId, setDuplicadaId] = useState<string | null>(null);
  const [advertencia, setAdvertencia] = useState<AdvertenciaCalidad | null>(null);
  const [aceptarAdvertencia, setAceptarAdvertencia] = useState(false);

  // Escenarios
  const [escenarios, setEscenarios] = useState<EscenarioBase[]>([]);
  const [personalizados, setPersonalizados] = useState<EscenarioPersonalizado[]>([]);
  const [activo, setActivo] = useState<Activo | null>(null);
  const [preparando, setPreparando] = useState<string | null>(null);
  const [errorEscenario, setErrorEscenario] = useState<string | null>(null);
  const [avisoEscenario, setAvisoEscenario] = useState<string | null>(null);
  const [panelPersonalizado, setPanelPersonalizado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const peticionEscenario = useRef(0);

  const recargarCarteras = useCallback(() => api.listarCarteras().then((c) => { setCarteras(c); return c; }), []);

  useEffect(() => {
    recargarCarteras().then((c) => {
      setValores((v) => (v.carteraId || c.length === 0 ? v : { ...v, carteraId: c[0].id }));
    }).catch((e: Error) => setError(e.message));
    // Escenarios y límites: si fallan, el formulario sigue funcionando con la validación local.
    Promise.resolve().then(() => api.listarEscenarios()).then(setEscenarios)
      .catch((e: Error) => setErrorEscenario(`No se pudieron cargar los escenarios: ${e.message}`));
    Promise.resolve().then(() => api.listarPersonalizados()).then(setPersonalizados).catch(() => undefined);
    Promise.resolve().then(() => api.limites()).then((l) => { if (l?.variables) setLimites(l); }).catch(() => undefined);
  }, [recargarCarteras]);

  const cartera = useMemo(() => carteras.find((c) => c.id === valores.carteraId), [carteras, valores.carteraId]);
  const errores = useMemo(() => ({ ...validarFormulario(valores, limites), ...erroresServidor }), [valores, limites, erroresServidor]);
  const hayErrores = Object.keys(errores).length > 0;
  const modificado = activo !== null && !mismosValores(activo.valores, valores);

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

  const cambiar = (campo: keyof ValoresFormulario, texto: string) => {
    setValores((v) => ({ ...v, [campo]: texto }));
    setErroresServidor((e) => { const { [campo]: _, ...resto } = e; return resto; });
  };

  const cargarValores = (nuevos: ValoresFormulario) => {
    setValores(nuevos);
    setErroresServidor({});
    setError(null); setDuplicadaId(null); setAdvertencia(null); setAceptarAdvertencia(false);
  };

  // Escenario base: el backend crea (o reutiliza) la cartera y devuelve la configuración completa.
  const seleccionarEscenario = async (e: EscenarioBase) => {
    const id = ++peticionEscenario.current;
    setPreparando(e.id); setErrorEscenario(null); setAvisoEscenario(null);
    try {
      const p = await api.prepararEscenario(e.id);
      if (id !== peticionEscenario.current) return;
      await recargarCarteras();
      if (id !== peticionEscenario.current) return;
      const nuevos = desdeConfiguracion(p.configuracion);
      cargarValores(nuevos);
      setActivo({ tipo: "base", escenario: p.escenario, valores: nuevos });
      setAvisoEscenario(`Escenario «${p.escenario.nombre}» cargado. Revise los valores y pulse «Ejecutar simulación».`);
    } catch (err) {
      if (id !== peticionEscenario.current) return;
      // Configuración incompleta: sin cartera no se puede ejecutar.
      setValores((v) => ({ ...v, carteraId: "" }));
      setActivo(null);
      setErrorEscenario(`No se pudo cargar el escenario «${e.nombre}»: ${mensajeError(err)}`);
    } finally {
      if (id === peticionEscenario.current) setPreparando(null);
    }
  };

  const restablecerActivo = () => { if (activo) cargarValores({ ...activo.valores }); };

  // Escenarios personalizados
  const aplicarPersonalizado = (nombre: string, descripcion: string) => {
    setActivo({ tipo: "personalizado", nombre, descripcion, id: null, valores: { ...valores } });
    setAvisoEscenario(`Configuración personalizada «${nombre}» aplicada.`);
  };

  const guardarPersonalizado = async (nombre: string, descripcion: string) => {
    setGuardando(true); setErrorEscenario(null);
    try {
      const guardado = await api.guardarPersonalizado(nombre, descripcion, aConfiguracion(valores));
      setPersonalizados((l) => [guardado, ...l]);
      setActivo({ tipo: "personalizado", nombre, descripcion, id: guardado.id, valores: { ...valores } });
      setAvisoEscenario(`Escenario «${nombre}» guardado.`);
      return true;
    } catch (err) {
      aplicarErroresServidor(err);
      setErrorEscenario(`No se pudo guardar el escenario: ${mensajeError(err)}`);
      return false;
    } finally { setGuardando(false); }
  };

  const restablecerPersonalizado = () => {
    cargarValores({ carteraId: valores.carteraId, ...VALORES_INICIALES });
    setActivo(null);
    setAvisoEscenario("Valores restablecidos a la configuración inicial.");
  };

  const crearSintetica = async (n: number, semilla: number) => {
    setErrorEscenario(null);
    try {
      const nueva = await api.crearSintetica(n, semilla);
      await recargarCarteras();
      cambiar("carteraId", nueva.id);
      setAvisoEscenario(`Cartera «${nueva.nombre}» creada y seleccionada.`);
    } catch (err) {
      setErrorEscenario(`No se pudo crear la cartera sintética: ${mensajeError(err)}`);
    }
  };

  const cargarPersonalizado = (p: EscenarioPersonalizado) => {
    setErrorEscenario(null);
    if (!carteras.some((c) => c.id === p.configuracion.cartera_id)) {
      setErrorEscenario(`La cartera del escenario «${p.nombre}» ya no existe.`);
      return;
    }
    const nuevos = desdeConfiguracion(p.configuracion);
    cargarValores(nuevos);
    setActivo({ tipo: "personalizado", nombre: p.nombre, descripcion: p.descripcion, id: p.id, valores: nuevos });
    setAvisoEscenario(`Escenario «${p.nombre}» cargado.`);
  };

  const eliminarPersonalizado = async (p: EscenarioPersonalizado) => {
    setErrorEscenario(null);
    try {
      await api.eliminarPersonalizado(p.id);
      setPersonalizados((l) => l.filter((x) => x.id !== p.id));
      if (activo?.tipo === "personalizado" && activo.id === p.id) setActivo({ ...activo, id: null });
    } catch (err) {
      setErrorEscenario(`No se pudo eliminar el escenario: ${mensajeError(err)}`);
    }
  };

  // Errores por campo devueltos por el backend (422): se muestran bajo el campo correspondiente.
  function aplicarErroresServidor(e: unknown) {
    if (!(e instanceof ApiError) || !e.payload.errores) return;
    const porCampo: ErroresFormulario = {};
    for (const x of e.payload.errores) {
      const campo = campoDesdeBackend(x.campo);
      // Mayúscula inicial solo en letras latinas («δ = …» no debe pasar a «Δ = …»).
      if (campo) porCampo[campo] = /^[a-z]/.test(x.mensaje) ? x.mensaje.charAt(0).toUpperCase() + x.mensaje.slice(1) : x.mensaje;
    }
    setErroresServidor(porCampo);
  }

  const lanzar = async (aceptar: boolean) => {
    if (hayErrores) return;
    setEnviando(true); setError(null); setDuplicadaId(null);
    try {
      const nueva = await api.iniciarSimulacion({ ...aConfiguracion(valores), aceptar_advertencia_calidad: aceptar });
      setAdvertencia(null); setAceptarAdvertencia(false);
      setSim(nueva);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.payload.codigo === "advertencia_calidad") {
        setAdvertencia(e.payload.detalles as AdvertenciaCalidad);
      } else if (e instanceof ApiError && e.status === 409 && e.payload.codigo === "simulacion_duplicada") {
        setDuplicadaId((e.payload.detalles as { simulacion_id: string }).simulacion_id);
      } else if (e instanceof ApiError && e.payload.errores) {
        aplicarErroresServidor(e);
        setError(e.payload.mensaje);
      } else {
        setError(mensajeError(e));
      }
    } finally { setEnviando(false); }
  };

  const enCurso = sim !== null && (sim.estado === "en_cola" || sim.estado === "ejecutando");
  const bloqueado = enviando || enCurso || !valores.carteraId || advertencia !== null || preparando !== null || hayErrores;
  const escenarios_ = aNumero(valores.escenarios);

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Simulación Monte Carlo</h1>
        <p className="mt-1 text-sm text-slate-500">Elija un escenario o configure la simulación, revise el resumen y ejecútela en el backend.</p>
      </header>

      {error && <Alerta tipo="error" titulo="No se pudo completar la operación">{error}</Alerta>}
      {duplicadaId && (
        <Alerta tipo="advertencia" titulo="Simulación idéntica ya en curso">
          Ya existe una simulación con la misma configuración. <a className="font-medium underline" href={`/resultados/${duplicadaId}`}>Ver su estado o resultados</a>.
        </Alerta>
      )}

      <Panel titulo="Escenarios de simulación"
        descripcion="Al seleccionar un escenario se carga su cartera real en el backend y todos sus parámetros. La simulación no se ejecuta hasta que pulse «Ejecutar simulación».">
        {errorEscenario && <div className="mb-4"><Alerta tipo="error" titulo="Escenario no disponible">{errorEscenario}</Alerta></div>}
        {avisoEscenario && !errorEscenario && <p className="mb-4 text-sm text-lg-exito" role="status">{avisoEscenario}</p>}
        <SelectorEscenarios
          escenarios={escenarios} personalizados={personalizados}
          seleccionadoId={activo?.tipo === "base" ? activo.escenario.id : null}
          personalizadoId={activo?.tipo === "personalizado" ? activo.id : null}
          preparando={preparando} deshabilitado={enCurso || enviando}
          onSeleccionar={seleccionarEscenario} onCargarPersonalizado={cargarPersonalizado} onEliminarPersonalizado={eliminarPersonalizado}
        />
        {!panelPersonalizado ? (
          <button type="button" onClick={() => setPanelPersonalizado(true)}
            className="mt-5 rounded-lg border border-dashed border-lg-borde-control px-4 py-2 text-sm font-medium text-lg-acento-texto hover:bg-slate-50">
            + Crear escenario personalizado
          </button>
        ) : (
          <PanelPersonalizado limites={limites} formularioValido={!hayErrores} ocupado={guardando || enCurso || preparando !== null}
            onAplicar={aplicarPersonalizado} onGuardar={guardarPersonalizado} onRestablecer={restablecerPersonalizado}
            onCrearSintetica={crearSintetica} onCerrar={() => setPanelPersonalizado(false)} />
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel titulo="Configuración" className="xl:col-span-2" descripcion="Parámetros del modelo y del motor. Los valores de severidad son de arranque y no están calibrados.">
          <IndicadorEscenario activo={activo} modificado={modificado} onRestablecer={restablecerActivo} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="sim-cartera" className="text-sm font-medium text-slate-700">Cartera</label>
              <select id="sim-cartera" value={valores.carteraId} onChange={(e) => cambiar("carteraId", e.target.value)}
                aria-invalid={errores.carteraId ? true : undefined}
                className={`${CLASE_CONTROL} ${errores.carteraId ? "border-lg-error" : "border-slate-300"}`}>
                {carteras.length === 0 && <option value="">Sin carteras: cree una en «Cartera»</option>}
                {carteras.length > 0 && !valores.carteraId && <option value="">Seleccione una cartera</option>}
                {carteras.map((c) => <option key={c.id} value={c.id}>{c.nombre} ({fmtNumero(c.numero_creditos)} créditos)</option>)}
              </select>
              {errores.carteraId && carteras.length > 0 && <p className="mt-1 text-xs font-medium text-lg-error-texto">{errores.carteraId}</p>}
            </div>
            <CampoNumerico etiqueta="Número de escenarios" entero valor={valores.escenarios} onChange={(t) => cambiar("escenarios", t)}
              error={errores.escenarios} ayuda="Entero entre 1 000 y 1 000 000, sin separadores. Inicial: 100000." />
            <div>
              <label htmlFor="sim-confianza" className="text-sm font-medium text-slate-700">Nivel de confianza</label>
              <select id="sim-confianza" value={valores.confianza} onChange={(e) => cambiar("confianza", e.target.value)}
                aria-invalid={errores.confianza ? true : undefined}
                className={`${CLASE_CONTROL} ${errores.confianza ? "border-lg-error" : "border-slate-300"}`}>
                {!CONFIANZA_OPCIONES.includes(aNumero(valores.confianza)) && <option value={valores.confianza}>{valores.confianza} (no admitido)</option>}
                {CONFIANZA_OPCIONES.map((c) => <option key={c} value={String(c)}>{fmtPorcentaje(c, 1)}</option>)}
              </select>
              {errores.confianza && <p className="mt-1 text-xs font-medium text-lg-error-texto">{errores.confianza}</p>}
            </div>
            <CampoNumerico etiqueta="Semilla" entero valor={valores.semilla} onChange={(t) => cambiar("semilla", t)}
              error={errores.semilla} ayuda="Entero entre 0 y 4 294 967 295. La misma semilla y configuración reproducen los mismos resultados." />
          </div>

          <fieldset className="mt-6 rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-700">Severidad Johnson SU (no calibrada)</legend>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {(["xi", "lam", "gamma", "delta"] as const).map((k) => (
                <CampoNumerico key={k} etiqueta={ETIQUETAS_SEVERIDAD[k]} valor={valores[k]} onChange={(t) => cambiar(k, t)} error={errores[k]} />
              ))}
            </div>
            <p className="mt-3 text-xs text-lg-texto-2">
              Rangos: ξ {limites.variables.xi?.rango}, λ {limites.variables.lam?.rango}, γ {limites.variables.gamma?.rango}, δ {limites.variables.delta?.rango}; máximo {limites.variables.xi?.decimales} decimales.
            </p>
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

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => lanzar(false)} disabled={bloqueado}
              className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300">
              {enviando ? "Enviando…" : "Ejecutar simulación"}
            </button>
            {enCurso && <span className="text-sm text-slate-500">Hay una simulación en curso; espere a que termine.</span>}
            {!enCurso && preparando && <span className="text-sm text-slate-500">Cargando la cartera del escenario…</span>}
            {!enCurso && !preparando && hayErrores && valores.carteraId && (
              <span className="text-sm text-lg-error-texto">Corrija los campos marcados para poder ejecutar.</span>
            )}
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel titulo="Resumen antes de ejecutar">
            {cartera ? (
              <>
                <div className="mb-3"><OrigenBadge esSintetica={cartera.es_sintetica} /></div>
                <dl className="space-y-2 text-sm">
                  {activo && <div className="flex justify-between gap-2"><dt className="text-slate-500">Escenario</dt><dd className="text-right font-medium">{activo.tipo === "base" ? activo.escenario.nombre : activo.nombre}{modificado ? " (modificado)" : ""}</dd></div>}
                  <div className="flex justify-between"><dt className="text-slate-500">Créditos</dt><dd className="font-medium tabular-nums">{fmtNumero(cartera.numero_creditos)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">EAD total</dt><dd className="font-medium tabular-nums">{fmtNumero(cartera.ead_total)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">PD ponderada</dt><dd className="font-medium tabular-nums">{fmtPorcentaje(cartera.pd_media_ponderada_ead)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">ρ medio</dt><dd className="font-medium tabular-nums">{cartera.rho_media.toFixed(3).replace(".", ",")}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Escenarios</dt><dd className="font-medium tabular-nums">{errores.escenarios ? "—" : fmtNumero(escenarios_)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Confianza</dt><dd className="font-medium">{errores.confianza ? "—" : fmtPorcentaje(aNumero(valores.confianza), 1)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Semilla</dt><dd className="font-medium tabular-nums">{errores.semilla ? "—" : valores.semilla}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">ξ, λ, γ, δ</dt><dd className="font-medium tabular-nums">{(["xi", "lam", "gamma", "delta"] as const).map((k) => (errores[k] ? "—" : valores[k])).join(" · ")}</dd></div>
                </dl>
                {cartera.es_sintetica && <div className="mt-4"><BannerSintetica /></div>}
              </>
            ) : (
              <p className="text-sm text-slate-500">Seleccione una cartera o un escenario para ver el resumen.</p>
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

function IndicadorEscenario({ activo, modificado, onRestablecer }: { activo: Activo | null; modificado: boolean; onRestablecer: () => void }) {
  if (!activo) {
    return <p className="mb-4 text-xs text-lg-texto-2" data-indicador-escenario="ninguno">Configuración manual: no hay ningún escenario seleccionado.</p>;
  }
  const base = activo.tipo === "base";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-lg-borde px-3 py-2 text-sm" data-indicador-escenario={base ? "base" : "personalizado"} role="status">
      <span className="text-lg-texto-2">Escenario activo:</span>
      <span className="font-semibold text-lg-texto-1">{base ? activo.escenario.nombre : activo.nombre}</span>
      {base ? <NivelRiesgoBadge nivel={activo.escenario.nivel_riesgo} />
        : <span className="inline-flex items-center rounded-full bg-lg-acento/10 px-2.5 py-0.5 text-xs font-semibold text-lg-acento-texto ring-1 ring-lg-acento/35">Configuración personalizada</span>}
      {modificado && (
        <>
          <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold text-lg-advertencia ring-1 ring-[rgb(198_163_106/0.35)]">Modificado</span>
          <button type="button" onClick={onRestablecer} className="text-xs font-medium text-lg-acento-texto underline">
            {base ? "Restablecer valores del escenario" : "Restablecer valores aplicados"}
          </button>
        </>
      )}
    </div>
  );
}
