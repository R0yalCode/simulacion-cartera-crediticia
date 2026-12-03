import { describe, expect, it } from "vitest";
import { fmtNumero, fmtP, fmtPorcentaje, etiquetaEstado } from "../src/utils/formato";

describe("formato de números", () => {
  it("usa la notación española para miles", () => {
    expect(fmtNumero(1234567)).toBe("1.234.567");
  });

  it("muestra porcentajes con coma decimal", () => {
    expect(fmtPorcentaje(0.0123, 2)).toBe("1,23 %");
  });

  it("no muestra un p-valor de cero como si fuera exacto", () => {
    expect(fmtP(0)).toBe("< 0,0001");
    expect(fmtP(0.5)).toBe("0,5000");
  });

  it("traduce los estados de simulación", () => {
    expect(etiquetaEstado("ejecutando")).toBe("Ejecutando");
    expect(etiquetaEstado("desconocido")).toBe("desconocido");
  });
});
