// Validación de entradas numéricas del formulario de simulación.
//
// Replica la política del backend (backend/app/validation/entradas.py), que es la autoridad final:
// 1. obligatorio; 2. longitud máxima; 3. literal decimal (sin NaN, Infinity, notación científica ni
// separadores de miles); 4. ≤ 15 cifras significativas (lo que un float64 representa sin redondeo);
// 5. finito; 6. dominio de la variable; 7. decimales máximos. Nunca se redondea ni se recorta un valor
// inválido para hacerlo válido: se muestra el error y se bloquea la ejecución.
//
// Los límites se cargan de GET /api/v1/limits; LIMITES_POR_DEFECTO es la copia usada hasta que llegan
// (o si la petición falla) y debe coincidir con backend/app/config.py (lo comprueba tests/validacion.test.ts
// leyendo ese archivo). Justificación de cada límite: docs/metodologia/limites.md.

import type { Limites, ReglaNumerica } from "../types/api";

export type ClaveVariable =
  | "escenarios" | "confianza" | "semilla" | "numero_creditos" | "xi" | "lam" | "gamma" | "delta";

const regla = (r: Partial<ReglaNumerica> & Pick<ReglaNumerica, "rango">): ReglaNumerica => ({
  minimo: null, maximo: null, min_inclusivo: true, max_inclusivo: true, decimales: null, entero: false,
  permitidos: null, ...r,
});

export const LIMITES_POR_DEFECTO: Limites = {
  digitos_significativos_max: 15,
  longitud_literal_max: 32,
  variables: {
    escenarios: regla({ minimo: 1000, maximo: 1_000_000, entero: true, rango: "[1000, 1000000]" }),
    confianza: regla({ permitidos: [0.95, 0.99, 0.995], rango: "uno de 0.95, 0.99, 0.995" }),
    semilla: regla({ minimo: 0, maximo: 4_294_967_295, entero: true, rango: "[0, 4294967295]" }),
    numero_creditos: regla({ minimo: 10, maximo: 1000, entero: true, rango: "[10, 1000]" }),
    xi: regla({ minimo: -20, maximo: 20, decimales: 6, rango: "[-20, 20]" }),
    lam: regla({ minimo: 0, maximo: 100, min_inclusivo: false, decimales: 6, rango: "(0, 100]" }),
    gamma: regla({ minimo: -10, maximo: 10, decimales: 6, rango: "[-10, 10]" }),
    delta: regla({ minimo: 0.05, maximo: 100, decimales: 6, rango: "[0.05, 100]" }),
  },
};

const NOMBRES: Record<ClaveVariable, string> = {
  escenarios: "El número de escenarios",
  confianza: "El nivel de confianza",
  semilla: "La semilla",
  numero_creditos: "El número de créditos",
  xi: "ξ",
  lam: "λ",
  gamma: "γ",
  delta: "δ",
};

const ENTERO = /^[+-]?\d+$/;
const DECIMAL = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;
const NO_FINITO = /^[+-]?(nan|inf|infinity)$/i;

/** Rango con coma decimal para los mensajes: «[0,05, 100]». */
const rangoLegible = (r: ReglaNumerica) => r.rango.replace(/(\d)\.(\d)/g, "$1,$2");

function cifrasSignificativas(texto: string): number {
  const digitos = texto.replace(/^[+-]/, "").replace(/[.,]/, "").replace(/^0+/, "").replace(/0+$/, "");
  return Math.max(1, digitos.length);
}

function decimales(texto: string): number {
  const [, fraccion = ""] = texto.split(/[.,]/);
  return fraccion.replace(/0+$/, "").length;
}

