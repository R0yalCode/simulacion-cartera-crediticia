import type { EscenarioBase, EscenarioPersonalizado, NivelRiesgo } from "../../types/api";
import { fmtDecimal, fmtNumero, fmtPorcentaje } from "../../utils/formato";

// Tarjetas de los escenarios base y lista de escenarios personalizados guardados. Las definiciones
// llegan del backend (GET /api/v1/scenarios); este componente solo las muestra y avisa de la elección.

const BADGE = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1";
const RIESGO: Record<NivelRiesgo, { texto: string; clase: string; barra: string }> = {
  bajo: { texto: "Riesgo bajo", clase: "bg-[rgb(131_165_139/0.1)] text-lg-exito ring-[rgb(131_165_139/0.35)]", barra: "bg-lg-exito" },
  moderado: { texto: "Riesgo moderado", clase: "bg-[rgb(198_163_106/0.1)] text-lg-advertencia ring-[rgb(198_163_106/0.35)]", barra: "bg-lg-advertencia" },
  alto: { texto: "Riesgo alto", clase: "bg-[rgb(184_121_128/0.1)] text-lg-error-texto ring-[rgb(184_121_128/0.35)]", barra: "bg-lg-error" },
};

export function NivelRiesgoBadge({ nivel }: { nivel: NivelRiesgo }) {
  return <span className={`${BADGE} ${RIESGO[nivel].clase}`} data-riesgo={nivel}>{RIESGO[nivel].texto}</span>;
}

const num = (v: number) => fmtDecimal(v, Number.isInteger(v) ? 0 : 1);

function TarjetaEscenario({ e, seleccionado, cargando, deshabilitado, onSeleccionar }: {
  e: EscenarioBase; seleccionado: boolean; cargando: boolean; deshabilitado: boolean; onSeleccionar: () => void;
}) {
  const c = e.configuracion;
  const s = c.severidad;
  const cartera = e.cartera.tipo === "sintetica"
    ? `Sintética · ${fmtNumero(e.cartera.numero_creditos)} créditos · semilla ${e.cartera.semilla}`
    : `CSV ${e.cartera.archivo} · ${fmtNumero(e.cartera.numero_creditos)} créditos`;
  return (
    <li className={`relative flex flex-col overflow-hidden rounded-lg border p-4 transition ${seleccionado ? "border-lg-acento ring-2 ring-lg-acento/30" : "border-lg-borde"}`}
      data-escenario={e.id}>
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${RIESGO[e.nivel_riesgo].barra}`} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-lg-texto-1">{e.nombre}</h3>
        <NivelRiesgoBadge nivel={e.nivel_riesgo} />
      </div>
      <p className="mt-2 text-xs text-lg-texto-2">{e.descripcion}</p>
      <dl className="mt-3 space-y-1 text-xs">
        <div><dt className="inline text-lg-texto-3">Cartera: </dt><dd className="inline text-lg-texto-1">{cartera}</dd></div>
        <div><dt className="inline text-lg-texto-3">Referencia: </dt>
          <dd className="inline tabular-nums text-lg-texto-1">PD ≈ {fmtPorcentaje(e.referencia.pd_ponderada)} · ρ ≈ {fmtDecimal(e.referencia.rho_media, 3)} · EAD ≈ {fmtNumero(e.referencia.ead_total)}</dd></div>
        <div><dt className="inline text-lg-texto-3">Simulación: </dt>
          <dd className="inline tabular-nums text-lg-texto-1">{fmtNumero(c.escenarios)} escenarios · α {fmtPorcentaje(c.confianza, 1)} · semilla {c.semilla}</dd></div>
        <div><dt className="inline text-lg-texto-3">Severidad: </dt>
          <dd className="inline tabular-nums text-lg-texto-1">ξ = {num(s.xi)} · λ = {num(s.lam)} · γ = {num(s.gamma)} · δ = {num(s.delta)}</dd></div>
      </dl>
      <div className="mt-auto pt-4">
        <button type="button" onClick={onSeleccionar} disabled={deshabilitado} aria-pressed={seleccionado}
          aria-label={`Seleccionar escenario ${e.nombre}`}
          className={`w-full rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 ${seleccionado
            ? "bg-lg-acento/15 text-lg-acento-texto ring-1 ring-lg-acento/40"
            : "bg-indigo-600 hover:bg-indigo-700"}`}>
          {cargando ? "Cargando cartera…" : seleccionado ? "Seleccionado ✓" : "Seleccionar"}
        </button>
      </div>
    </li>
  );
}

interface Props {
  escenarios: EscenarioBase[];
  personalizados: EscenarioPersonalizado[];
  seleccionadoId: string | null;
  personalizadoId: string | null;
  preparando: string | null;
  deshabilitado: boolean;
  onSeleccionar: (e: EscenarioBase) => void;
  onCargarPersonalizado: (e: EscenarioPersonalizado) => void;
  onEliminarPersonalizado: (e: EscenarioPersonalizado) => void;
}

export function SelectorEscenarios({
  escenarios, personalizados, seleccionadoId, personalizadoId, preparando, deshabilitado,
  onSeleccionar, onCargarPersonalizado, onEliminarPersonalizado,
}: Props) {
  return (
    <>
      <ul className="grid gap-4 md:grid-cols-3" aria-label="Escenarios base">
        {escenarios.map((e) => (
          <TarjetaEscenario key={e.id} e={e} seleccionado={seleccionadoId === e.id} cargando={preparando === e.id}
            deshabilitado={deshabilitado || preparando !== null} onSeleccionar={() => onSeleccionar(e)} />
        ))}
      </ul>
      {personalizados.length > 0 && (
        <div className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-lg-texto-2">Escenarios personalizados guardados</h3>
          <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-lg-borde" aria-label="Escenarios personalizados guardados">
            {personalizados.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-lg-texto-1">{p.nombre}{personalizadoId === p.id && <span className="ml-2 text-xs text-lg-acento-texto">(activo)</span>}</p>
                  <p className="text-xs tabular-nums text-lg-texto-2">
                    {p.descripcion ? `${p.descripcion} · ` : ""}{fmtNumero(p.configuracion.escenarios)} escenarios · α {fmtPorcentaje(p.configuracion.confianza, 1)} · ξ = {num(p.configuracion.severidad.xi)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={deshabilitado} onClick={() => onCargarPersonalizado(p)} aria-label={`Cargar escenario ${p.nombre}`}
                    className="rounded-md border border-lg-borde-control px-3 py-1 text-xs font-medium text-lg-texto-1 hover:bg-slate-50 disabled:opacity-50">Cargar</button>
                  <button type="button" disabled={deshabilitado} onClick={() => onEliminarPersonalizado(p)} aria-label={`Eliminar escenario ${p.nombre}`}
                    className="rounded-md px-3 py-1 text-xs font-medium text-lg-error-texto hover:bg-slate-50 disabled:opacity-50">Eliminar</button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
