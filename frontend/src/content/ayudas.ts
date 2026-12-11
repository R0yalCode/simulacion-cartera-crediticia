// Ayudas contextuales de los parámetros de la simulación (ronda 3, B15). Las usa el formulario (B9)
// junto a cada campo, con descripción accesible. Rangos verificados contra el backend:
// config.py (escenarios, semilla, límites de Johnson SU) y validation/entradas.py (EAD, PD, ρ).

export interface Ayuda {
  /** Título corto del parámetro. */
  titulo: string;
  /** Explicación breve: qué es, rango válido y efecto en los resultados. */
  texto: string;
}

export type CampoAyuda =
  | "cartera" | "escenarios" | "confianza" | "semilla" | "pd" | "rho" | "ead" | "xi" | "lam" | "gamma" | "delta";

const NO_CALIBRADO = "Los valores por defecto (ξ = 0, λ = 1, γ = 0, δ = 1) no están calibrados: son valores de arranque.";

export const AYUDAS: Record<CampoAyuda, Ayuda> = {
  cartera: {
    titulo: "Cartera",
    texto: "Conjunto de créditos que se simula: cada uno con su exposición (EAD), probabilidad de incumplimiento (PD) y correlación (ρ). Las carteras sintéticas tienen valores arbitrarios y solo sirven para pruebas.",
  },
  escenarios: {
    titulo: "Número de escenarios (N)",
    texto: "Cantidad de escenarios Monte Carlo, entre 1 000 y 1 000 000. Más escenarios dan estimaciones más estables a cambio de más tiempo. Cada simulación consume N·(1+2n) números del generador y no puede superar su periodo, 2^32: con n créditos, el máximo es ⌊2^32/(1+2n)⌋ escenarios.",
  },
  confianza: {
    titulo: "Nivel de confianza (α)",
    texto: "Probabilidad con la que se calcula el VaR: 95 %, 99 % o 99,5 %. Con α = 99 %, el VaR es la pérdida que solo se supera en el 1 % de los escenarios, y el ES es la pérdida media de ese 1 % peor.",
  },
  semilla: {
    titulo: "Semilla",
    texto: "Valor inicial del generador congruencial lineal, entre 0 y 4 294 967 295 (2^32 − 1). La misma semilla con la misma configuración reproduce exactamente los mismos resultados.",
  },
  pd: {
    titulo: "Probabilidad de incumplimiento (PD)",
    texto: "Probabilidad de que el crédito incumpla en el horizonte considerado. Debe estar estrictamente entre 0 y 1, con un máximo de 8 decimales. En el modelo, el crédito incumple cuando su variable latente queda por debajo de Φ⁻¹(PD).",
  },
  rho: {
    titulo: "Correlación con el factor sistemático (ρ)",
    texto: "Peso del factor común (la «economía») en la variable latente del crédito, en el intervalo [0, 1), con un máximo de 6 decimales. Con ρ más alto los incumplimientos se agrupan en los mismos escenarios y la cola de pérdidas se engorda, aunque la pérdida esperada no cambie.",
  },
  ead: {
    titulo: "Exposición en el incumplimiento (EAD)",
    texto: "Importe expuesto si el crédito incumple, en unidades monetarias. Debe ser positiva, como máximo 10 000 000 000 y con 2 decimales; se trata como determinista: la pérdida del crédito es EAD × LGD cuando incumple.",
  },
  xi: {
    titulo: "ξ · localización (Johnson SU)",
    texto: `Desplaza la variable Y de la severidad antes de la transformación logística; valores mayores aumentan la LGD media. Rango operativo [−20, 20]. ${NO_CALIBRADO}`,
  },
  lam: {
    titulo: "λ · escala (Johnson SU)",
    texto: `Escala de la variable Y; debe ser mayor que 0. Valores mayores dispersan más la LGD entre 0 y 1. Rango operativo (0, 100]. ${NO_CALIBRADO}`,
  },
  gamma: {
    titulo: "γ · forma (Johnson SU)",
    texto: `Controla la asimetría de la severidad. Rango operativo [−10, 10]. ${NO_CALIBRADO}`,
  },
  delta: {
    titulo: "δ · forma (Johnson SU)",
    texto: `Controla el peso de las colas de la severidad; debe ser mayor que 0. Valores menores dan colas más pesadas. Rango operativo [0,05, 100]: con valores menores sinh desbordaría. ${NO_CALIBRADO}`,
  },
};
