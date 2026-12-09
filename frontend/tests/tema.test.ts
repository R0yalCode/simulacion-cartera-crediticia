import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Tema Liquid Glass claro (ronda 3, A1; revisión A1-R1): tokens, capa temporal de compatibilidad y contraste WCAG 2.1.

const CSS = readFileSync(resolve(__dirname, "../src/index.css"), "utf-8");
const HTML = readFileSync(resolve(__dirname, "../index.html"), "utf-8");

type RGBA = [number, number, number, number];

function token(nombre: string): string {
  const m = CSS.match(new RegExp(`--${nombre}:\\s*([^;]+);`));
  if (!m) throw new Error(`token ${nombre} no encontrado`);
  return m[1].trim();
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

const contraste = (a: RGBA, b: RGBA) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

// Tres zonas del fondo: la base y cada halo a su máxima intensidad (colores leídos de --lg-halo-1/2).
const BASE = color(token("color-lg-fondo"));
const halo = (n: string) => color(token(n).match(/rgb\([^)]*\)/)![0]);
const ZONAS: RGBA[] = [BASE, sobre(halo("lg-halo-1"), BASE), sobre(halo("lg-halo-2"), BASE)];
const N1 = ZONAS.map((z) => sobre(color(token("lg-n1-fondo")), z));
const N2 = ZONAS.map((z) => sobre(color(token("lg-n2-fondo")), z));
const N0 = N1.map((s) => sobre(color(token("lg-n0-fondo")), s));      // inserto dentro de una tarjeta
const peor = (texto: string, fondos: RGBA[]) => Math.min(...fondos.map((f) => contraste(color(texto), f)));

describe("tokens y superficies", () => {
  it("define los tres niveles de vidrio, alternativas opacas, foco y movimiento reducido", () => {
    for (const c of [".glass-n0", ".glass-n1", ".glass-n2", ":focus-visible", "prefers-reduced-motion",
      "prefers-reduced-transparency", "@supports not", "color-scheme: light", "Inter Variable"]) {
      expect(CSS).toContain(c);
    }
    expect(CSS).toMatch(/@import "@fontsource-variable\/inter";/);
    expect(HTML).toContain('<meta name="color-scheme" content="light" />');
    expect(HTML).not.toMatch(/bg-slate-100|text-slate-900/);
  });
});

