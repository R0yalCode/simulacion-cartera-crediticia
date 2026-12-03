import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../src/services/api";
import type { ResultadosSimulacion, VerificacionPerdidaEsperada } from "../src/types/api";
import { ResultadosPage } from "../src/pages/ResultadosPage";
import { ComparacionPage } from "../src/pages/ComparacionPage";
import { fmtNumero } from "../src/utils/formato";

// La API y los gráficos se sustituyen: estas pruebas miran la lógica de la página,
// no el dibujo de Recharts en jsdom.
vi.mock("../src/services/api", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/services/api")>();
  return {
    ...real,
    api: { resultados: vi.fn(), verificacionPerdidaEsperada: vi.fn() },
  };
});

vi.mock("../src/charts/graficos", () => ({
  GraficoBarras: () => null,
  GraficoLineasNumericas: () => null,
  HistogramaPerdidas: () => null,
  COLORES: { primario: "#000", var: "#000", es: "#000", el: "#000", serie: ["#000", "#111"] },
}));

function crearSimulacion(overrides: Partial<ResultadosSimulacion> = {}, esSintetica = false): ResultadosSimulacion {
  const base: ResultadosSimulacion = {
    id: "sim-aaaaaaaa-1111",
    cartera_id: "cart-1",
    estado: "completada",
    progreso: 1,
    error: null,
    advertencia_calidad: null,
    configuracion: {
      escenarios: 10000,
      confianza: 0.99,
      semilla: 42,
      severidad: { xi: 0, lam: 1, gamma: 0, delta: 1 },
    },
    creado: "2026-12-03T12:00:00Z",
    actualizado: "2026-12-03T12:01:00Z",
    indicadores: null,
    resultado: {
      indicadores: {
        perdida_esperada: 1234.5,
        perdida_minima: 0,
        perdida_maxima: 9876.5,
        desviacion_estandar: 310.25,
        var: 5432.1,
        expected_shortfall: 6100.9,
        confianza: 0.99,
        ead_total: 100000,
        frecuencia_incumplimiento_media: 0.0123,
        pd_media: 0.012,
        incumplimientos_medios: 1.23,
      },
      escenarios: 10000,
      histograma: { aristas: [0, 1, 2], cuentas: [5, 5] },
      ecdf: { perdida: [0, 1], probabilidad_acumulada: [0.5, 1] },
      convergencia: {
        escenarios: [1000, 10000],
        perdida_esperada: [1200, 1234.5],
        var: [5000, 5432.1],
        expected_shortfall: [5800, 6100.9],
      },
      incumplimientos: {
        numero_incumplimientos: [0, 1, 2],
        escenarios: [7000, 2500, 500],
        media: 1.23,
        frecuencia_media: 0.0123,
        maximo: 2,
      },
      frecuencia_por_credito: [
        { identificador: "C-001", pd: 0.02, incumplimientos: 210, frecuencia: 0.021 },
      ],
      cartera: {
        id: "cart-1",
        nombre: "Cartera de prueba",
        origen: esSintetica ? "sintetica" : "real",
        es_sintetica: esSintetica,
        etiqueta: esSintetica ? "Datos sintéticos" : "Cartera cargada",
        numero_creditos: 100,
      },
      alfa_significancia: 0.05,
      tiempo_calculo_s: 1.5,
    },
  };
  return { ...base, ...overrides };
}

const verificacionOk: VerificacionPerdidaEsperada = {
  perdida_esperada_mc: 1234.5,
  perdida_esperada_teorica: 1230.0,
  diferencia: 4.5,
  tolerancia: 20.0,
  media_lgd_referencia: 0.5012,
  muestra_referencia_lgd: 1000000,
  supuesto: "Incumplimiento y LGD independientes.",
  aprobado: true,
};

