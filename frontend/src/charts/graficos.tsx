import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer,
  Scatter, ScatterChart, Tooltip, XAxis, YAxis, Line, LineChart,
} from "recharts";
import { fmtDecimal, fmtNumero } from "../utils/formato";

// Gráficas con la identidad Graphite & Petroleum Blue (ronda 3, A7; revisión A7-R2, D8 definitiva).
// Cada color tiene un significado y coincide con los tokens --color-lg-serie-* de index.css: el
// histograma y el VaR en azul acero (barras al 60 %, VaR en línea continua), el ES en ámbar con trazo
// discontinuo. Todas las series tienen ≥ 3:1 sobre la tarjeta grafito (objetos gráficos, WCAG 1.4.11);
// lo comprueba tests/graficas.test.tsx.
export const COLORES = {
  primario: "#8faecc",        // azul acero: distribución de pérdidas (barras al 60 %)
  var: "#8faecc",             // azul acero, línea continua
  es: "#c6a36a",              // ámbar apagado, línea discontinua
  el: "#82a99c",              // verde petróleo: pérdida esperada
  incumplimiento: "#c18478",  // terracota: incumplimientos
  cola: "#b87980",            // rojo apagado: pérdidas extremas
  referencia: "#93a1b0",      // referencias teóricas
  observado: "#8faecc",
  esperado: "#93a1b0",
  serie: ["#8faecc", "#82a99c", "#c6a36a", "#c18478", "#83a58b", "#b87980"],
};

/** Estilo común de ejes, rejilla, rótulos y tooltip: discretos sobre superficies grafito. */
export const TEMA_GRAFICO = {
  textoEje: "#aab4c2",
  textoRotulo: "#aab4c2",
  rejilla: "#2c3a47",
  ejeLinea: "#344351",
  tooltip: {
    contentStyle: { backgroundColor: "#293744", border: "1px solid #3b4a59", borderRadius: 8, color: "#e5e9ef", boxShadow: "0 8px 24px -16px rgb(0 0 0 / 0.6)" },
    labelStyle: { color: "#e5e9ef" },
    itemStyle: { color: "#e5e9ef" },
  },
  leyenda: { color: "#aab4c2", fontSize: 12 },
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
      <Bar dataKey="escenarios" name="Escenarios" fill={COLORES.primario} fillOpacity={0.6} stroke="#202c38" strokeWidth={1} isAnimationActive={animado} />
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
