import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis, Line, LineChart,
} from "recharts";
import { fmtDecimal, fmtNumero } from "../utils/formato";

// Tema Liquid Glass CLARO de las gráficas (ronda 3, A7; revisión A7-R1 por cambio de D8). Los colores
// coinciden con los tokens --color-lg-serie-* de index.css. Todas las series tienen ≥ 3:1 sobre el
// vidrio N1 claro (objetos gráficos, WCAG 1.4.11); lo comprueba tests/graficas.test.tsx.
export const COLORES = {
  primario: "#6366f1",        // distribución de pérdidas
  var: "#dc2626",
  es: "#b45309",
  el: "#0d9488",
  incumplimiento: "#9333ea",
  cola: "#e11d48",
  referencia: "#5b6577",      // referencias teóricas (trazo discontinuo)
  observado: "#6366f1",
  esperado: "#5b6577",
  serie: ["#6366f1", "#0d9488", "#b45309", "#dc2626", "#9333ea", "#0369a1"],
};

/** Estilo común de ejes, rejilla, rótulos y tooltip sobre vidrio claro. */
export const TEMA_GRAFICO = {
  textoEje: "#475569",
  textoRotulo: "#475569",
  rejilla: "rgb(15 23 42 / 0.08)",
  ejeLinea: "rgb(15 23 42 / 0.2)",
  tooltip: {
    contentStyle: { backgroundColor: "#ffffff", border: "1px solid rgb(15 23 42 / 0.12)", borderRadius: 12, color: "#0f172a", boxShadow: "0 8px 24px -12px rgb(15 23 42 / 0.25)" },
    labelStyle: { color: "#0f172a" },
    itemStyle: { color: "#0f172a" },
  },
  leyenda: { color: "#475569", fontSize: 12 },
  trazoReferencia: "6 4",
};

const EJE = { fontSize: 12, fill: TEMA_GRAFICO.textoEje };
const ROTULO = { fontSize: 12, fill: TEMA_GRAFICO.textoRotulo };

/** Serie numérica dibujada como línea conectada (sin marcadores). */
function SerieLinea({ puntos, color, nombre, trazo, animado }: {
  puntos: { x: number; y: number }[]; color: string; nombre: string; trazo?: string; animado: boolean;
}) {
  return (
    <Scatter name={nombre} data={puntos} line={{ stroke: color, strokeWidth: 2, strokeDasharray: trazo }} shape={() => <g />} fill={color}
      isAnimationActive={animado} />
  );
}

