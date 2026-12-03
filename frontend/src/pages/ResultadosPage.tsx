import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../services/api";
import type { ResultadosSimulacion, VerificacionPerdidaEsperada } from "../types/api";
import { Alerta, BannerSintetica, Cargando } from "../components/Alerta";
import { Panel, Tarjeta } from "../components/Tarjeta";
import { EstadoBadge, OrigenBadge } from "../components/Badges";
import { Tabla } from "../components/Tabla";
import { GraficoBarras, GraficoLineasNumericas, HistogramaPerdidas, COLORES } from "../charts/graficos";
import { fmtDecimal, fmtFecha, fmtNumero, fmtPorcentaje } from "../utils/formato";

export function ResultadosPage() {
  const { id = "" } = useParams();
  const [datos, setDatos] = useState<ResultadosSimulacion | null>(null);
  const [verif, setVerif] = useState<VerificacionPerdidaEsperada | null>(null);
  const [error, setError] = useState<{ titulo: string; texto: string } | null>(null);

  useEffect(() => {
    setDatos(null); setVerif(null); setError(null);
    api.resultados(id)
      .then(setDatos)
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 409) {
          setError({ titulo: "Resultados aún no disponibles", texto: "La simulación no ha terminado. Consulte su estado en «Simulación»." });
        } else {
          setError({ titulo: "No se pudieron cargar los resultados", texto: e instanceof Error ? e.message : "Error desconocido" });
        }
      });
    api.verificacionPerdidaEsperada(id).then(setVerif).catch(() => setVerif(null));
  }, [id]);

  if (error) return <Alerta tipo="advertencia" titulo={error.titulo}>{error.texto} <Link className="underline" to="/historial">Ir al historial</Link></Alerta>;
  if (!datos) return <Cargando texto="Cargando resultados calculados por el backend…" />;

  const r = datos.resultado;
  const ind = r.indicadores;
  const cfg = datos.configuracion;
  const top = [...r.frecuencia_por_credito].sort((a, b) => b.frecuencia - a.frecuencia).slice(0, 15);
  const distribucion = r.incumplimientos.numero_incumplimientos.map((k, i) => ({ x: String(k), escenarios: r.incumplimientos.escenarios[i] }));
  const serieVar = (campo: "var" | "expected_shortfall" | "perdida_esperada") =>
    r.convergencia.escenarios.map((x, i) => ({ x, y: r.convergencia[campo][i] }));

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Resultados de la simulación</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <OrigenBadge esSintetica={r.cartera.es_sintetica} />
            <span>{r.cartera.nombre}</span>
            <EstadoBadge estado={datos.estado} />
            <span className="text-slate-400">·</span>
            <span>{fmtFecha(datos.creado)}</span>
            <span className="font-mono text-xs text-slate-400">{datos.id.slice(0, 8)}</span>
          </div>
        </div>
        <Link to={`/comparacion?ids=${datos.id}`} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Comparar con otras ejecuciones
        </Link>
      </header>

      {r.cartera.es_sintetica && <BannerSintetica />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tarjeta titulo={`VaR ${fmtPorcentaje(cfg.confianza, 1)}`} valor={fmtNumero(ind.var)} detalle="Cuantil de la pérdida agregada" acento="rose" />
        <Tarjeta titulo={`Expected Shortfall ${fmtPorcentaje(cfg.confianza, 1)}`} valor={fmtNumero(ind.expected_shortfall)} detalle="Pérdida media en la cola" acento="amber" />
        <Tarjeta titulo="Pérdida esperada" valor={fmtNumero(ind.perdida_esperada)} detalle={`Desviación estándar ${fmtNumero(ind.desviacion_estandar)}`} acento="teal" />
        <Tarjeta titulo="Frecuencia de incumplimiento" valor={fmtPorcentaje(ind.frecuencia_incumplimiento_media)} detalle={`${fmtDecimal(ind.incumplimientos_medios, 2)} incumplimientos medios por escenario`} acento="indigo" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tarjeta titulo="Pérdida mínima" valor={fmtNumero(ind.perdida_minima)} />
        <Tarjeta titulo="Pérdida máxima" valor={fmtNumero(ind.perdida_maxima)} />
        <Tarjeta titulo="Escenarios" valor={fmtNumero(r.escenarios)} detalle={`Semilla ${cfg.semilla} · tiempo de cálculo ${r.tiempo_calculo_s ?? "—"} s`} />
      </div>

      <Panel titulo="Distribución de pérdidas" descripcion="Histograma de la pérdida agregada en todos los escenarios, con VaR y ES marcados.">
        <HistogramaPerdidas aristas={r.histograma.aristas} cuentas={r.histograma.cuentas} var={ind.var} es={ind.expected_shortfall} />
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel titulo="Distribución acumulada" descripcion="Probabilidad de que la pérdida no supere un valor dado. Las líneas marcan VaR y ES.">
          <GraficoLineasNumericas
            ejeX="Pérdida agregada L" ejeY="P(L ≤ l)" formatoY={(v) => fmtDecimal(v, 2)}
            series={[{ nombre: "F_L empírica", color: COLORES.primario, puntos: r.ecdf.perdida.map((x, i) => ({ x, y: r.ecdf.probabilidad_acumulada[i] })) }]}
            lineasVertical={[
              { valor: ind.var, etiqueta: "VaR", color: COLORES.var },
              { valor: ind.expected_shortfall, etiqueta: "ES", color: COLORES.es },
            ]} />
        </Panel>

        <Panel titulo="Evolución de la simulación" descripcion="VaR, ES y pérdida esperada calculados con prefijos crecientes de escenarios.">
          <GraficoLineasNumericas
            ejeX="Número de escenarios" ejeY="Pérdida" formatoX={(v) => fmtNumero(v)}
            series={[
              { nombre: "VaR", color: COLORES.var, puntos: serieVar("var") },
              { nombre: "ES", color: COLORES.es, puntos: serieVar("expected_shortfall") },
              { nombre: "Pérdida esperada", color: COLORES.el, puntos: serieVar("perdida_esperada") },
            ]} />
        </Panel>

        <Panel titulo="Frecuencia de incumplimiento" descripcion="Número de incumplimientos por escenario (todos los créditos).">
          <GraficoBarras datos={distribucion} ejeX="Incumplimientos en el escenario" alto={260}
            formatoY={(v) => fmtNumero(v)}
            claves={[{ clave: "escenarios", nombre: "Escenarios", color: COLORES.primario }]} />
          <p className="mt-2 text-xs text-slate-500">Máximo observado: {r.incumplimientos.maximo} incumplimientos en un escenario.</p>
        </Panel>

        <Panel titulo="Créditos con mayor frecuencia de incumplimiento" descripcion="Frecuencia observada frente a la PD de cada crédito.">
          <Tabla
            alineacion={["izq", "der", "der", "der"]}
            encabezados={["Crédito", "PD", "Frecuencia simulada", "Incumplimientos"]}
            filas={top.map((c) => [c.identificador, fmtPorcentaje(c.pd), fmtPorcentaje(c.frecuencia), fmtNumero(c.incumplimientos)])}
          />
        </Panel>
      </div>

      <Panel titulo="Verificación de la pérdida esperada" descripcion="Compara E[L] simulada con Σ EAD·PD·E[LGD], bajo independencia entre incumplimiento y severidad.">
        {verif ? (
          <>
            <Alerta tipo={verif.aprobado ? "exito" : "advertencia"} titulo={verif.aprobado ? "Dentro de la tolerancia" : "Fuera de la tolerancia"}>
              Diferencia {fmtNumero(verif.diferencia)} frente a una tolerancia de ±{fmtNumero(verif.tolerancia)} (4 errores estándar).
            </Alerta>
            <dl className="mt-4 grid gap-4 sm:grid-cols-3 text-sm">
              <div><dt className="text-slate-500">E[L] simulada</dt><dd className="text-lg font-semibold tabular-nums">{fmtNumero(verif.perdida_esperada_mc)}</dd></div>
              <div><dt className="text-slate-500">E[L] teórica</dt><dd className="text-lg font-semibold tabular-nums">{fmtNumero(verif.perdida_esperada_teorica)}</dd></div>
              <div><dt className="text-slate-500">E[LGD] de referencia</dt><dd className="text-lg font-semibold tabular-nums">{fmtDecimal(verif.media_lgd_referencia, 4)}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-slate-500">Supuesto: {verif.supuesto} E[LGD] se estima con {fmtNumero(verif.muestra_referencia_lgd)} valores independientes.</p>
          </>
        ) : (
          <p className="text-sm text-slate-500">La verificación no está disponible para esta simulación.</p>
        )}
      </Panel>

      <Panel titulo="Configuración usada" descripcion="Parámetros con los que se calcularon estos resultados.">
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-slate-500">Escenarios</dt><dd className="font-medium">{fmtNumero(cfg.escenarios)}</dd></div>
          <div><dt className="text-slate-500">Confianza</dt><dd className="font-medium">{fmtPorcentaje(cfg.confianza, 1)}</dd></div>
          <div><dt className="text-slate-500">Semilla</dt><dd className="font-medium tabular-nums">{cfg.semilla}</dd></div>
          <div><dt className="text-slate-500">Johnson SU (ξ, λ, γ, δ)</dt><dd className="font-medium tabular-nums">{cfg.severidad.xi}, {cfg.severidad.lam}, {cfg.severidad.gamma}, {cfg.severidad.delta}</dd></div>
        </dl>
        {datos.advertencia_calidad && (
          <div className="mt-4">
            <Alerta tipo="advertencia" titulo="Ejecutada con advertencia de calidad del generador">
              Pruebas rechazadas: {datos.advertencia_calidad.pruebas_rechazadas.join(", ")}. La decisión de continuar fue del usuario.
            </Alerta>
          </div>
        )}
      </Panel>
    </>
  );
}
