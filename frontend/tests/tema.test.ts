import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Identidad Graphite & Petroleum Blue (ronda 3, A1; revisión A1-R2, decisión D8 definitiva):
// tokens, sobriedad (sin efectos decorativos), capa temporal de compatibilidad y contraste WCAG 2.1.

const CSS = readFileSync(resolve(__dirname, "../src/index.css"), "utf-8");
const HTML = readFileSync(resolve(__dirname, "../index.html"), "utf-8");

type RGBA = [number, number, number, number];

function token(nombre: string): string {
  const m = CSS.match(new RegExp(`--${nombre}:\\s*([^;]+);`));
  if (!m) throw new Error(`token ${nombre} no encontrado`);
  return m[1].replace(/\/\*.*?\*\//g, "").trim();
}

function color(valor: string): RGBA {
  const v = valor.startsWith("var(") ? token(valor.slice(4, -1).replace(/^--/, "")) : valor;
  const hex = v.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as RGBA;
  const rgb = v.match(/^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] ? Number(rgb[4]) : 1];
  throw new Error(`color no reconocido: ${valor}`);
}

const sobre = (arriba: RGBA, abajo: RGBA): RGBA =>
  [0, 1, 2].map((i) => arriba[i] * arriba[3] + abajo[i] * (1 - arriba[3])).concat(1) as RGBA;

