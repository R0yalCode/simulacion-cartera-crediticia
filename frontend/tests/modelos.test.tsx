import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTENIDO_MODELOS } from "../src/content/modelos";

// Ids publicados por el backend en /models, leídos del código fuente (no hay servidor en Vitest).
const RUTAS = readFileSync(resolve(__dirname, "../../backend/app/api/rutas.py"), "utf-8");
const bloque = RUTAS.slice(RUTAS.indexOf('@router.get("/models")'), RUTAS.indexOf("# Validación del generador"));
const IDS_BACKEND = [...bloque.matchAll(/\{"id": "([a-z_]+)"/g)].map((m) => m[1]);

describe("contenido de los modelos (A12)", () => {
  it("los ids coinciden exactamente con los de /models", () => {
    expect(IDS_BACKEND.length).toBe(8);
    expect(Object.keys(CONTENIDO_MODELOS).sort()).toEqual([...IDS_BACKEND].sort());
  });

  it("cada modelo tiene explicación e importancia", () => {
    for (const [id, c] of Object.entries(CONTENIDO_MODELOS)) {
      expect(c.explicacion.trim().length, id).toBeGreaterThan(40);
      expect(c.importancia.trim().length, id).toBeGreaterThan(30);
    }
  });

  it("no menciona métodos que no están implementados", () => {
    const texto = JSON.stringify(CONTENIDO_MODELOS).toLowerCase();
    // «Ljung–Box» sí está implementada (prueba del generador); se buscan los métodos concretos.
    for (const prohibido of [/box[\s–-]*muller/, /muller/, /aceptaci[oó]n[\s–-]*(y[\s–-]*)?rechazo/, /marsaglia/, /m[eé]todo polar/]) {
      expect(texto).not.toMatch(prohibido);
    }
  });

  it("la severidad Johnson SU lleva el aviso de parámetros no calibrados", () => {
    expect(CONTENIDO_MODELOS.johnson_su.aviso).toMatch(/no están calibrados/);
  });

  it("no afirma independencia estadística a partir del periodo del LCG", () => {
    expect(CONTENIDO_MODELOS.lcg.importancia).toMatch(/no demuestra independencia/);
  });

  it("la probabilidad condicional se presenta como explicativa", () => {
    expect(CONTENIDO_MODELOS.probabilidad_condicional.importancia).toMatch(/explicativa/);
  });
});

// --- Formula con KaTeX (A11) ----------------------------------------------------
import { render } from "@testing-library/react";
import { Formula, renderizarFormula } from "../src/components/modelos/Formula";

const LATEX_BACKEND = [...bloque.matchAll(/"formula_latex": r"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);

describe("Formula con KaTeX (A11)", () => {
  it("las 8 fórmulas LaTeX de /models se renderizan sin errores", () => {
    expect(LATEX_BACKEND).toHaveLength(8);
    for (const latex of LATEX_BACKEND) {
      const r = renderizarFormula(latex);
      expect(r.valida, latex).toBe(true);
      expect(r.html).not.toContain("katex-error");
    }
  });

  it("incluye MathML para lectores de pantalla y oculta la capa visual", () => {
    const { container } = render(<Formula latex={String.raw`Z = \Phi^{-1}(U)`} />);
    expect(container.querySelector("math")).not.toBeNull();
    expect(container.querySelector("annotation")?.textContent).toBe(String.raw`Z = \Phi^{-1}(U)`);
    expect(container.querySelector(".katex-html")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector("[data-formula='katex']")).toHaveClass("glass-n0");
  });

  it("modo en línea sin superficie de bloque", () => {
    const { container } = render(<Formula latex="L = \sum_i L_i" bloque={false} />);
    expect(container.querySelector("span[data-formula='katex']")).not.toBeNull();
    expect(container.querySelector(".katex-display")).toBeNull();
  });

  it("LaTeX inválido: muestra la alternativa en lugar de fallar", () => {
    const { container } = render(<Formula latex={String.raw`\frac{1}{`} alternativa="1/…" />);
    expect(container.querySelector("[data-formula='alternativa']")).toHaveTextContent("1/…");
  });

  it("no ejecuta comandos que insertan HTML o enlaces (trust: false)", () => {
    // El LaTeX original solo puede aparecer como texto de la anotación MathML, nunca como enlace.
    const r = renderizarFormula(String.raw`\href{javascript:alert(1)}{x}`);
    const { container } = render(<div dangerouslySetInnerHTML={{ __html: r.html }} />);
    expect(container.querySelector("[href]")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
  });
});