/** Devuelve el mensaje de error del campo o null si el texto es válido. */
export function validarCampo(texto: string, clave: ClaveVariable, limites: Limites = LIMITES_POR_DEFECTO): string | null {
  const r = limites.variables[clave] ?? LIMITES_POR_DEFECTO.variables[clave];
  const nombre = NOMBRES[clave];
  const t = texto.trim();
  if (t === "") return "Campo obligatorio.";
  if (t.length > limites.longitud_literal_max) return `El número es demasiado largo (más de ${limites.longitud_literal_max} caracteres).`;
  if (NO_FINITO.test(t)) return "No es un número válido: NaN e Infinity no se admiten.";
  if (/e/i.test(t)) return "Escriba el número sin notación científica.";
  if (r.entero) {
    if (!ENTERO.test(t)) return DECIMAL.test(t)
      ? `${nombre} debe ser un número entero (sin decimales ni separadores de miles).`
      : "No es un número válido.";
  } else if (!DECIMAL.test(t)) {
    return "No es un número válido.";
  }
  if (cifrasSignificativas(t) > limites.digitos_significativos_max) {
    return `Tiene más de ${limites.digitos_significativos_max} cifras significativas: la precisión de doble precisión no puede representarlo sin redondearlo.`;
  }
  const valor = aNumero(t);
  if (!Number.isFinite(valor)) return "Está fuera de los límites representables.";
  if (r.permitidos) {
    return r.permitidos.includes(valor) ? null : `${nombre} debe ser ${rangoLegible(r)}.`;
  }
  const bajo = r.minimo !== null && (valor < r.minimo || (!r.min_inclusivo && valor === r.minimo));
  const alto = r.maximo !== null && (valor > r.maximo || (!r.max_inclusivo && valor === r.maximo));
  if (bajo || alto) return `${nombre} debe estar en ${rangoLegible(r)}.`;
  if (r.decimales !== null && decimales(t) > r.decimales) return `${nombre} admite como máximo ${r.decimales} decimales.`;
  return null;
}

/** Texto ya validado → número. Acepta coma decimal; no redondea. */
export const aNumero = (texto: string) => Number(texto.trim().replace(",", "."));

// Formulario de simulación --------------------------------------------------------------------
export interface ValoresFormulario {
  carteraId: string;
  escenarios: string;
  confianza: string;
  semilla: string;
  xi: string;
  lam: string;
  gamma: string;
  delta: string;
}

export type CampoFormulario = Exclude<keyof ValoresFormulario, "carteraId">;
export const CAMPOS_NUMERICOS: CampoFormulario[] = ["escenarios", "confianza", "semilla", "xi", "lam", "gamma", "delta"];

export type ErroresFormulario = Partial<Record<keyof ValoresFormulario, string>>;

export function validarFormulario(v: ValoresFormulario, limites: Limites = LIMITES_POR_DEFECTO): ErroresFormulario {
  const errores: ErroresFormulario = {};
  if (!v.carteraId) errores.carteraId = "Seleccione una cartera.";
  for (const campo of CAMPOS_NUMERICOS) {
    const e = validarCampo(v[campo], campo, limites);
    if (e) errores[campo] = e;
  }
  return errores;
}

/** Configuración numérica para la API. Solo debe llamarse con un formulario sin errores. */
export function aConfiguracion(v: ValoresFormulario) {
  return {
    cartera_id: v.carteraId,
    escenarios: aNumero(v.escenarios),
    confianza: aNumero(v.confianza),
    semilla: aNumero(v.semilla),
    severidad: { xi: aNumero(v.xi), lam: aNumero(v.lam), gamma: aNumero(v.gamma), delta: aNumero(v.delta) },
  };
}

/** Configuración de la API → valores del formulario (texto). */
export function desdeConfiguracion(c: {
  cartera_id: string; escenarios: number; confianza: number; semilla: number;
  severidad: { xi: number; lam: number; gamma: number; delta: number };
}): ValoresFormulario {
  return {
    carteraId: c.cartera_id,
    escenarios: String(c.escenarios),
    confianza: String(c.confianza),
    semilla: String(c.semilla),
    xi: String(c.severidad.xi),
    lam: String(c.severidad.lam),
    gamma: String(c.severidad.gamma),
    delta: String(c.severidad.delta),
  };
}

/** Igualdad por valor numérico (p. ej. «0,5» y «0.5» son la misma configuración). */
export function mismosValores(a: ValoresFormulario, b: ValoresFormulario): boolean {
  if (a.carteraId !== b.carteraId) return false;
  return CAMPOS_NUMERICOS.every((k) => a[k].trim() === b[k].trim() || (a[k].trim() !== "" && aNumero(a[k]) === aNumero(b[k])));
}

/** Campo del formulario al que corresponde un error del backend («severidad.lam» → «lam»). */
export function campoDesdeBackend(campo: string): keyof ValoresFormulario | null {
  const limpio = campo.replace(/^configuracion\./, "").replace(/^severidad\./, "");
  if (limpio === "cartera_id") return "carteraId";
  return (CAMPOS_NUMERICOS as string[]).includes(limpio) ? (limpio as CampoFormulario) : null;
}
