// Textos explicativos de los modelos, indexados por el `id` que publica el backend en /models.
// El backend es la fuente de verdad de qué modelos están implementados: aquí solo se explican.
// Contenido verificado contra backend/app (generators, domain/modelo.py, simulation, risk).

export interface ContenidoModelo {
  /** Explicación breve de qué hace el modelo. */
  explicacion: string;
  /** Por qué importa en el cálculo del riesgo. */
  importancia: string;
  /** Aviso que debe mostrarse junto al modelo, si lo hay. */
  aviso?: string;
}

export const CONTENIDO_MODELOS: Record<string, ContenidoModelo> = {
  lcg: {
    explicacion:
      "Genera enteros pseudoaleatorios deterministas a partir de una semilla y los convierte en uniformes " +
      "estrictamente dentro de (0, 1). Tiene periodo completo 2^32 (teorema de Hull–Dobell): recorre todos los " +
      "estados antes de repetirse.",
    importancia:
      "Es la única fuente de aleatoriedad del sistema: la misma semilla y configuración reproducen exactamente la " +
      "simulación. Una simulación consume N·(1+2n) uniformes y se rechaza si supera el periodo. Un periodo " +
      "completo no demuestra independencia estadística; su calidad se evalúa con las pruebas χ², KS y Ljung–Box.",
  },
  normal: {
    explicacion:
      "Si U es uniforme en (0, 1), Φ⁻¹(U) tiene distribución normal estándar. Es el único método que usa el motor " +
      "para obtener variables normales.",
    importancia:
      "Produce el factor sistemático Z, los términos idiosincráticos ε_i y las normales de severidad Z_LGD de cada " +
      "crédito y escenario.",
  },
  incumplimiento: {
    explicacion:
      "Todos los créditos comparten el factor sistemático Z (la «economía»). Cuando Z es bajo, aumentan a la vez " +
      "los incumplimientos de toda la cartera. ρ_i mide cuánto depende cada crédito de ese factor, y la " +
      "probabilidad marginal de incumplimiento sigue siendo P(D_i = 1) = PD_i.",
    importancia:
      "Introduce la dependencia entre créditos que engorda la cola de pérdidas; sin ella el VaR se subestimaría.",
  },
  probabilidad_condicional: {
    explicacion:
      "Probabilidad de que el crédito i incumpla si el factor sistemático vale z. Explica el efecto de la " +
      "economía sobre cada crédito.",
    importancia:
      "Es una fórmula explicativa: el motor no la usa como paso del cálculo, porque simula directamente la " +
      "variable latente X_i.",
  },
  johnson_su: {
    explicacion:
      "Y sigue una distribución Johnson SU (forma flexible, con asimetría y colas); la función logística la lleva " +
      "al intervalo (0, 1), que es el rango de una LGD. La LGD resultante sigue una logit-Johnson SU.",
    importancia: "Determina qué fracción de la exposición se pierde cuando un crédito incumple.",
    aviso: "Los parámetros por defecto (ξ = 0, λ = 1, γ = 0, δ = 1) no están calibrados: son valores de arranque.",
  },
  perdida: {
    explicacion:
      "Un crédito pierde su exposición multiplicada por la severidad solo si incumple; la pérdida de la cartera en " +
      "cada escenario es la suma. La EAD es determinista.",
    importancia:
      "Es la variable cuya distribución se estima con N escenarios. Su media se verifica frente a " +
      "E[L] = Σ EAD_i·PD_i·E[LGD].",
  },
  var: {
    explicacion:
      "Se ordenan las N pérdidas simuladas y se toma la que ocupa la posición ⌈αN⌉. Con α = 99 %, es la pérdida " +
      "que solo se supera en el 1 % de los escenarios. Siempre es un valor observado, también con empates.",
    importancia: "Es la medida de riesgo de referencia: un umbral de pérdida para el nivel de confianza elegido.",
  },
  es: {
    explicacion:
      "Pérdida media en el peor (1 − α) de los escenarios, con el estimador de Rockafellar–Uryasev. Equivale a " +
      "promediar la función cuantil empírica entre α y 1, de modo que reparte bien el peso cuando hay empates en " +
      "el VaR o cuando αN no es entero. Siempre cumple ES ≥ VaR.",
    importancia: "Mide la severidad de la cola, que el VaR ignora; es una medida de riesgo coherente.",
  },
};
