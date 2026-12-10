import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../src/services/api";
import { useSimulacionEnVivo } from "../src/hooks/useSimulacionEnVivo";
import type { Instantanea, InstantaneaPublicada, ProgresoSimulacion } from "../src/types/api";
import { etiquetaEstado } from "../src/utils/formato";

// Cliente SSE y hook de seguimiento en vivo (ronda 3, B4).

class FuenteFalsa {
  static instancias: FuenteFalsa[] = [];
  static CLOSED = 2;
  readyState = 1;
  cerrada = false;
  onerror: (() => void) | null = null;
  private oyentes: Record<string, ((e: { data: string }) => void)[]> = {};
  constructor(public url: string) { FuenteFalsa.instancias.push(this); }
  addEventListener(tipo: string, f: (e: { data: string }) => void) { (this.oyentes[tipo] ??= []).push(f); }
  emitir(tipo: string, datos: unknown) { for (const f of this.oyentes[tipo] ?? []) f({ data: JSON.stringify(datos) }); }
  fallar(cerrar = false) { if (cerrar) this.readyState = FuenteFalsa.CLOSED; this.onerror?.(); }
  close() { this.cerrada = true; this.readyState = FuenteFalsa.CLOSED; }
}

let fotogramas: (() => void)[] = [];
const volcarFotogramas = () => act(() => { const f = fotogramas; fotogramas = []; f.forEach((g) => g()); });

const FIXTURE = JSON.parse(readFileSync(resolve(__dirname, "../../backend/tests/fixtures/instantanea.json"), "utf-8")) as Instantanea;
const inst = (version: number, hechos = 1000): InstantaneaPublicada => ({ ...FIXTURE, estado: "ejecutando", hechos, version });

