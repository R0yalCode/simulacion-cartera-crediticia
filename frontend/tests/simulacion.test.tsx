import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../src/services/api";
import type { Cartera, Simulacion } from "../src/types/api";
import { SimulacionPage } from "../src/pages/SimulacionPage";

// Caracterización de la SimulacionPage de main 9ff375b (ronda 3, A3): fija el comportamiento actual
// (envío, 409 de duplicada y de calidad, progreso, errores) antes del rediseño del ciclo B.

vi.mock("../src/services/api", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/services/api")>();
  return {
    ...real,
    api: {
      listarCarteras: vi.fn(), iniciarSimulacion: vi.fn(), obtenerSimulacion: vi.fn(),
      // Escenarios y límites (añadidos con la sección «Escenarios de simulación»).
      listarEscenarios: vi.fn(), listarPersonalizados: vi.fn(), limites: vi.fn(),
    },
  };
});

const mockApi = api as unknown as {
  listarCarteras: ReturnType<typeof vi.fn>;
  iniciarSimulacion: ReturnType<typeof vi.fn>;
  obtenerSimulacion: ReturnType<typeof vi.fn>;
  listarEscenarios: ReturnType<typeof vi.fn>;
  listarPersonalizados: ReturnType<typeof vi.fn>;
  limites: ReturnType<typeof vi.fn>;
};

const CARTERA: Cartera = {
  id: "cart-1", nombre: "Cartera de prueba", origen: "sintetica", es_sintetica: true,
  etiqueta: "SINTÉTICA – solo pruebas", numero_creditos: 200, ead_total: 5_000_000,
  pd_media_ponderada_ead: 0.027, pd_media: 0.0274, rho_media: 0.15,
};

function simulacion(estado: Simulacion["estado"], progreso: number, extra: Partial<Simulacion> = {}): Simulacion {
  return {
    id: "sim-12345678-abcd", cartera_id: "cart-1", estado, progreso, error: null, advertencia_calidad: null,
    configuracion: { escenarios: 100000, confianza: 0.99, semilla: 123456789, severidad: { xi: 0, lam: 1, gamma: 0, delta: 1 } },
    creado: "2026-12-08T12:00:00Z", actualizado: "2026-12-08T12:00:01Z", indicadores: null, ...extra,
  };
}