function luminancia([r, g, b]: RGBA): number {
  const c = [r, g, b].map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contraste = (a: RGBA, b: RGBA) => { const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };

// Fondo liso (sin halos). Superficies compuestas sobre él; los insertos N0 van dentro de una tarjeta N1.
const FONDO = color(token("color-lg-fondo"));
const LATERAL = color(token("color-lg-lateral"));
const N1 = sobre(color(token("lg-n1-fondo")), FONDO);
const N2 = sobre(color(token("lg-n2-fondo")), FONDO);
const N0 = sobre(color(token("lg-n0-fondo")), N1);
const SUPERFICIES = [FONDO, LATERAL, N0, N1, N2];
const peor = (texto: string, fondos: RGBA[] = SUPERFICIES) => Math.min(...fondos.map((f) => contraste(color(texto), f)));

describe("identidad Graphite & Petroleum Blue", () => {
  it("paleta base aprobada", () => {
    expect([token("color-lg-fondo"), token("color-lg-lateral"), token("color-lg-texto-1"), token("color-lg-texto-2"), token("color-lg-borde")])
      .toEqual(["#111820", "#19232e", "#e5e9ef", "#aab4c2", "#344351"]);
    expect(token("lg-n1-fondo")).toBe("rgb(32 44 56 / 0.92)");   // #202c38 ligeramente translúcido
    expect(token("lg-n2-fondo")).toBe("rgb(41 55 68 / 0.95)");   // #293744
  });

  it("conserva Liquid Glass, superficies opacas, foco, movimiento reducido e Inter", () => {
    for (const c of [".glass-n0", ".glass-n1", ".glass-n2", "backdrop-filter", ":focus-visible", "prefers-reduced-motion",
      "prefers-reduced-transparency", "@supports not", "color-scheme: dark", "Inter Variable"]) {
      expect(CSS).toContain(c);
    }
    expect(CSS).toMatch(/@import "@fontsource-variable\/inter";/);
    expect(HTML).toContain('<meta name="color-scheme" content="dark" />');
  });

  it("sin efectos decorativos: ni gradientes, ni resplandores, ni desenfoque excesivo", () => {
    expect(CSS).not.toMatch(/gradient\(/);
    expect(CSS).not.toMatch(/text-shadow|drop-shadow|0 0 \d+px/);
    for (const m of CSS.matchAll(/blur\((\d+)px\)/g)) expect(Number(m[1])).toBeLessThanOrEqual(12);
    for (const r of ["radius-lg-n2", "radius-lg-n1", "radius-lg-n0"]) expect(parseInt(token(r))).toBeLessThanOrEqual(16);
  });

  it("colores con significado: VaR acero continuo, ES ámbar, E[L] petróleo, incumplimiento terracota", () => {
    expect(token("color-lg-serie-var")).toBe("#8faecc");
    expect(token("color-lg-serie-perdidas")).toBe("#8faecc");
    expect(token("color-lg-serie-es")).toBe("#c6a36a");
    expect(token("color-lg-serie-el")).toBe("#82a99c");
    expect(token("color-lg-serie-incumplimiento")).toBe("#c18478");
    expect(token("color-lg-serie-cola")).toBe("#b87980");
  });
});

describe("contraste WCAG 2.1 (peor caso sobre fondo, menú, inserto, tarjeta y superficie elevada)", () => {
  it("textos neutros", () => {
    expect(peor("var(--color-lg-texto-1)")).toBeGreaterThanOrEqual(7);
    expect(peor("var(--color-lg-texto-2)")).toBeGreaterThanOrEqual(4.5);
    expect(peor("var(--color-lg-texto-3)")).toBeGreaterThanOrEqual(4.5);
  });

  it("acento y estados como texto", () => {
    for (const t of ["acento", "acento-texto", "exito", "advertencia", "error-texto", "info"]) {
      expect(peor(`var(--color-lg-${t})`), t).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("estados sobre su tinte al 10 % (mismos tintes que Alerta, Badges y la capa de compatibilidad)", () => {
    const tintes: [string, string][] = [
      ["var(--color-lg-exito)", "rgb(131 165 139 / 0.1)"], ["var(--color-lg-advertencia)", "rgb(198 163 106 / 0.1)"],
      ["var(--color-lg-error-texto)", "rgb(184 121 128 / 0.1)"], ["var(--color-lg-acento-texto)", "rgb(143 174 204 / 0.1)"],
      ["var(--color-lg-texto-1)", "rgb(184 121 128 / 0.1)"],
    ];
    for (const [texto, tinte] of tintes) expect(peor(texto, [N1, N2].map((s) => sobre(color(tinte), s))), texto).toBeGreaterThanOrEqual(4.5);
  });

  it("controles (1.4.11 ≥ 3:1) y botones", () => {
    expect(peor("var(--color-lg-borde-control)", [N0, N1])).toBeGreaterThanOrEqual(3);
    const grafito = color(token("color-lg-sobre-acento"));
    for (const b of ["acento", "acento-hover", "boton-advertencia", "boton-advertencia-hover"]) {
      expect(contraste(grafito, color(token(`color-lg-${b}`))), b).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("series de las gráficas ≥ 3:1 sobre la tarjeta y el inserto (objetos gráficos)", () => {
    for (const s of ["serie-perdidas", "serie-var", "serie-es", "serie-el", "serie-incumplimiento", "serie-cola", "serie-referencia", "error"]) {
      expect(peor(`var(--color-lg-${s})`, [N0, N1]), s).toBeGreaterThanOrEqual(3);
    }
  });

  it("menú lateral antiguo: grafito lateral con texto claro; botones de acento con texto grafito", () => {
    expect(CSS).toMatch(/\.bg-slate-900 \{ background-color: var\(--color-lg-lateral\)/);
    expect(CSS).toMatch(/\.bg-indigo-600 \{ background-color: var\(--color-lg-acento\); color: var\(--color-lg-sobre-acento\); \}/);
    expect(CSS).toMatch(/\.text-rose-700 \{ color: var\(--color-lg-error-texto\); \}/);
  });
});

describe("capa temporal de compatibilidad", () => {
  const bloque = CSS.slice(CSS.indexOf("COMPAT-INICIO"), CSS.indexOf("/* COMPAT-FIN */"));
  const cubiertas = new Set([...bloque.matchAll(/\.((?:[a-z-]+\\:)*[a-z]+-[a-z0-9-]+)(?=[\s,:{>])/g)]
    .map((m) => m[1].replace(/\\:/g, ":")));
  // Las clases antiguas nunca llevan modificador de opacidad («/…»); las nuevas del tema sí.
  const PATRON = /(?<![\w-])(?:[a-z-]+:)*(?:text|bg|border|border-l|ring|divide)-(?:slate|white|indigo|rose|amber|teal|emerald)(?:-\d{2,3})?(?![\w/-])/g;

  function archivos(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : p.endsWith(".tsx") || p.endsWith(".ts") ? [p] : [];
    });
  }

  it("toda clase de color antigua que se usa en src/ tiene su regla de compatibilidad", () => {
    const usadas = new Set(archivos(resolve(__dirname, "../src")).flatMap((f) => readFileSync(f, "utf-8").match(PATRON) ?? []));
    // text-white es legible sobre el tema oscuro y no necesita traducción.
    expect([...usadas].filter((c) => !cubiertas.has(c) && c !== "text-white")).toEqual([]);
  });

  it("no redefine la paleta de Tailwind ni los tokens nuevos", () => {
    expect(bloque).not.toMatch(/--color-(slate|indigo|rose|amber|emerald|teal)-/);
    expect(bloque).not.toMatch(/\.glass-n|--color-lg-[a-z0-9-]+:/);
  });
});