beforeEach(() => {
  FuenteFalsa.instancias = [];
  fotogramas = [];
  vi.stubGlobal("EventSource", FuenteFalsa);
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => { fotogramas.push(f); return fotogramas.length; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("contrato de la instantánea (A14 ↔ B4)", () => {
  it("el fixture del backend tiene exactamente las claves y tipos del tipo Instantanea", () => {
    expect(Object.keys(FIXTURE).sort()).toEqual(["cola", "eta_s", "escenarios_por_s", "estado", "hechos", "histograma", "incumplimientos",
      "indicadores", "progreso", "referencias", "serie", "simulacion_id", "total", "transcurrido_s"].sort());
    expect(Object.keys(FIXTURE.indicadores).sort()).toEqual(["confianza", "desviacion_estandar", "expected_shortfall", "frecuencia_incumplimiento_media",
      "perdida_esperada", "perdida_maxima", "perdida_minima", "var", "var_ic95"].sort());
    expect(Object.keys(FIXTURE.serie).sort()).toEqual(["el_error_rel", "escenarios", "expected_shortfall", "frecuencia_incumplimiento", "perdida_esperada", "var", "var_ic_rel"].sort());
    expect(FIXTURE.indicadores.var_ic95).toHaveLength(2);
    expect(FIXTURE.histograma.aristas.length).toBe(FIXTURE.histograma.cuentas.length + 1);
    for (const k of ["hechos", "total", "progreso"] as const) expect(typeof FIXTURE[k]).toBe("number");
  });
});

describe("api: seguimiento y cancelación", () => {
  it("construye la URL del flujo y la etiqueta «Cancelada»", () => {
    expect(api.urlStream("a b")).toBe("/api/v1/simulations/a%20b/stream");
    expect(etiquetaEstado("cancelada")).toBe("Cancelada");
  });
});

describe("useSimulacionEnVivo", () => {
  it("sin id no se conecta", () => {
    const { result } = renderHook(() => useSimulacionEnVivo(null));
    expect(result.current.modo).toBe("inactivo");
    expect(FuenteFalsa.instancias).toHaveLength(0);
  });

  it("SSE: conecta al flujo y vuelca como mucho una instantánea por fotograma (la última)", () => {
    const { result } = renderHook(() => useSimulacionEnVivo("sim-1"));
    const fuente = FuenteFalsa.instancias[0];
    expect(fuente.url).toBe("/api/v1/simulations/sim-1/stream");
    expect(result.current.modo).toBe("sse");
    act(() => { fuente.emitir("progreso", inst(1, 1000)); fuente.emitir("progreso", inst(2, 2000)); fuente.emitir("progreso", inst(3, 3000)); });
    expect(fotogramas).toHaveLength(1);
    expect(result.current.instantanea).toBeNull();
    volcarFotogramas();
    expect(result.current.instantanea?.version).toBe(3);
    expect(result.current.instantanea?.hechos).toBe(3000);
    expect(result.current.estado).toBe("ejecutando");
  });

  it("ignora versiones repetidas o anteriores", () => {
    const { result } = renderHook(() => useSimulacionEnVivo("sim-1"));
    const fuente = FuenteFalsa.instancias[0];
    act(() => { fuente.emitir("progreso", inst(5)); });
    volcarFotogramas();
    act(() => { fuente.emitir("progreso", inst(4)); fuente.emitir("progreso", inst(5)); });
    expect(fotogramas).toHaveLength(0);
    expect(result.current.instantanea?.version).toBe(5);
  });

  it("evento «estado» (p. ej. en cola) y «fin»: vuelca la última instantánea, cierra la conexión y termina", () => {
    const { result } = renderHook(() => useSimulacionEnVivo("sim-1"));
    const fuente = FuenteFalsa.instancias[0];
    act(() => { fuente.emitir("estado", { estado: "en_cola" }); });
    expect(result.current.estado).toBe("en_cola");
    act(() => { fuente.emitir("progreso", inst(7, 5000)); fuente.emitir("fin", { estado: "completada", indicadores: {}, version: 8 }); });
    expect(result.current.instantanea?.version).toBe(7);
    expect(result.current.fin?.estado).toBe("completada");
    expect(result.current.estado).toBe("completada");
    expect(result.current.modo).toBe("terminado");
    expect(fuente.cerrada).toBe(true);
  });

  it("tras errores repetidos del flujo pasa a polling y se detiene al recibir el fin", async () => {
    // Solo temporizadores: requestAnimationFrame sigue siendo el falso de la prueba.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    const respuestas: ProgresoSimulacion[] = [
      { estado: "ejecutando", version: 2, instantanea: inst(2, 4000), fin: null },
      { estado: "cancelada", version: 3, instantanea: null, fin: { estado: "cancelada", version: 3 } },
    ];
    const progreso = vi.spyOn(api, "progreso").mockImplementation(async () => respuestas.shift()!);
    const { result } = renderHook(() => useSimulacionEnVivo("sim-2", { intervaloPollingMs: 500, erroresAntesDePolling: 2 }));
    const fuente = FuenteFalsa.instancias[0];
    act(() => fuente.fallar());
    expect(result.current.modo).toBe("sse");
    await act(async () => { fuente.fallar(); });
    expect(fuente.cerrada).toBe(true);
    expect(result.current.modo).toBe("polling");
    volcarFotogramas();
    expect(result.current.instantanea?.hechos).toBe(4000);
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(result.current.fin?.estado).toBe("cancelada");
    expect(result.current.modo).toBe("terminado");
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(progreso).toHaveBeenCalledTimes(2);
  });

  it("si el servidor cierra el flujo, pasa a polling inmediatamente", async () => {
    vi.spyOn(api, "progreso").mockResolvedValue({ estado: "ejecutando", version: 0, instantanea: null, fin: null });
    const { result } = renderHook(() => useSimulacionEnVivo("sim-3"));
    await act(async () => { FuenteFalsa.instancias[0].fallar(true); });
    expect(result.current.modo).toBe("polling");
  });

  it("sin soporte de EventSource usa polling desde el principio", async () => {
    vi.stubGlobal("EventSource", undefined);
    const progreso = vi.spyOn(api, "progreso").mockResolvedValue({ estado: "en_cola", version: 0, instantanea: null, fin: null });
    const { result } = renderHook(() => useSimulacionEnVivo("sim-4"));
    await act(async () => {});
    expect(result.current.modo).toBe("polling");
    expect(result.current.estado).toBe("en_cola");
    expect(progreso).toHaveBeenCalledWith("sim-4");
  });

  it("al desmontar o cambiar de simulación cierra la conexión anterior", () => {
    const { rerender, unmount } = renderHook(({ id }) => useSimulacionEnVivo(id), { initialProps: { id: "a" } });
    const primera = FuenteFalsa.instancias[0];
    rerender({ id: "b" });
    expect(primera.cerrada).toBe(true);
    expect(FuenteFalsa.instancias[1].url).toContain("/b/stream");
    unmount();
    expect(FuenteFalsa.instancias[1].cerrada).toBe(true);
  });
});
