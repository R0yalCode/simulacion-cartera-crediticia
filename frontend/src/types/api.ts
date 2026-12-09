// Contratos de la API v1 del backend. El frontend no calcula ningún indicador de riesgo.

export interface Cartera {
  id: string;
  nombre: string;
  origen: "real" | "sintetica";
  es_sintetica: boolean;
  etiqueta: string;
  numero_creditos: number;
  ead_total: number;
  pd_media_ponderada_ead: number;
  pd_media: number;
  rho_media: number;
}

export interface Credito {
  identificador: string;
  ead: number;
  pd: number;
  rho: number;
}

export interface CreditosPagina {
  total: number;
  desplazamiento: number;
  limite: number;
  creditos: Credito[];
}

export interface Severidad {
  xi: number;
  lam: number;
  gamma: number;
  delta: number;
}

export type EstadoSimulacion = "en_cola" | "ejecutando" | "completada" | "fallida";

export interface Indicadores {
  perdida_esperada: number;
  perdida_minima: number;
  perdida_maxima: number;
  desviacion_estandar: number;
  var: number;
  expected_shortfall: number;
  confianza: number;
  ead_total: number;
  frecuencia_incumplimiento_media: number;
  pd_media: number;
  incumplimientos_medios: number;
}

export interface PruebaValidacion {
  nombre: string;
  propiedad: string;
  hipotesis_nula: string;
  hipotesis_alternativa: string;
  estadistico_nombre: string;
  estadistico: number;
  grados_libertad: number | null;
  p_valor: number;
  alfa: number;
  p_ajustado: number | null;
  rechaza: boolean;
  interpretacion: string;
  datos: {
    intervalos?: string[];
    observadas?: number[];
    esperadas?: number[];
    x?: number[];
    ecdf?: number[];
    cdf_teorica?: number[];
    rezagos?: number[];
    autocorrelacion?: number[];
    banda?: number;
  };
}

export interface ValidacionGenerador {
  id?: string;
  semilla: number;
  muestra: number;
  alfa: number;
  correccion_multiple: string;
  pruebas: PruebaValidacion[];
  aprobado: boolean;
  pruebas_rechazadas: string[];
}

export interface AdvertenciaCalidad {
  mensaje: string;
  pruebas_rechazadas: string[];
  validacion: ValidacionGenerador;
}

export interface ConfiguracionSimulacion {
  escenarios: number;
  confianza: number;
  semilla: number;
  severidad: Severidad;
  cartera_nombre?: string;
  origen?: "real" | "sintetica";
}

export interface Simulacion {
  id: string;
  cartera_id: string;
  estado: EstadoSimulacion;
  progreso: number;
  error: string | null;
  advertencia_calidad: AdvertenciaCalidad | null;
  configuracion: ConfiguracionSimulacion;
  creado: string;
  actualizado: string;
  indicadores: Indicadores | null;
}

export interface Resultado {
  indicadores: Indicadores & { ead_total: number };
  escenarios: number;
  histograma: { aristas: number[]; cuentas: number[] };
  ecdf: { perdida: number[]; probabilidad_acumulada: number[] };
  convergencia: {
    escenarios: number[];
    perdida_esperada: number[];
    var: number[];
    expected_shortfall: number[];
  };
  incumplimientos: {
    numero_incumplimientos: number[];
    escenarios: number[];
    media: number;
    frecuencia_media: number;
    maximo: number;
  };
  frecuencia_por_credito: {
    identificador: string;
    pd: number;
    incumplimientos: number;
    frecuencia: number;
  }[];
  cartera: {
    id: string;
    nombre: string;
    origen: "real" | "sintetica";
    es_sintetica: boolean;
    etiqueta: string;
    numero_creditos: number;
  };
  alfa_significancia: number;
  tiempo_calculo_s?: number;
}

export interface ResultadosSimulacion extends Simulacion {
  resultado: Resultado;
}

export interface VerificacionPerdidaEsperada {
  perdida_esperada_mc: number;
  perdida_esperada_teorica: number;
  diferencia: number;
  tolerancia: number;
  media_lgd_referencia: number;
  muestra_referencia_lgd: number;
  supuesto: string;
  aprobado: boolean;
}

export interface ErrorApi {
  codigo: string;
  mensaje: string;
  detalles?: unknown;
  errores?: { fila: number; campo: string; mensaje: string }[];
}

export interface ModeloDescripcion {
  id: string;
  nombre: string;
  formula: string;
  parametros: Record<string, string | number>;
  /** Fórmula en LaTeX (KaTeX); el backend es la fuente de verdad de los modelos implementados. */
  formula_latex: string;
  /** Etapa de la cadena de cálculo: 1 Generación … 7 Medición. */
  etapa: { numero: number; nombre: string };
  /** «calculo»: paso que ejecuta el motor; «explicativa»: fórmula que explica el modelo sin usarse en el cálculo. */
  uso: "calculo" | "explicativa";
  /** Ids de los modelos a los que alimenta este. */
  relaciones: string[];
}

export interface Modelos {
  parametros_por_defecto: {
    confianza: number;
    semilla: number;
    alfa_significancia: number;
    severidad_johnson_su: Severidad & { nota: string };
  };
  modelos: ModeloDescripcion[];
  supuestos: string[];
}
