import { useState } from "react";
import { CampoNumerico, CLASE_CONTROL } from "./CampoNumerico";
import type { Limites } from "../../types/api";
import { aNumero, validarCampo } from "../../utils/validacion";

// Escenario personalizado. Los parámetros se editan en el formulario principal (una sola fuente de
// verdad); este panel les da nombre, los aplica como configuración personalizada, los guarda en el
// backend o los restablece. También permite generar una cartera sintética nueva sin salir de la página.

interface Props {
  limites: Limites;
  /** El formulario principal no tiene errores y tiene cartera. */
  formularioValido: boolean;
  ocupado: boolean;
  onAplicar: (nombre: string, descripcion: string) => void;
  onGuardar: (nombre: string, descripcion: string) => Promise<boolean>;
  onRestablecer: () => void;
  onCrearSintetica: (numeroCreditos: number, semilla: number) => Promise<void>;
  onCerrar: () => void;
}

const NOMBRE_MAX = 80;
const DESCRIPCION_MAX = 300;

export function PanelPersonalizado({
  limites, formularioValido, ocupado, onAplicar, onGuardar, onRestablecer, onCrearSintetica, onCerrar,
}: Props) {
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tocado, setTocado] = useState(false);
  const [nCreditos, setNCreditos] = useState("200");
  const [semillaCartera, setSemillaCartera] = useState("123456789");
  const [creando, setCreando] = useState(false);

  const errorNombre = nombre.trim() === "" ? "Indique un nombre para el escenario." : null;
  const errorN = validarCampo(nCreditos, "numero_creditos", limites);
  const errorSemilla = validarCampo(semillaCartera, "semilla", limites);
  // Antes de tocar el nombre el botón sigue activo: al pulsarlo se muestra el error del nombre.
  const bloqueado = ocupado || !formularioValido || (tocado && errorNombre !== null);

  const conNombre = (accion: (n: string, d: string) => void) => () => {
    setTocado(true);
    if (!errorNombre && formularioValido) accion(nombre.trim(), descripcion.trim());
  };

  const crear = async () => {
    if (errorN || errorSemilla) return;
    setCreando(true);
    try { await onCrearSintetica(aNumero(nCreditos), aNumero(semillaCartera)); } finally { setCreando(false); }
  };

  return (
    <section className="mt-5 rounded-lg border border-lg-acento/40 bg-lg-acento/5 p-4" aria-labelledby="titulo-personalizado">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id="titulo-personalizado" className="text-sm font-semibold text-lg-texto-1">Crear escenario personalizado</h3>
          <p className="mt-1 text-xs text-lg-texto-2">
            Elija la cartera y ajuste los parámetros en «Configuración»; después póngale nombre y aplíquelo o guárdelo.
            Los escenarios base no se modifican.
          </p>
        </div>
        <button type="button" onClick={onCerrar} className="text-xs font-medium text-lg-acento-texto hover:underline">Cerrar</button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="esc-nombre" className="text-sm font-medium text-lg-texto-1">Nombre del escenario</label>
          <input id="esc-nombre" value={nombre} maxLength={NOMBRE_MAX} onChange={(e) => setNombre(e.target.value)} onBlur={() => setTocado(true)}
            aria-invalid={tocado && errorNombre ? true : undefined} aria-describedby={tocado && errorNombre ? "esc-nombre-error" : undefined}
            className={`${CLASE_CONTROL} ${tocado && errorNombre ? "border-lg-error" : "border-lg-borde-control"}`} />
          {tocado && errorNombre && <p id="esc-nombre-error" className="mt-1 text-xs font-medium text-lg-error-texto">{errorNombre}</p>}
        </div>
        <div>
          <label htmlFor="esc-descripcion" className="text-sm font-medium text-lg-texto-1">Descripción (opcional)</label>
          <input id="esc-descripcion" value={descripcion} maxLength={DESCRIPCION_MAX} onChange={(e) => setDescripcion(e.target.value)}
            className={`${CLASE_CONTROL} border-lg-borde-control`} />
        </div>
      </div>

      <details className="mt-4 rounded-md border border-lg-borde p-3">
        <summary className="cursor-pointer text-sm font-medium text-lg-texto-1">Usar una cartera sintética nueva</summary>
        <p className="mt-2 text-xs text-lg-texto-2">Se crea una cartera nueva en el backend (no se modifica ninguna existente) y queda seleccionada.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <CampoNumerico etiqueta="Número de créditos" entero valor={nCreditos} onChange={setNCreditos} error={errorN} />
          <CampoNumerico etiqueta="Semilla de la cartera" entero valor={semillaCartera} onChange={setSemillaCartera} error={errorSemilla} />
          <button type="button" onClick={crear} disabled={creando || ocupado || !!errorN || !!errorSemilla}
            className="h-[38px] self-start rounded-lg border border-amber-400 bg-amber-50 px-4 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 sm:mt-6">
            {creando ? "Creando…" : "Crear cartera sintética"}
          </button>
        </div>
      </details>

      {!formularioValido && (
        <p className="mt-3 text-xs text-lg-advertencia" role="status">Corrija los campos marcados en «Configuración» para aplicar o guardar.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={conNombre(onAplicar)} disabled={bloqueado}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300">
          Aplicar configuración
        </button>
        <button type="button" onClick={conNombre((n, d) => { void onGuardar(n, d); })} disabled={bloqueado}
          className="rounded-lg border border-lg-borde-control px-4 py-2 text-sm font-medium text-lg-texto-1 hover:bg-slate-50 disabled:opacity-50">
          Guardar escenario
        </button>
        <button type="button" onClick={onRestablecer} disabled={ocupado}
          className="rounded-lg px-4 py-2 text-sm font-medium text-lg-acento-texto hover:bg-slate-50 disabled:opacity-50">
          Restablecer valores
        </button>
      </div>
    </section>
  );
}
