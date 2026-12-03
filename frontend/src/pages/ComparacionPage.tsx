import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../services/api";
import type { ResultadosSimulacion } from "../types/api";
import { Alerta, BannerSintetica, Cargando } from "../components/Alerta";
import { Panel } from "../components/Tarjeta";
import { OrigenBadge } from "../components/Badges";
import { Tabla } from "../components/Tabla";
import { GraficoLineasNumericas, COLORES } from "../charts/graficos";
import { fmtDecimal, fmtNumero, fmtPorcentaje } from "../utils/formato";

export function ComparacionPage() {
  const [params] = useSearchParams();
  const ids = useMemo(() => (params.get("ids") ?? "").split(",").filter(Boolean), [params]);
  const [sims, setSims] = useState<ResultadosSimulacion[] | null>(null);
  const [errores, setErrores] = useState<string[]>([]);

  useEffect(() => {
    if (ids.length === 0) { setSims([]); return; }
    Promise.allSettled(ids.map((id) => api.resultados(id))).then((res) => {
      const ok: ResultadosSimulacion[] = [];
      const fallos: string[] = [];
      res.forEach((r, i) => {
        if (r.status === "fulfilled") ok.push(r.value);
        else fallos.push(`${ids[i].slice(0, 8)}: ${r.reason instanceof Error ? r.reason.message : "no disponible"}`);
      });
      setSims(ok);
      setErrores(fallos);
    });
  }, [ids]);

  if (!sims) return <Cargando texto="Cargando ejecuciones…" />;
  if (sims.length === 0) {
    return (
      <Alerta tipo="advertencia" titulo="No hay ejecuciones para comparar">
        Seleccione ejecuciones completadas desde <Link className="underline" to="/historial">Historial</Link>.
      </Alerta>
    );
  }

  const colorDe = (i: number) => COLORES.serie[i % COLORES.serie.length];
  const etiqueta = (s: ResultadosSimulacion) => `${s.id.slice(0, 8)} · ${s.resultado.cartera.nombre.slice(0, 28)}`;
  const hayMezcla = sims.some((s) => s.resultado.cartera.es_sintetica) && sims.some((s) => !s.resultado.cartera.es_sintetica);
  const carteraDistinta = new Set(sims.map((s) => s.resultado.cartera.id)).size > 1;
  const semillaRepetida = new Set(sims.map((s) => s.configuracion.semilla)).size < sims.length;

  const filasIndicadores: [string, (s: ResultadosSimulacion) => string][] = [
    ["Escenarios", (s) => fmtNumero(s.configuracion.escenarios)],
    ["Semilla", (s) => String(s.configuracion.semilla)],
    ["Confianza", (s) => fmtPorcentaje(s.configuracion.confianza, 1)],
    ["VaR", (s) => fmtNumero(s.resultado.indicadores.var)],
    ["Expected Shortfall", (s) => fmtNumero(s.resultado.indicadores.expected_shortfall)],
    ["Pérdida esperada", (s) => fmtNumero(s.resultado.indicadores.perdida_esperada)],
    ["Desviación estándar", (s) => fmtNumero(s.resultado.indicadores.desviacion_estandar)],
    ["Frecuencia de incumplimiento", (s) => fmtPorcentaje(s.resultado.indicadores.frecuencia_incumplimiento_media)],
    ["Johnson SU (ξ, λ, γ, δ)", (s) => `${s.configuracion.severidad.xi}, ${s.configuracion.severidad.lam}, ${s.configuracion.severidad.gamma}, ${s.configuracion.severidad.delta}`],
  ];

  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Comparación de ejecuciones</h1>
        <p className="mt-1 text-sm text-slate-500">Indicadores y curvas calculados por el backend para cada ejecución seleccionada.</p>
      </header>

      {errores.length > 0 && <Alerta tipo="error" titulo="Algunas ejecuciones no se pudieron cargar">{errores.join(" · ")}</Alerta>}
      {sims.some((s) => s.resultado.cartera.es_sintetica) && <BannerSintetica />}
      {hayMezcla && <Alerta tipo="advertencia" titulo="Comparación mixta">Se comparan carteras reales con sintéticas. Los resultados sintéticos no describen la cartera real.</Alerta>}
      {carteraDistinta && <Alerta tipo="info" titulo="Carteras distintas">Las ejecuciones usan carteras diferentes; las diferencias reflejan también la composición de la cartera.</Alerta>}
      {semillaRepetida && <Alerta tipo="info" titulo="Semillas repetidas">Dos ejecuciones usan la misma semilla; con igual configuración darán resultados idénticos.</Alerta>}

      <Panel titulo="Indicadores lado a lado">
        <Tabla
          alineacion={["izq", ...sims.map(() => "der" as const)]}
          encabezados={["Indicador", ...sims.map((s) => etiqueta(s))]}
          filas={filasIndicadores.map(([nombre, f]) => [nombre, ...sims.map((s) => f(s))])}
        />
        <div className="mt-3 flex flex-wrap gap-3">
          {sims.map((s, i) => (
            <span key={s.id} className="inline-flex items-center gap-2 text-xs text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colorDe(i) }} />
              <OrigenBadge esSintetica={s.resultado.cartera.es_sintetica} />
            </span>
          ))}
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel titulo="Distribución acumulada superpuesta" descripcion="Cada curva es la F_L empírica de una ejecución.">
          <GraficoLineasNumericas ejeX="Pérdida agregada L" ejeY="P(L ≤ l)" formatoY={(v) => fmtDecimal(v, 2)}
            series={sims.map((s, i) => ({ nombre: etiqueta(s), color: colorDe(i), puntos: s.resultado.ecdf.perdida.map((x, k) => ({ x, y: s.resultado.ecdf.probabilidad_acumulada[k] })) }))} />
        </Panel>
        <Panel titulo="Estabilidad del VaR" descripcion="VaR con prefijos crecientes de escenarios.">
          <GraficoLineasNumericas ejeX="Número de escenarios" ejeY="VaR" formatoX={(v) => fmtNumero(v)}
            series={sims.map((s, i) => ({ nombre: etiqueta(s), color: colorDe(i), puntos: s.resultado.convergencia.escenarios.map((x, k) => ({ x, y: s.resultado.convergencia.var[k] })) }))} />
        </Panel>
        <Panel titulo="Estabilidad del Expected Shortfall" descripcion="ES con prefijos crecientes de escenarios.">
          <GraficoLineasNumericas ejeX="Número de escenarios" ejeY="ES" formatoX={(v) => fmtNumero(v)}
            series={sims.map((s, i) => ({ nombre: etiqueta(s), color: colorDe(i), puntos: s.resultado.convergencia.escenarios.map((x, k) => ({ x, y: s.resultado.convergencia.expected_shortfall[k] })) }))} />
        </Panel>
        <Panel titulo="Pérdida esperada" descripcion="Media acumulada de la pérdida agregada.">
          <GraficoLineasNumericas ejeX="Número de escenarios" ejeY="E[L]" formatoX={(v) => fmtNumero(v)}
            series={sims.map((s, i) => ({ nombre: etiqueta(s), color: colorDe(i), puntos: s.resultado.convergencia.escenarios.map((x, k) => ({ x, y: s.resultado.convergencia.perdida_esperada[k] })) }))} />
        </Panel>
      </div>
    </>
  );
}
