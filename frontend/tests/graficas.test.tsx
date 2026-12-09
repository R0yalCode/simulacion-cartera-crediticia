import { describe, expect, it } from "vitest";
import { COLORES, TEMA_GRAFICO } from "../src/charts/graficos";

// Gráficas sobre vidrio oscuro (ronda 3, A7 y A8).

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mezcla = (a: RGB, alfa: number, b: RGB): RGB => a.map((x, i) => x * alfa + b[i] * (1 - alfa)) as RGB;
const lum = (c: RGB) => {
  const s = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
};
const contraste = (a: RGB, b: RGB) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// Vidrio N1 (blanco al 6 %) sobre las tres zonas del fondo: base #070b14, halo índigo 35 % y halo verde azulado 30 %.
const BASE = hex("#070b14");
const N1 = [BASE, mezcla([67, 56, 202], 0.35, BASE), mezcla([15, 118, 110], 0.3, BASE)].map((z) => mezcla([255, 255, 255], 0.06, z));
const peor = (c: string) => Math.min(...N1.map((s) => contraste(hex(c), s)));

describe("tema de las gráficas (A7)", () => {
  it("conserva las claves que usan las páginas", () => {
    for (const k of ["primario", "var", "es", "el", "observado", "esperado", "serie"]) expect(COLORES).toHaveProperty(k);
    expect(COLORES.serie).toHaveLength(6);
  });

  it("colores del §8.5 del plan", () => {
    expect(COLORES).toMatchObject({ primario: "#818cf8", var: "#f87171", es: "#fbbf24", el: "#2dd4bf", incumplimiento: "#c084fc", cola: "#fb7185", referencia: "#a9b4c8" });
  });

  it("todas las series tienen al menos 3:1 sobre el vidrio N1 (objetos gráficos)", () => {
    const colores = [COLORES.primario, COLORES.var, COLORES.es, COLORES.el, COLORES.incumplimiento, COLORES.cola, COLORES.referencia, ...COLORES.serie];
    for (const c of colores) expect(peor(c), c).toBeGreaterThanOrEqual(3);
  });

  it("el texto de ejes y rótulos cumple 4,5:1", () => {
    expect(peor(TEMA_GRAFICO.textoEje)).toBeGreaterThanOrEqual(4.5);
    expect(peor(TEMA_GRAFICO.textoRotulo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(hex("#e8eef8"), hex("#161a22"))).toBeGreaterThanOrEqual(7);   // tooltip
  });

  it("las series de la serie múltiple son distintas entre sí", () => {
    expect(new Set(COLORES.serie).size).toBe(COLORES.serie.length);
  });
});

// --- Histograma con eje numérico (A8) -----------------------------------------
import { render } from "@testing-library/react";
import { HistogramaPerdidas, datosHistograma } from "../src/charts/graficos";

const ARISTAS = [0, 100, 200, 300, 400, 500];
const CUENTAS = [40, 25, 15, 12, 8];

function dibujar(var_: number, es: number) {
  const { container } = render(<HistogramaPerdidas aristas={ARISTAS} cuentas={CUENTAS} var={var_} es={es} animado={false} ancho={600} alto={320} />);
  const barras = [...container.querySelectorAll(".recharts-bar-rectangle path")].map((p) => {
    const m = (p.getAttribute("d") ?? "").match(/^M\s*([\d.]+),[\d.]+\s*h\s*([\d.]+)/);
    return m ? { x: Number(m[1]), w: Number(m[2]) } : null;
  });
  const lineas = [...container.querySelectorAll(".recharts-reference-line line")];
  return { container, barras, lineas };
}

describe("histograma con eje numérico (A8)", () => {
  it("datosHistograma: una barra por intervalo, centrada", () => {
    expect(datosHistograma(ARISTAS, CUENTAS)[1]).toEqual({ desde: 100, hasta: 200, centro: 150, escenarios: 25 });
    expect(() => datosHistograma([0, 1], [1, 2])).toThrow();
  });

  it("cada barra ocupa exactamente su intervalo", () => {
    const { barras } = dibujar(330, 420);
    expect(barras).toHaveLength(5);
    const ancho = barras[0]!.w;
    barras.forEach((b, i) => {
      expect(b!.w).toBeCloseTo(ancho, 1);
      expect(b!.x).toBeCloseTo(barras[0]!.x + i * ancho, 1);
    });
  });

  it("VaR (continua) y ES (discontinua) se dibujan en su valor exacto, no en el centro del intervalo", () => {
    const { barras, lineas, container } = dibujar(330, 420);
    const izq = barras[0]!.x;
    const der = barras[4]!.x + barras[4]!.w;
    const px = (v: number) => izq + ((v - ARISTAS[0]) / (ARISTAS[5] - ARISTAS[0])) * (der - izq);
    const [lv, le] = lineas;
    expect(Number(lv.getAttribute("x1"))).toBeCloseTo(px(330), 1);       // el centro de su barra sería 350
    expect(Number(le.getAttribute("x1"))).toBeCloseTo(px(420), 1);       // el centro de su barra sería 450
    expect(lv.getAttribute("stroke-dasharray")).toBeNull();
    expect(le.getAttribute("stroke-dasharray")).toBe("6 4");
    expect(container.textContent).toContain("VaR");
    expect(container.textContent).toContain("ES");
  });
});
