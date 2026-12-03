import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis, Line, LineChart,
} from "recharts";
import { fmtDecimal, fmtNumero } from "../utils/formato";

export const COLORES = {
  primario: "#4f46e5",
  var: "#e11d48",
  es: "#f59e0b",
  el: "#0d9488",
  observado: "#4f46e5",
  esperado: "#94a3b8",
  serie: ["#4f46e5", "#0d9488", "#f59e0b", "#e11d48", "#7c3aed", "#0284c7"],
};

const EJE = { fontSize: 12, fill: "#64748b" };

/** Serie numérica dibujada como línea conectada (sin marcadores). */
function SerieLinea({ puntos, color, nombre, trazo }: {
  puntos: { x: number; y: number }[]; color: string; nombre: string; trazo?: string;
}) {
  return (
    <Scatter name={nombre} data={puntos} line={{ stroke: color, strokeWidth: 2, strokeDasharray: trazo }} shape={() => <g />} fill={color} />
  );
}

export function GraficoLineasNumericas({ series, ejeX, ejeY, lineasVertical = [], alto = 300, formatoX = (v: number) => fmtNumero(v), formatoY = (v: number) => fmtNumero(v) }: {
  series: { nombre: string; color: string; puntos: { x: number; y: number }[]; trazo?: string }[];
  ejeX: string;
  ejeY: string;
  lineasVertical?: { valor: number; etiqueta: string; color: string }[];
  alto?: number;
  formatoX?: (v: number) => string;
  formatoY?: (v: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <ScatterChart margin={{ top: 16, right: 24, bottom: 36, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis type="number" dataKey="x" tick={EJE} tickFormatter={(v) => formatoX(Number(v))}
          label={{ value: ejeX, position: "insideBottom", offset: -18, fontSize: 12, fill: "#475569" }} allowDataOverflow />
        <YAxis type="number" dataKey="y" tick={EJE} tickFormatter={(v) => formatoY(Number(v))} width={84}
          label={{ value: ejeY, angle: -90, position: "insideLeft", fontSize: 12, fill: "#475569" }} />
        <Tooltip formatter={(v: unknown) => formatoY(Number(v))} />
        <Legend verticalAlign="top" height={28} />
        {series.map((s) => (
          <SerieLinea key={s.nombre} puntos={s.puntos} color={s.color} nombre={s.nombre} trazo={s.trazo} />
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
export function HistogramaPerdidas({ aristas, cuentas, var: var_, es }: {
  aristas: number[]; cuentas: number[]; var: number; es: number;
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
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="etiqueta" tick={{ ...EJE, fontSize: 10 }} interval="preserveStartEnd" minTickGap={24}
          label={{ value: "Pérdida agregada L (unidades monetarias)", position: "insideBottom", offset: -18, fontSize: 12, fill: "#475569" }} />
        <YAxis tick={EJE} width={70} tickFormatter={(v) => fmtNumero(Number(v))}
          label={{ value: "Escenarios", angle: -90, position: "insideLeft", fontSize: 12, fill: "#475569" }} />
        <Tooltip formatter={(v: unknown) => fmtNumero(Number(v))} labelFormatter={(l) => `Centro del intervalo: ${l}`} />
        <Bar dataKey="escenarios" fill={COLORES.primario} radius={[2, 2, 0, 0]} />
        <ReferenceLine x={indiceDe(var_)} stroke={COLORES.var} strokeWidth={2}
          label={{ value: `VaR ${fmtNumero(var_)}`, position: "top", fill: COLORES.var, fontSize: 12 }} />
        <ReferenceLine x={indiceDe(es)} stroke={COLORES.es} strokeWidth={2} strokeDasharray="6 4"
          label={{ value: `ES ${fmtNumero(es)}`, position: "insideTopRight", fill: COLORES.es, fontSize: 12 }} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GraficoBarras({ datos, claves, ejeX, alto = 260, lineasHorizontales = [], formatoY = (v: number) => fmtDecimal(v, 2) }: {
  datos: Record<string, string | number>[];
  claves: { clave: string; nombre: string; color: string }[];
  ejeX: string;
  formatoY?: (v: number) => string;
  alto?: number;
  lineasHorizontales?: { valor: number; etiqueta: string; color: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart data={datos} margin={{ top: 16, right: 24, bottom: 36, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="x" tick={{ ...EJE, fontSize: 10 }} interval="preserveStartEnd" minTickGap={16}
          label={{ value: ejeX, position: "insideBottom", offset: -18, fontSize: 12, fill: "#475569" }} />
        <YAxis tick={EJE} width={72} tickFormatter={(v) => formatoY(Number(v))} />
        <Tooltip />
        <Legend verticalAlign="top" height={28} />
        {claves.map((c) => <Bar key={c.clave} dataKey={c.clave} name={c.nombre} fill={c.color} />)}
        {lineasHorizontales.map((l) => (
          <ReferenceLine key={l.etiqueta} y={l.valor} stroke={l.color} strokeDasharray="4 4"
            label={{ value: l.etiqueta, position: "right", fill: l.color, fontSize: 11 }} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GraficoLineasCategoricas({ datos, claves, ejeX, alto = 260, formatoY = (v: number) => fmtNumero(v) }: {
  datos: Record<string, string | number>[];
  claves: { clave: string; nombre: string; color: string }[];
  ejeX: string;
  alto?: number;
  formatoY?: (v: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <LineChart data={datos} margin={{ top: 16, right: 24, bottom: 36, left: 16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="x" tick={EJE} label={{ value: ejeX, position: "insideBottom", offset: -18, fontSize: 12, fill: "#475569" }} />
        <YAxis tick={EJE} width={84} tickFormatter={(v) => formatoY(Number(v))} />
        <Tooltip formatter={(v: unknown) => formatoY(Number(v))} />
        <Legend verticalAlign="top" height={28} />
        {claves.map((c) => <Line key={c.clave} type="monotone" dataKey={c.clave} name={c.nombre} stroke={c.color} dot={false} strokeWidth={2} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}