export function GraficoLineasNumericas({ series, ejeX, ejeY, lineasVertical = [], alto = 300, formatoX = (v: number) => fmtNumero(v), formatoY = (v: number) => fmtNumero(v), animado = true }: {
  series: { nombre: string; color: string; puntos: { x: number; y: number }[]; trazo?: string }[];
  ejeX: string;
  ejeY: string;
  lineasVertical?: { valor: number; etiqueta: string; color: string }[];
  alto?: number;
  formatoX?: (v: number) => string;
  formatoY?: (v: number) => string;
  /** false en modo vivo: sin animación de entrada (datos que cambian varias veces por segundo). */
  animado?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <ScatterChart margin={{ top: 16, right: 24, bottom: 36, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={TEMA_GRAFICO.rejilla} />
        <XAxis type="number" dataKey="x" tick={EJE} tickFormatter={(v) => formatoX(Number(v))}
          label={{ value: ejeX, position: "insideBottom", offset: -18, ...ROTULO }} allowDataOverflow />
        <YAxis type="number" dataKey="y" tick={EJE} tickFormatter={(v) => formatoY(Number(v))} width={84}
          label={{ value: ejeY, angle: -90, position: "insideLeft", ...ROTULO }} />
        <Tooltip {...TEMA_GRAFICO.tooltip} formatter={(v: unknown) => formatoY(Number(v))} />
        <Legend verticalAlign="top" height={28} wrapperStyle={TEMA_GRAFICO.leyenda} />
        {series.map((s) => (
          <SerieLinea key={s.nombre} puntos={s.puntos} color={s.color} nombre={s.nombre} trazo={s.trazo} animado={animado} />
        ))}
        {lineasVertical.map((l) => (
          <ReferenceLine key={l.etiqueta} x={l.valor} stroke={l.color} strokeDasharray="5 4"
            label={{ value: l.etiqueta, position: "top", fill: l.color, fontSize: 12 }} />
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  );
}

/** Barras del histograma: una por intervalo [desde, hasta), centrada en su punto medio. */
export function datosHistograma(aristas: number[], cuentas: number[]) {
  if (aristas.length !== cuentas.length + 1) throw new Error("El histograma necesita una arista más que cuentas.");
  return cuentas.map((c, i) => ({ desde: aristas[i], hasta: aristas[i + 1], centro: (aristas[i] + aristas[i + 1]) / 2, escenarios: c }));
}

/**
 * Histograma de las pérdidas agregadas sobre un eje X NUMÉRICO (ronda 3, A8): cada barra ocupa
 * exactamente su intervalo y las líneas de VaR (continua) y ES (discontinua) se dibujan en su valor
 * exacto, no en el centro de la barra más cercana. `ancho` fija el tamaño (pruebas o exportación);
 * sin él, la gráfica se adapta al contenedor.
 */
export function HistogramaPerdidas({ aristas, cuentas, var: var_, es, animado = true, alto = 320, ancho }: {
  aristas: number[]; cuentas: number[]; var: number; es: number; animado?: boolean; alto?: number; ancho?: number;
}) {
  const datos = datosHistograma(aristas, cuentas);
  const dominio: [number, number] = [aristas[0], aristas[aristas.length - 1]];
  const grafico = (
    <BarChart width={ancho} height={ancho ? alto : undefined} data={datos} barCategoryGap={0} margin={{ top: 24, right: 24, bottom: 36, left: 16 }}>
      <CartesianGrid strokeDasharray="3 3" stroke={TEMA_GRAFICO.rejilla} vertical={false} />
      <XAxis type="number" dataKey="centro" domain={dominio} allowDataOverflow tick={{ ...EJE, fontSize: 10 }} tickCount={6}
        tickFormatter={(v) => fmtNumero(Number(v))}
        label={{ value: "Pérdida agregada L (unidades monetarias)", position: "insideBottom", offset: -18, ...ROTULO }} />
      <YAxis tick={EJE} width={70} tickFormatter={(v) => fmtNumero(Number(v))}
        label={{ value: "Escenarios", angle: -90, position: "insideLeft", ...ROTULO }} />
      <Tooltip {...TEMA_GRAFICO.tooltip} formatter={(v: unknown) => fmtNumero(Number(v))}
        labelFormatter={(_l, carga) => {
          const d = carga?.[0]?.payload as { desde: number; hasta: number } | undefined;
          return d ? `Pérdida en [${fmtNumero(d.desde)}, ${fmtNumero(d.hasta)})` : "";
        }} />
      <Bar dataKey="escenarios" name="Escenarios" fill={COLORES.primario} stroke="#ffffff" strokeWidth={1} isAnimationActive={animado} />
      <ReferenceLine x={var_} stroke={COLORES.var} strokeWidth={2} ifOverflow="extendDomain"
        label={{ value: `VaR ${fmtNumero(var_)}`, position: "top", fill: COLORES.var, fontSize: 12 }} />
      <ReferenceLine x={es} stroke={COLORES.es} strokeWidth={2} strokeDasharray={TEMA_GRAFICO.trazoReferencia} ifOverflow="extendDomain"
        label={{ value: `ES ${fmtNumero(es)}`, position: "insideTopRight", fill: COLORES.es, fontSize: 12 }} />
    </BarChart>
  );
  return ancho ? grafico : <ResponsiveContainer width="100%" height={alto}>{grafico}</ResponsiveContainer>;
}

export function GraficoBarras({ datos, claves, ejeX, alto = 260, lineasHorizontales = [], formatoY = (v: number) => fmtDecimal(v, 2), animado = true }: {
  datos: Record<string, string | number>[];
  claves: { clave: string; nombre: string; color: string }[];
  ejeX: string;
  formatoY?: (v: number) => string;
  alto?: number;
  lineasHorizontales?: { valor: number; etiqueta: string; color: string }[];
  animado?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart data={datos} margin={{ top: 16, right: 24, bottom: 36, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={TEMA_GRAFICO.rejilla} vertical={false} />
        <XAxis dataKey="x" tick={{ ...EJE, fontSize: 10 }} interval="preserveStartEnd" minTickGap={16}
          label={{ value: ejeX, position: "insideBottom", offset: -18, ...ROTULO }} />
        <YAxis tick={EJE} width={72} tickFormatter={(v) => formatoY(Number(v))} />
        <Tooltip {...TEMA_GRAFICO.tooltip} />
        <Legend verticalAlign="top" height={28} wrapperStyle={TEMA_GRAFICO.leyenda} />
        {claves.map((c) => <Bar key={c.clave} dataKey={c.clave} name={c.nombre} fill={c.color} isAnimationActive={animado} />)}
        {lineasHorizontales.map((l) => (
          <ReferenceLine key={l.etiqueta} y={l.valor} stroke={l.color} strokeDasharray="4 4"
            label={{ value: l.etiqueta, position: "right", fill: l.color, fontSize: 11 }} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GraficoLineasCategoricas({ datos, claves, ejeX, alto = 260, formatoY = (v: number) => fmtNumero(v), animado = true }: {
  datos: Record<string, string | number>[];
  claves: { clave: string; nombre: string; color: string }[];
  ejeX: string;
  alto?: number;
  formatoY?: (v: number) => string;
  animado?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <LineChart data={datos} margin={{ top: 16, right: 24, bottom: 36, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={TEMA_GRAFICO.rejilla} />
        <XAxis dataKey="x" tick={EJE} label={{ value: ejeX, position: "insideBottom", offset: -18, ...ROTULO }} />
        <YAxis tick={EJE} width={84} tickFormatter={(v) => formatoY(Number(v))} />
        <Tooltip {...TEMA_GRAFICO.tooltip} formatter={(v: unknown) => formatoY(Number(v))} />
        <Legend verticalAlign="top" height={28} wrapperStyle={TEMA_GRAFICO.leyenda} />
        {claves.map((c) => <Line key={c.clave} type="monotone" dataKey={c.clave} name={c.nombre} stroke={c.color} dot={false} strokeWidth={2} isAnimationActive={animado} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}
