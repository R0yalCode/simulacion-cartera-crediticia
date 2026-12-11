import type {
  Cartera,
  ConfiguracionCorrida,
  CreditosPagina,
  EscenarioBase,
  EscenarioPersonalizado,
  Limites,
  PreparacionEscenario,
  ErrorApi,
  Modelos,
  ProgresoSimulacion,
  ResultadosSimulacion,
  Severidad,
  Simulacion,
  ValidacionGenerador,
  VerificacionPerdidaEsperada,
} from "../types/api";

const BASE = "/api/v1";

export class ApiError extends Error {
  readonly status: number;
  readonly payload: ErrorApi;

  constructor(status: number, payload: ErrorApi) {
    super(payload.mensaje);
    this.status = status;
    this.payload = payload;
  }
}

async function peticion<T>(ruta: string, init?: RequestInit): Promise<T> {
  const respuesta = await fetch(BASE + ruta, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const payload: ErrorApi = cuerpo ?? { codigo: "error_red", mensaje: `Error HTTP ${respuesta.status}` };
    throw new ApiError(respuesta.status, payload);
  }
  return cuerpo as T;
}

const json = (cuerpo: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(cuerpo) });

export const api = {
  salud: () => peticion<{ estado: string }>("/health"),
  listarCarteras: () => peticion<Cartera[]>("/portfolios"),
  obtenerCartera: (id: string) => peticion<Cartera>(`/portfolios/${id}`),
  creditos: (id: string, desplazamiento = 0, limite = 50) =>
    peticion<CreditosPagina>(`/portfolios/${id}/credits?desplazamiento=${desplazamiento}&limite=${limite}`),
  cargarCsv: (nombre: string, contenido_csv: string) =>
    peticion<Cartera>("/portfolios", json({ nombre, contenido_csv })),
  crearSintetica: (numero_creditos: number, semilla: number) =>
    peticion<Cartera>("/portfolios/sintetica", json({ numero_creditos, semilla })),

  listarSimulaciones: () => peticion<Simulacion[]>("/simulations"),
  obtenerSimulacion: (id: string) => peticion<Simulacion>(`/simulations/${id}`),
  resultados: (id: string) => peticion<ResultadosSimulacion>(`/simulations/${id}/results`),
  verificacionPerdidaEsperada: (id: string) =>
    peticion<VerificacionPerdidaEsperada>(`/simulations/${id}/expected-loss-check`),
  iniciarSimulacion: (cuerpo: {
    cartera_id: string;
    escenarios: number;
    confianza: number;
    semilla: number;
    severidad: Severidad;
    aceptar_advertencia_calidad: boolean;
  }) => peticion<Simulacion>("/simulations", json(cuerpo)),

  // Seguimiento en vivo y cancelación (ronda 3, B4; los endpoints los implementan B2 y B3).
  progreso: (id: string) => peticion<ProgresoSimulacion>(`/simulations/${id}/progress`),
  cancelar: (id: string) => peticion<Simulacion>(`/simulations/${id}/cancel`, { method: "POST" }),
  urlStream: (id: string) => `${BASE}/simulations/${encodeURIComponent(id)}/stream`,

  // Escenarios: el backend define los escenarios base y construye sus carteras (no hay datos locales).
  listarEscenarios: () => peticion<EscenarioBase[]>("/scenarios"),
  prepararEscenario: (id: string) =>
    peticion<PreparacionEscenario>(`/scenarios/${encodeURIComponent(id)}/prepare`, { method: "POST" }),
  listarPersonalizados: () => peticion<EscenarioPersonalizado[]>("/scenarios/custom"),
  guardarPersonalizado: (nombre: string, descripcion: string, configuracion: ConfiguracionCorrida) =>
    peticion<EscenarioPersonalizado>("/scenarios/custom", json({ nombre, descripcion, configuracion })),
  eliminarPersonalizado: async (id: string) => {
    const r = await fetch(`${BASE}/scenarios/custom/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!r.ok) {
      const cuerpo = await r.json().catch(() => null);
      throw new ApiError(r.status, cuerpo ?? { codigo: "error_red", mensaje: `Error HTTP ${r.status}` });
    }
  },
  limites: () => peticion<Limites>("/limits"),

  modelos: () => peticion<Modelos>("/models"),
  validar: (semilla: number, muestra: number) =>
    peticion<ValidacionGenerador>("/validation", json({ semilla, muestra })),
};
