import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../src/services/api";

afterEach(() => vi.restoreAllMocks());

describe("cliente de la API", () => {
  it("devuelve el cuerpo JSON en respuestas correctas", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ estado: "ok" }), { status: 200 }));
    await expect(api.salud()).resolves.toEqual({ estado: "ok" });
  });

  it("convierte un 409 en ApiError con código y detalles", async () => {
    const cuerpo = { codigo: "simulacion_duplicada", mensaje: "Ya existe.", detalles: { simulacion_id: "abc" } };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(cuerpo), { status: 409 }));
    const error = await api.iniciarSimulacion({
      cartera_id: "x", escenarios: 1000, confianza: 0.99, semilla: 1,
      severidad: { xi: 0, lam: 1, gamma: 0, delta: 1 }, aceptar_advertencia_calidad: false,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(409);
    expect((error as ApiError).payload.codigo).toBe("simulacion_duplicada");
  });

  it("informa de errores de red sin cuerpo JSON", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("<html>", { status: 500 }));
    const error = await api.salud().catch((e: unknown) => e);
    expect((error as ApiError).payload.mensaje).toContain("500");
  });
});
