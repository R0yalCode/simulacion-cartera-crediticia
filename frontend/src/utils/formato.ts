const numero = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });
const decimal = (d: number) => new Intl.NumberFormat("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });

export const fmtNumero = (v: number) => numero.format(v);
export const fmtDecimal = (v: number, d = 2) => decimal(d).format(v);
export const fmtPorcentaje = (v: number, d = 2) => `${decimal(d).format(v * 100)} %`;

/** Valor p: se muestra con precisión suficiente y sin forzar un "0" engañoso. */
export const fmtP = (v: number) => (v < 0.0001 ? "< 0,0001" : decimal(4).format(v));

export const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });

export const etiquetaEstado = (estado: string) =>
  ({ en_cola: "En cola", ejecutando: "Ejecutando", completada: "Completada", fallida: "Fallida", cancelada: "Cancelada" } as Record<string, string>)[estado] ?? estado;

export const CONFIANZA_OPCIONES = [0.95, 0.99, 0.995];