function montar() {
  return render(
    <MemoryRouter initialEntries={["/simulacion"]}>
      <Routes>
        <Route path="/simulacion" element={<SimulacionPage />} />
        <Route path="/resultados/:id" element={<p>Página de resultados</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const ejecutar = () => fireEvent.click(screen.getByRole("button", { name: "Ejecutar simulación" }));

describe("SimulacionPage (caracterización de main 9ff375b)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockApi.listarCarteras.mockResolvedValue([CARTERA]);
    mockApi.listarEscenarios.mockResolvedValue([]);
    mockApi.listarPersonalizados.mockResolvedValue([]);
    mockApi.limites.mockRejectedValue(new Error("sin conexión"));  // usa los límites locales
  });

  it("selecciona la primera cartera y envía la configuración por defecto", async () => {
    mockApi.iniciarSimulacion.mockResolvedValue(simulacion("en_cola", 0));
    mockApi.obtenerSimulacion.mockResolvedValue(simulacion("ejecutando", 0.1));
    montar();
    await screen.findByRole("option", { name: /Cartera de prueba/ });
    ejecutar();
    await waitFor(() => expect(mockApi.iniciarSimulacion).toHaveBeenCalledTimes(1));
    expect(mockApi.iniciarSimulacion).toHaveBeenCalledWith({
      cartera_id: "cart-1", escenarios: 100000, confianza: 0.99, semilla: 123456789,
      severidad: { xi: 0, lam: 1, gamma: 0, delta: 1 }, aceptar_advertencia_calidad: false,
    });
    expect(await screen.findByText(/Hay una simulación en curso/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ejecutar simulación" })).toBeDisabled();
  });

  it("muestra el progreso consultado y navega a resultados al completarse", async () => {
    mockApi.iniciarSimulacion.mockResolvedValue(simulacion("en_cola", 0));
    mockApi.obtenerSimulacion
      .mockResolvedValueOnce(simulacion("ejecutando", 0.4))
      .mockResolvedValue(simulacion("completada", 1));
    montar();
    await screen.findByRole("option", { name: /Cartera de prueba/ });
    ejecutar();
    const barra = await screen.findByRole("progressbar", { name: "Progreso de la simulación" });
    await waitFor(() => expect(barra).toHaveAttribute("aria-valuenow", "40"), { timeout: 3000 });
    expect(await screen.findByText("Página de resultados", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(mockApi.obtenerSimulacion).toHaveBeenCalledWith("sim-12345678-abcd");
  });

  it("muestra el error cuando la simulación falla", async () => {
    mockApi.iniciarSimulacion.mockResolvedValue(simulacion("en_cola", 0));
    mockApi.obtenerSimulacion.mockResolvedValue(simulacion("fallida", 0.3, { error: "fallo del motor" }));
    montar();
    await screen.findByRole("option", { name: /Cartera de prueba/ });
    ejecutar();
    expect(await screen.findByText("fallo del motor", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo completar la operación");
  });

  it("409 de simulación duplicada: aviso con enlace a la simulación existente", async () => {
    mockApi.iniciarSimulacion.mockRejectedValue(new ApiError(409, {
      codigo: "simulacion_duplicada", mensaje: "Ya hay una simulación idéntica en curso o en cola.",
      detalles: { simulacion_id: "sim-existente" },
    }));
    montar();
    await screen.findByRole("option", { name: /Cartera de prueba/ });
    ejecutar();
    expect(await screen.findByText("Simulación idéntica ya en curso")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver su estado o resultados" })).toHaveAttribute("href", "/resultados/sim-existente");
  });

  it("409 de advertencia de calidad: exige aceptar y reenvía con aceptar_advertencia_calidad", async () => {
    mockApi.iniciarSimulacion
      .mockRejectedValueOnce(new ApiError(409, {
        codigo: "advertencia_calidad", mensaje: "El generador presenta rechazos estadísticos.",
        detalles: { mensaje: "Una o más pruebas rechazan H0.", pruebas_rechazadas: ["χ² de uniformidad"], validacion: {} },
      }))
      .mockResolvedValue(simulacion("en_cola", 0));
    mockApi.obtenerSimulacion.mockResolvedValue(simulacion("ejecutando", 0.1));
    montar();
    await screen.findByRole("option", { name: /Cartera de prueba/ });
    ejecutar();
    expect(await screen.findByText("Advertencia de calidad del generador")).toBeInTheDocument();
    expect(screen.getByText("χ² de uniformidad")).toBeInTheDocument();
    const continuar = screen.getByRole("button", { name: "Continuar bajo mi decisión" });
    expect(continuar).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ejecutar simulación" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(continuar);
    await waitFor(() => expect(mockApi.iniciarSimulacion).toHaveBeenLastCalledWith(
      expect.objectContaining({ aceptar_advertencia_calidad: true })));
  });

  it("error con lista de errores: muestra el mensaje del backend", async () => {
    mockApi.iniciarSimulacion.mockRejectedValue(new ApiError(422, {
      codigo: "dato_invalido", mensaje: "Los datos enviados no son válidos (severidad.lam: debe ser mayor que 0).",
      errores: [{ fila: 0, campo: "severidad.lam", mensaje: "debe ser mayor que 0" }],
    }));
    montar();
    await screen.findByRole("option", { name: /Cartera de prueba/ });
    ejecutar();
    expect(await screen.findByText(/severidad\.lam: debe ser mayor que 0/)).toBeInTheDocument();
  });

  it("sin carteras: avisa y no permite ejecutar", async () => {
    mockApi.listarCarteras.mockResolvedValue([]);
    montar();
    expect(await screen.findByRole("option", { name: /Sin carteras/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ejecutar simulación" })).toBeDisabled();
  });
});
