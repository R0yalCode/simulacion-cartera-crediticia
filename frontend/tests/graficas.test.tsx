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

// Superficies grafito (revisión A1-R2): tarjeta #202c38 al 92 % sobre el fondo liso #111820, y el inserto
// #19232e al 90 % dentro de la tarjeta, que es donde se dibujan las gráficas.
const FONDO = hex("#111820");
const TARJETA = mezcla(hex("#202c38"), 0.92, FONDO);
const N1 = [TARJETA, mezcla(hex("#19232e"), 0.9, TARJETA)];
const peor = (c: string) => Math.min(...N1.map((s) => contraste(hex(c), s)));

describe("tema de las gráficas (A7)", () => {
  it("conserva las claves que usan las páginas", () => {
    for (const k of ["primario", "var", "es", "el", "observado", "esperado", "serie"]) expect(COLORES).toHaveProperty(k);
    expect(COLORES.serie).toHaveLength(6);
  });

  it("colores Graphite & Petroleum Blue con significado (revisión A7-R2, iguales a los tokens --color-lg-serie-*)", () => {
    expect(COLORES).toMatchObject({ primario: "#8faecc", var: "#8faecc", es: "#c6a36a", el: "#82a99c", incumplimiento: "#c18478", cola: "#b87980", referencia: "#93a1b0" });
  });

  it("todas las series tienen al menos 3:1 sobre el vidrio N1 (objetos gráficos)", () => {
    const colores = [COLORES.primario, COLORES.var, COLORES.es, COLORES.el, COLORES.incumplimiento, COLORES.cola, COLORES.referencia, ...COLORES.serie];
    for (const c of colores) expect(peor(c), c).toBeGreaterThanOrEqual(3);
  });

  it("el texto de ejes y rótulos cumple 4,5:1", () => {
    expect(peor(TEMA_GRAFICO.textoEje)).toBeGreaterThanOrEqual(4.5);
    expect(peor(TEMA_GRAFICO.textoRotulo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(hex("#e5e9ef"), hex("#293744"))).toBeGreaterThanOrEqual(7);   // tooltip
    expect(JSON.stringify(TEMA_GRAFICO)).not.toMatch(/#ffffff|#0f172a|#161a22|#e8eef8/);   // sin restos de temas anteriores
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

  it("las barras van en azul acero al 60 %, distintas de la línea sólida de VaR", () => {
    const { container } = render(<HistogramaPerdidas aristas={ARISTAS} cuentas={CUENTAS} var={330} es={420} animado={false} ancho={600} alto={320} />);
    const barra = container.querySelector(".recharts-bar-rectangle path");
    expect(barra).toHaveAttribute("fill", COLORES.primario);
    expect(barra).toHaveAttribute("fill-opacity", "0.6");
    expect(container.querySelector(".recharts-reference-line line")).toHaveAttribute("stroke", COLORES.var);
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

// --- TarjetaGrafica (A9) --------------------------------------------------------
import { screen } from "@testing-library/react";
import { MENSAJE_VACIO, TarjetaGrafica, insigniaModo } from "../src/charts/TarjetaGrafica";

describe("TarjetaGrafica (A9)", () => {
  const base = { titulo: "Evolución del VaR", explicacion: "Cómo cambia el VaR al aumentar los escenarios.", resumen: "VaR actual 412 300; IC 95 % 405 100–419 800" };

  it("insignia del modo: en vivo con porcentaje acotado, final o ninguna", () => {
    expect(insigniaModo("vivo", 0.62)).toBe("En vivo · 62 %");
    expect(insigniaModo("vivo", 1.7)).toBe("En vivo · 100 %");
    expect(insigniaModo("final")).toBe("Final");
    expect(insigniaModo(undefined)).toBeNull();
  });

  it("muestra título, explicación, ejes con unidades, leyenda, insignia y resumen accesible", () => {
    const { container } = render(
      <TarjetaGrafica {...base} ejeX="Escenarios simulados" ejeY="VaR (u.m.)" modo="vivo" progreso={0.62} nota="Unidades monetarias"
        leyenda={[{ nombre: "VaR", color: "#f87171" }, { nombre: "ES", color: "#fbbf24", discontinuo: true }]}>
        <svg data-testid="grafica" />
      </TarjetaGrafica>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Evolución del VaR" })).toBeInTheDocument();
    expect(screen.getByText(base.explicacion)).toBeInTheDocument();
    expect(screen.getByText("Eje X: Escenarios simulados · Eje Y: VaR (u.m.)")).toBeInTheDocument();
    expect(screen.getByText("En vivo · 62 %")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Leyenda" })).toHaveTextContent("ES (discontinua)");
    expect(container.querySelector("figcaption")).toHaveClass("sr-only");
    expect(container.querySelector("figcaption")).toHaveTextContent(base.resumen);
    expect(screen.getByRole("figure", { name: "Evolución del VaR" })).toBeInTheDocument();
    expect(screen.getByTestId("grafica")).toBeInTheDocument();
    expect(screen.getByText("Unidades monetarias")).toBeInTheDocument();
  });

  it("estado vacío: mensaje en lugar de la gráfica y resumen coherente", () => {
    const { container } = render(<TarjetaGrafica {...base} vacio><svg data-testid="grafica" /></TarjetaGrafica>);
    expect(screen.getByRole("status")).toHaveTextContent(MENSAJE_VACIO);
    expect(screen.queryByTestId("grafica")).toBeNull();
    expect(container.querySelector("figcaption")).toHaveTextContent("Evolución del VaR: sin datos todavía.");
  });

  it("modo final", () => {
    render(<TarjetaGrafica {...base} modo="final"><svg /></TarjetaGrafica>);
    expect(screen.getByText("Final")).toHaveAttribute("data-modo", "final");
  });
});
