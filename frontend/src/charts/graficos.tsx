import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis, Line, LineChart,
} from "recharts";
import { fmtDecimal, fmtNumero } from "../utils/formato";

// Tema oscuro Liquid Glass de las gráficas (ronda 3, A7). Colores del §8.5 del plan: coinciden con
// los tokens --color-lg-serie-* de index.css. Todas las series tienen ≥ 3:1 sobre el vidrio N1
// (objetos gráficos, WCAG 1.4.11); lo comprueba tests/graficas.test.tsx.
export const COLORES = {
  primario: "#818cf8",        // distribución de pérdidas
  var: "#f87171",
  es: "#fbbf24",
  el: "#2dd4bf",
  incumplimiento: "#c084fc",
  cola: "#fb7185",
  referencia: "#a9b4c8",      // referencias teóricas (trazo discontinuo)
  observado: "#818cf8",
  esperado: "#a9b4c8",
  serie: ["#818cf8", "#2dd4bf", "#fbbf24", "#f87171", "#c084fc", "#38bdf8"],
};

/** Estilo común de ejes, rejilla, rótulos y tooltip sobre vidrio oscuro. */
export const TEMA_GRAFICO = {
  textoEje: "#a9b4c8",
  textoRotulo: "#a9b4c8",
  rejilla: "rgb(255 255 255 / 0.06)",
  ejeLinea: "rgb(255 255 255 / 0.16)",
  tooltip: {
    contentStyle: { backgroundColor: "#161a22", border: "1px solid rgb(255 255 255 / 0.16)", borderRadius: 12, color: "#e8eef8" },
    labelStyle: { color: "#e8eef8" },
    itemStyle: { color: "#e8eef8" },
  },
  leyenda: { color: "#a9b4c8", fontSize: 12 },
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

/** Histograma de las pérdidas agregadas con líneas de VaR y ES sobre el intervalo que las contiene. */
export function HistogramaPerdidas({ aristas, cuentas, var: var_, es, animado = true }: {
  aristas: number[]; cuentas: number[]; var: number; es: number; animado?: boolean;
}) {
  const datos = cuentas.map((c, i) => ({
    centro: (aristas[i] + aristas[i + 1]) / 2,
    etiqueta: fmtNumero((aristas[i] + aristas[i + 1]) / 2),
    escenarios: c,
  }));
  const indiceDe = (v: number) => {
    const i = aristas.findIndex((a, k) => v >= a && v < aristas[k + 1]);
    return i >= 0 ? datos[i].etiqueta : datos[datos.length - 1].etiqueta;
  };
  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={datos} margin={{ top: 24, right: 24, bottom: 36, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={TEMA_GRAFICO.rejilla} vertical={false} />
        <XAxis dataKey="etiqueta" tick={{ ...EJE, fontSize: 10 }} interval="preserveStartEnd" minTickGap={24}
          label={{ value: "Pérdida agregada L (unidades monetarias)", position: "insideBottom", offset: -18, ...ROTULO }} />
        <YAxis tick={EJE} width={70} tickFormatter={(v) => fmtNumero(Number(v))}
          label={{ value: "Escenarios", angle: -90, position: "insideLeft", ...ROTULO }} />
        <Tooltip {...TEMA_GRAFICO.tooltip} formatter={(v: unknown) => fmtNumero(Number(v))} labelFormatter={(l) => `Centro del intervalo: ${l}`} />
        <Bar dataKey="escenarios" fill={COLORES.primario} radius={[2, 2, 0, 0]} isAnimationActive={animado} />
        <ReferenceLine x={indiceDe(var_)} stroke={COLORES.var} strokeWidth={2}
          label={{ value: `VaR ${fmtNumero(var_)}`, position: "top", fill: COLORES.var, fontSize: 12 }} />
        <ReferenceLine x={indiceDe(es)} stroke={COLORES.es} strokeWidth={2} strokeDasharray="6 4"
          label={{ value: `ES ${fmtNumero(es)}`, position: "insideTopRight", fill: COLORES.es, fontSize: 12 }} />
      </BarChart>
    </ResponsiveContainer>
  );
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
