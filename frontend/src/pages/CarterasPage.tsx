import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../services/api";
import type { Cartera, CreditosPagina } from "../types/api";
import { Alerta, BannerSintetica } from "../components/Alerta";
import { Panel, Tarjeta } from "../components/Tarjeta";
import { OrigenBadge } from "../components/Badges";
import { Tabla } from "../components/Tabla";
import { fmtNumero, fmtPorcentaje, fmtDecimal } from "../utils/formato";

const PAGINA = 25;

export function CarterasPage() {
  const [carteras, setCarteras] = useState<Cartera[]>([]);
  const [seleccion, setSeleccion] = useState<Cartera | null>(null);
  const [creditos, setCreditos] = useState<CreditosPagina | null>(null);
  const [pagina, setPagina] = useState(0);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [erroresFila, setErroresFila] = useState<{ fila: number; campo: string; mensaje: string }[]>([]);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [nombreCsv, setNombreCsv] = useState("Cartera CSV");
  const [contenidoCsv, setContenidoCsv] = useState<string | null>(null);
  const [nSintetica, setNSintetica] = useState(200);
  const [semillaSintetica, setSemillaSintetica] = useState(123456789);
  const [ocupado, setOcupado] = useState(false);

  const recargar = () => api.listarCarteras().then(setCarteras).catch((e: Error) => setErrorCarga(e.message));
  useEffect(() => { recargar(); }, []);

  useEffect(() => {
    if (!seleccion) return;
    api.creditos(seleccion.id, pagina * PAGINA, PAGINA).then(setCreditos).catch((e: Error) => setErrorCarga(e.message));
  }, [seleccion, pagina]);

  const seleccionar = (c: Cartera) => { setSeleccion(c); setPagina(0); setMensaje(null); };

  const cargarCsv = async () => {
    if (!contenidoCsv) return;
    setOcupado(true); setErroresFila([]); setMensaje(null);
    try {
      const nueva = await api.cargarCsv(nombreCsv || "Cartera CSV", contenidoCsv);
      setMensaje(`Cartera cargada: ${fmtNumero(nueva.numero_creditos)} créditos.`);
      await recargar();
      seleccionar(nueva);
    } catch (e) {
      if (e instanceof ApiError && e.payload.errores) {
        setErroresFila(e.payload.errores);
      } else {
        setErrorCarga(e instanceof Error ? e.message : "Error desconocido");
      }
    } finally { setOcupado(false); }
  };

  const crearSintetica = async () => {
    setOcupado(true); setErrorCarga(null); setMensaje(null);
    try {
      const nueva = await api.crearSintetica(nSintetica, semillaSintetica);
      await recargar();
      seleccionar(nueva);
      setMensaje("Cartera sintética creada. Se identifica como datos sintéticos en todas las pantallas.");
    } catch (e) {
      setErrorCarga(e instanceof Error ? e.message : "Error desconocido");
    } finally { setOcupado(false); }
  };

  const leerArchivo = (archivo: File | undefined) => {
    if (!archivo) return;
    setNombreCsv(archivo.name.replace(/\.csv$/i, ""));
    archivo.text().then(setContenidoCsv);
  };

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Cartera de créditos</h1>
        <p className="mt-1 text-sm text-slate-500">Cargue una cartera real en CSV o cree una cartera sintética etiquetada para pruebas.</p>
      </header>

      {errorCarga && <Alerta tipo="error" titulo="Error">{errorCarga}</Alerta>}
      {mensaje && <Alerta tipo="exito">{mensaje}</Alerta>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel titulo="Cargar cartera CSV" descripcion="Columnas obligatorias: identificador, EAD, PD, rho. Separador coma o punto y coma.">
          <label className="block text-sm font-medium text-slate-700">
            Archivo CSV
            <input type="file" accept=".csv,text/csv" onChange={(e) => leerArchivo(e.target.files?.[0])}
              className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-indigo-700" />
          </label>
          <button type="button" onClick={cargarCsv} disabled={!contenidoCsv || ocupado}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300">
            Validar y cargar
          </button>
          {erroresFila.length > 0 && (
            <div className="mt-4">
              <Alerta tipo="error" titulo={`La cartera tiene ${erroresFila.length} error(es); no se cargó.`}>
                <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5">
                  {erroresFila.map((e, i) => <li key={i}>Fila {e.fila} · {e.campo}: {e.mensaje}</li>)}
                </ul>
              </Alerta>
            </div>
          )}
        </Panel>

        <Panel titulo="Cartera sintética (solo pruebas)" descripcion="Valores generados con rangos arbitrarios. No representan datos reales.">
          <div className="grid grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">Número de créditos
              <input type="number" min={10} max={1000} value={nSintetica} onChange={(e) => setNSintetica(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label className="text-sm font-medium text-slate-700">Semilla
              <input type="number" min={0} value={semillaSintetica} onChange={(e) => setSemillaSintetica(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </label>
          </div>
          <button type="button" onClick={crearSintetica} disabled={ocupado}
            className="mt-4 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50">
            Crear cartera sintética
          </button>
        </Panel>
      </div>

      <Panel titulo="Carteras disponibles">
        {carteras.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay carteras. Cargue un CSV o cree una sintética.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {carteras.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => seleccionar(c)} aria-pressed={seleccion?.id === c.id}
                  className={`w-full rounded-lg border p-4 text-left transition ${seleccion?.id === c.id ? "border-indigo-500 ring-2 ring-indigo-200" : "border-slate-200 hover:border-slate-300"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">{c.nombre}</span>
                    <OrigenBadge esSintetica={c.es_sintetica} />
                  </div>
                  <p className="mt-2 text-sm text-slate-500">{fmtNumero(c.numero_creditos)} créditos · EAD total {fmtNumero(c.ead_total)}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {seleccion && (
        <>
          {seleccion.es_sintetica && <BannerSintetica />}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tarjeta titulo="Créditos" valor={fmtNumero(seleccion.numero_creditos)} />
            <Tarjeta titulo="EAD total" valor={fmtNumero(seleccion.ead_total)} acento="indigo" />
            <Tarjeta titulo="PD ponderada por EAD" valor={fmtPorcentaje(seleccion.pd_media_ponderada_ead)} acento="rose" />
            <Tarjeta titulo="ρ medio" valor={fmtDecimal(seleccion.rho_media, 3)} acento="teal" />
          </div>
          <Panel titulo="Créditos" descripcion={seleccion.etiqueta}>
            {creditos && (
              <>
                <Tabla
                  alineacion={["izq", "der", "der", "der"]}
                  encabezados={["Identificador", "EAD", "PD", "ρ"]}
                  filas={creditos.creditos.map((c) => [c.identificador, fmtNumero(c.ead), fmtPorcentaje(c.pd, 2), fmtDecimal(c.rho, 3)])}
                />
                <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
                  <span>Mostrando {creditos.desplazamiento + 1}–{Math.min(creditos.desplazamiento + PAGINA, creditos.total)} de {fmtNumero(creditos.total)}</span>
                  <div className="space-x-2">
                    <button type="button" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)} className="rounded-md border px-3 py-1 disabled:opacity-40">Anterior</button>
                    <button type="button" disabled={(pagina + 1) * PAGINA >= creditos.total} onClick={() => setPagina(pagina + 1)} className="rounded-md border px-3 py-1 disabled:opacity-40">Siguiente</button>
                  </div>
                </div>
              </>
            )}
            <Link to={`/simulacion?cartera=${seleccion.id}`} className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-800">
              Usar esta cartera en una simulación →
            </Link>
          </Panel>
        </>
      )}
    </>
  );
}
