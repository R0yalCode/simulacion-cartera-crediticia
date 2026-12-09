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