describe("contraste WCAG 2.1 (peor caso sobre las tres zonas del fondo)", () => {
  const superficies = { N0, N1, N2 };
  it.each(Object.entries(superficies))("texto sobre %s", (_n, fondos) => {
    expect(peor("var(--color-lg-texto-1)", fondos)).toBeGreaterThanOrEqual(7);
    expect(peor("var(--color-lg-texto-2)", fondos)).toBeGreaterThanOrEqual(4.5);
    expect(peor("var(--color-lg-texto-3)", fondos)).toBeGreaterThanOrEqual(4.5);
    expect(peor("var(--color-lg-acento)", fondos)).toBeGreaterThanOrEqual(4.5);
  });

  it("borde de los controles ≥ 3:1 (1.4.11)", () => {
    expect(peor("var(--color-lg-borde-control)", [...N1, ...N2])).toBeGreaterThanOrEqual(3);
  });

  it("estados sobre su fondo tintado dentro de una tarjeta", () => {
    // Mismos tintes que Alerta, Badges y la capa de compatibilidad.
    const tintes: [string, string][] = [
      ["var(--color-lg-exito)", "rgb(16 185 129 / 0.12)"], ["var(--color-lg-error-texto)", "rgb(239 68 68 / 0.1)"],
      ["var(--color-lg-advertencia)", "rgb(245 158 11 / 0.14)"], ["var(--color-lg-info)", "rgb(29 78 216 / 0.08)"],
      ["var(--color-lg-acento)", "rgb(3 105 161 / 0.1)"],
      ["var(--color-lg-texto-1)", "rgb(239 68 68 / 0.1)"], ["var(--color-lg-texto-1)", "rgb(16 185 129 / 0.12)"],
    ];
    for (const [texto, tinte] of tintes) {
      expect(peor(texto, N1.map((s) => sobre(color(tinte), s)))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("los colores de las series cumplen 3:1 sobre el vidrio N1 (objetos gráficos) y el texto de error usa su token", () => {
    for (const s of ["error", "serie-perdidas", "serie-var", "serie-es", "serie-el", "serie-incumplimiento", "serie-cola", "serie-referencia"]) {
      expect(peor(`var(--color-lg-${s})`, N1), s).toBeGreaterThanOrEqual(3);
    }
    expect(CSS).toMatch(/\.text-rose-700 \{ color: var\(--color-lg-error-texto\); \}/);
  });

  it("botones: texto sobre acento y blanco sobre el botón de advertencia", () => {
    expect(contraste(color(token("color-lg-sobre-acento")), color(token("color-lg-acento")))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(color(token("color-lg-sobre-acento")), color(token("color-lg-acento-hover")))).toBeGreaterThanOrEqual(4.5);
    expect(contraste([255, 255, 255, 1], color(token("color-lg-boton-advertencia")))).toBeGreaterThanOrEqual(4.5);
    expect(contraste([255, 255, 255, 1], color(token("color-lg-boton-advertencia-hover")))).toBeGreaterThanOrEqual(4.5);
  });

  it("menú lateral antiguo: vidrio claro con texto oscuro; los botones conservan el texto blanco", () => {
    expect(CSS).toMatch(/\.bg-slate-900 \{\s*background-color: var\(--lg-n1-fondo\)/);
    expect(CSS).toMatch(/\.text-white, \.hover\\:text-white:hover \{ color: var\(--color-lg-texto-1\); \}/);
    // Las reglas de los botones van DESPUÉS de .text-white (misma especificidad: gana la última).
    const pos = (s: string) => CSS.indexOf(s);
    expect(pos(".bg-indigo-600 {")).toBeGreaterThan(pos(".text-white, "));
    expect(pos(".bg-amber-600 {")).toBeGreaterThan(pos(".text-white, "));
    expect(CSS).toMatch(/\.bg-amber-600 \{[^}]*color: #ffffff/);
  });

  it("no quedan superficies oscuras del tema anterior en el CSS", () => {
    for (const oscuro of ["#070b14", "#161a22", "#1d2129", "#050915", "rgb(2 6 23", "color-scheme: dark"]) {
      expect(CSS).not.toContain(oscuro);
    }
  });
});

describe("capa temporal de compatibilidad", () => {
  const bloque = CSS.slice(CSS.indexOf("COMPAT-INICIO"), CSS.indexOf("/* COMPAT-FIN */"));
  // Clases cubiertas: selectores de clase del bloque, sin el escape de «:» de las variantes.
  const cubiertas = new Set([...bloque.matchAll(/\.((?:[a-z-]+\\:)*[a-z]+-[a-z0-9-]+)(?=[\s,:{>])/g)]
    .map((m) => m[1].replace(/\\:/g, ":")));
  // Las clases antiguas nunca llevan modificador de opacidad («/…»); las nuevas del tema sí (border-white/[0.08]).
  const PATRON = /(?<![\w-])(?:[a-z-]+:)*(?:text|bg|border|border-l|ring|divide)-(?:slate|white|indigo|rose|amber|teal|emerald)(?:-\d{2,3})?(?![\w/-])/g;

  function archivos(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : p.endsWith(".tsx") || p.endsWith(".ts") ? [p] : [];
    });
  }

  it("toda clase de color antigua que se usa en src/ tiene su regla de compatibilidad", () => {
    const usadas = new Set(archivos(resolve(__dirname, "../src")).flatMap((f) => readFileSync(f, "utf-8").match(PATRON) ?? []));
    // text-white y hover:text-white ya son legibles sobre el tema oscuro; bg-white se traduce.
    const sinCubrir = [...usadas].filter((c) => !cubiertas.has(c) && c !== "text-white");
    expect(sinCubrir).toEqual([]);
  });

  it("no redefine la paleta de Tailwind ni los tokens nuevos", () => {
    expect(bloque).not.toMatch(/--color-(slate|indigo|rose|amber|emerald|teal)-/);
    expect(bloque).not.toMatch(/\.glass-n|--color-lg-[a-z0-9-]+:/);
  });
});