function paginaResultados(id = "sim-aaaaaaaa-1111") {
  return (
    <MemoryRouter initialEntries={[`/resultados/${id}`]}>
      <Routes>
        <Route path="/resultados/:id" element={<ResultadosPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function paginaComparacion(url: string) {
  return (
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/comparacion" element={<ComparacionPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ResultadosPage: carga y estados", () => {
  it("muestra el estado de carga mientras el backend calcula", () => {
    vi.mocked(api.resultados).mockReturnValue(new Promise(() => {}));
    vi.mocked(api.verificacionPerdidaEsperada).mockReturnValue(new Promise(() => {}));
    render(paginaResultados());
    expect(screen.getByText(/Cargando resultados calculados por el backend/)).toBeInTheDocument();
  });

  it("muestra los indicadores principales con formato español", async () => {
    vi.mocked(api.resultados).mockResolvedValue(crearSimulacion());
    vi.mocked(api.verificacionPerdidaEsperada).mockResolvedValue(verificacionOk);
    render(paginaResultados());
    expect(await screen.findByRole("heading", { name: "Resultados de la simulación" })).toBeInTheDocument();
    expect(screen.getByText(fmtNumero(5432.1))).toBeInTheDocument();
    expect(screen.getByText(fmtNumero(6100.9))).toBeInTheDocument();
    expect(screen.getByText("Cartera de prueba")).toBeInTheDocument();
  });

  it("muestra un 409 como resultados aún no disponibles, con enlace al historial", async () => {
    vi.mocked(api.resultados).mockRejectedValue(
      new ApiError(409, { codigo: "no_completada", mensaje: "En curso" }),
    );
    vi.mocked(api.verificacionPerdidaEsperada).mockRejectedValue(new Error("sin verificación"));
    render(paginaResultados());
    expect(await screen.findByText("Resultados aún no disponibles")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir al historial" })).toHaveAttribute("href", "/historial");
  });

  it("muestra otros errores con el mensaje recibido", async () => {
    vi.mocked(api.resultados).mockRejectedValue(new Error("Fallo de red simulado"));
    vi.mocked(api.verificacionPerdidaEsperada).mockRejectedValue(new Error("x"));
    render(paginaResultados());
    expect(await screen.findByText("No se pudieron cargar los resultados")).toBeInTheDocument();
    expect(screen.getByText(/Fallo de red simulado/)).toBeInTheDocument();
  });
});

describe("ResultadosPage: verificación y avisos", () => {
  it("indica que la E[L] está dentro de tolerancia cuando la verificación aprueba", async () => {
    vi.mocked(api.resultados).mockResolvedValue(crearSimulacion());
    vi.mocked(api.verificacionPerdidaEsperada).mockResolvedValue(verificacionOk);
    render(paginaResultados());
    expect(await screen.findByText("Dentro de la tolerancia")).toBeInTheDocument();
  });

  it("indica que la E[L] está fuera de tolerancia cuando la verificación no aprueba", async () => {
    vi.mocked(api.resultados).mockResolvedValue(crearSimulacion());
    vi.mocked(api.verificacionPerdidaEsperada).mockResolvedValue({ ...verificacionOk, aprobado: false });
    render(paginaResultados());
    expect(await screen.findByText("Fuera de la tolerancia")).toBeInTheDocument();
  });

  it("explica que la verificación no está disponible si el endpoint falla", async () => {
    vi.mocked(api.resultados).mockResolvedValue(crearSimulacion());
    vi.mocked(api.verificacionPerdidaEsperada).mockRejectedValue(new Error("no disponible"));
    render(paginaResultados());
    expect(await screen.findByText("La verificación no está disponible para esta simulación.")).toBeInTheDocument();
  });

  it("muestra el aviso de datos sintéticos cuando la cartera lo es", async () => {
    vi.mocked(api.resultados).mockResolvedValue(crearSimulacion({}, true));
    vi.mocked(api.verificacionPerdidaEsperada).mockResolvedValue(verificacionOk);
    render(paginaResultados());
    expect(await screen.findByText(/Datos sintéticos, no reales/)).toBeInTheDocument();
  });

  it("avisa de la advertencia de calidad del generador cuando la ejecución la tiene", async () => {
    const conAdvertencia = crearSimulacion({
      advertencia_calidad: {
        mensaje: "Generador rechazado",
        pruebas_rechazadas: ["chi2", "ljung_box"],
        validacion: {
          semilla: 42, muestra: 1000, alfa: 0.05, correccion_multiple: "holm",
          pruebas: [], aprobado: false, pruebas_rechazadas: ["chi2", "ljung_box"],
        },
      },
    });
    vi.mocked(api.resultados).mockResolvedValue(conAdvertencia);
    vi.mocked(api.verificacionPerdidaEsperada).mockResolvedValue(verificacionOk);
    render(paginaResultados());
    expect(
      await screen.findByText("Ejecutada con advertencia de calidad del generador"),
    ).toBeInTheDocument();
    expect(screen.getByText(/chi2, ljung_box/)).toBeInTheDocument();
  });
});

describe("ComparacionPage", () => {
  it("indica que no hay ejecuciones cuando no se pasan identificadores", async () => {
    render(paginaComparacion("/comparacion"));
    expect(await screen.findByText("No hay ejecuciones para comparar")).toBeInTheDocument();
  });

  it("muestra el estado de carga mientras llegan las ejecuciones", () => {
    vi.mocked(api.resultados).mockReturnValue(new Promise(() => {}));
    render(paginaComparacion("/comparacion?ids=a,b"));
    expect(screen.getByText("Cargando ejecuciones…")).toBeInTheDocument();
  });

  it("muestra las ejecuciones que sí cargaron y reporta las que fallaron", async () => {
    vi.mocked(api.resultados).mockImplementation(async (id: string) => {
      if (id === "fallida") throw new Error("no encontrada");
      return crearSimulacion({ id, configuracion: { ...crearSimulacion().configuracion, semilla: id === "a" ? 1 : 2 } });
    });
    render(paginaComparacion("/comparacion?ids=a,fallida"));
    expect(await screen.findByText("Algunas ejecuciones no se pudieron cargar")).toBeInTheDocument();
    expect(screen.getByText(/no encontrada/)).toBeInTheDocument();
    expect(screen.getByText("Indicadores lado a lado")).toBeInTheDocument();
  });

  it("avisa de semillas repetidas y de comparación mixta real frente a sintética", async () => {
    vi.mocked(api.resultados).mockImplementation(async (id: string) =>
      crearSimulacion({ id }, id === "sintetica"),
    );
    render(paginaComparacion("/comparacion?ids=real,sintetica"));
    expect(await screen.findByText("Comparación mixta")).toBeInTheDocument();
    expect(screen.getByText("Semillas repetidas")).toBeInTheDocument();
  });

  it("no avisa de semillas repetidas cuando cada ejecución usa una semilla distinta", async () => {
    vi.mocked(api.resultados).mockImplementation(async (id: string) =>
      crearSimulacion({ id, configuracion: { ...crearSimulacion().configuracion, semilla: id === "a" ? 1 : 2 } }),
    );
    render(paginaComparacion("/comparacion?ids=a,b"));
    expect(await screen.findByText("Indicadores lado a lado")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Semillas repetidas")).toBeNull());
  });
});
