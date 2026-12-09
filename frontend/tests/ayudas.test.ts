import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AYUDAS } from "../src/content/ayudas";

// Ayudas contextuales (ronda 3, B15): completas, coherentes con los límites del backend y honestas.
const CONFIG = readFileSync(resolve(__dirname, "../../backend/app/config.py"), "utf-8");
const CSV = readFileSync(resolve(__dirname, "../../backend/app/services/cartera_csv.py"), "utf-8");
// Lee constantes de config.py: enteros con «_» o expresiones «base**exp - k».
function num(nombre: string): number {
  const expr = CONFIG.match(new RegExp(`^${nombre} = ([^#\\n]+)`, "m"))![1].replace(/_/g, "").trim();
  const pot = expr.match(/^(\d+)\*\*(\d+)(?:\s*-\s*(\d+))?$/);
  return pot ? Number(pot[1]) ** Number(pot[2]) - Number(pot[3] ?? 0) : Number(expr);
}
// Miles separados siempre con espacio (en es-ES, toLocaleString no separa los números de cuatro cifras).
const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

describe("ayudas contextuales (B15)", () => {
  it("cubre todos los parámetros del formulario con título y texto", () => {
    expect(Object.keys(AYUDAS).sort()).toEqual(["cartera", "confianza", "delta", "ead", "escenarios", "gamma", "lam", "pd", "rho", "semilla", "xi"]);
    for (const [campo, a] of Object.entries(AYUDAS)) {
      expect(a.titulo.trim(), campo).not.toBe("");
      expect(a.texto.trim().length, campo).toBeGreaterThan(60);
    }
  });

  it("los rangos coinciden con los del backend", () => {
    expect(AYUDAS.escenarios.texto).toContain(`entre ${fmt(num("ESCENARIOS_MIN"))} y ${fmt(num("ESCENARIOS_MAX"))}`);
    expect(num("SEMILLA_MAXIMA")).toBe(2 ** 32 - 1);
    expect(AYUDAS.semilla.texto).toContain("4 294 967 295");
    expect(CSV).toContain('if not 0 < valores["pd"] < 1');
    expect(AYUDAS.pd.texto).toMatch(/estrictamente entre 0 y 1/);
    expect(CSV).toContain('if not 0 <= valores["rho"] < 1');
    expect(AYUDAS.rho.texto).toContain("[0, 1)");
    expect(AYUDAS.escenarios.texto).toContain("N·(1+2n)");
  });

  it("los cuatro parámetros Johnson SU advierten que no están calibrados", () => {
    for (const c of ["xi", "lam", "gamma", "delta"] as const) expect(AYUDAS[c].texto).toMatch(/no están calibrados/);
    expect(AYUDAS.lam.texto).toMatch(/mayor que 0/);
    expect(AYUDAS.delta.texto).toMatch(/mayor que 0/);
  });

  it("no menciona métodos no implementados ni afirma calibración", () => {
    const texto = JSON.stringify(AYUDAS).toLowerCase();
    for (const p of [/box[\s–-]*muller/, /aceptaci[oó]n[\s–-]*(y[\s–-]*)?rechazo/, /marsaglia/]) expect(texto).not.toMatch(p);
    // «calibrado» solo puede aparecer negado («no están calibrados»).
    expect(texto.match(/calibrad/g)!.length).toBe(texto.match(/no están calibrad/g)!.length);
  });
});
