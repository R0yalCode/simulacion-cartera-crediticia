import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LIMITES_POR_DEFECTO, aConfiguracion, campoDesdeBackend, desdeConfiguracion, mismosValores, validarCampo, validarFormulario,
} from "../src/utils/validacion";

const CONFIG = readFileSync(resolve(__dirname, "../../backend/app/config.py"), "utf-8");

describe("validarCampo: valores válidos (§8.2)", () => {
  it.each([
    ["semilla", "123456789"], ["semilla", "0"], ["semilla", "4294967295"],
    ["escenarios", "1000"], ["escenarios", "100000"], ["escenarios", "1000000"],
    ["confianza", "0.95"], ["confianza", "0.99"], ["confianza", "0.995"],
    ["xi", "-2"], ["xi", "0"], ["xi", "2.5"], ["xi", "2,5"], ["xi", "-20"], ["xi", "20"],
    ["lam", "1"], ["lam", "0.000001"], ["lam", "100"], ["gamma", "-10"], ["delta", "0.05"], ["delta", "1.000000"],
    ["numero_creditos", "10"], ["numero_creditos", "1000"],
  ] as const)("%s = %s", (clave, texto) => {
    expect(validarCampo(texto, clave)).toBeNull();
  });
});

describe("validarCampo: valores inválidos (§8.3)", () => {
  it.each([
    ["semilla", "-1", "debe estar en [0, 4294967295]"],
    ["semilla", "4294967296", "debe estar en [0, 4294967295]"],
    ["escenarios", "999", "[1000, 1000000]"],
    ["escenarios", "1000001", "[1000, 1000000]"],
    ["escenarios", "100000000000000000000000", "[1000, 1000000]"],
    ["escenarios", "1000.5", "número entero"],
    ["escenarios", "100.000", "número entero"],
    ["escenarios", "", "obligatorio"],
    ["escenarios", "   ", "obligatorio"],
    ["confianza", "45", "debe ser uno de 0,95, 0,99, 0,995"],
    ["confianza", "0.999999999999999999", "cifras significativas"],
    ["confianza", "0.97", "uno de"],
    ["xi", "NaN", "NaN e Infinity"],
    ["xi", "Infinity", "NaN e Infinity"],
    ["xi", "-Infinity", "NaN e Infinity"],
    ["xi", "1e9999", "notación científica"],
    ["xi", "999999999999999999999999999", "cifras significativas"],
    ["xi", "45", "[-20, 20]"],
    ["xi", "0.1234567", "6 decimales"],
    ["xi", "abc", "No es un número válido"],
    ["xi", "1.2.3", "No es un número válido"],
    ["lam", "0", "(0, 100]"],
    ["lam", "-500", "(0, 100]"],
    ["delta", "0.01", "[0,05, 100]"],
    ["gamma", "-45", "[-10, 10]"],
    ["numero_creditos", "9", "[10, 1000]"],
    ["xi", "1".repeat(40), "demasiado largo"],
  ] as const)("%s = %s", (clave, texto, fragmento) => {
    expect(validarCampo(texto, clave)).toContain(fragmento);
  });

  it("no redondea ni recorta: 0.9999999 de confianza sigue siendo inválido", () => {
    expect(validarCampo("0.9999999", "confianza")).not.toBeNull();
  });
});

describe("formulario", () => {
  const valido = { carteraId: "c", escenarios: "100000", confianza: "0.99", semilla: "123456789", xi: "2.5", lam: "1", gamma: "0", delta: "1" };

  it("sin errores y conversión a la configuración de la API", () => {
    expect(validarFormulario(valido)).toEqual({});
    expect(aConfiguracion(valido)).toEqual({
      cartera_id: "c", escenarios: 100000, confianza: 0.99, semilla: 123456789,
      severidad: { xi: 2.5, lam: 1, gamma: 0, delta: 1 },
    });
  });

  it("ida y vuelta configuración ↔ formulario", () => {
    expect(desdeConfiguracion(aConfiguracion(valido))).toEqual(valido);
  });

  it("marca cada campo inválido por separado y exige cartera", () => {
    const e = validarFormulario({ ...valido, carteraId: "", escenarios: "999", lam: "0", delta: "" });
    expect(Object.keys(e).sort()).toEqual(["carteraId", "delta", "escenarios", "lam"]);
  });

  it("mismosValores compara por valor numérico", () => {
    expect(mismosValores(valido, { ...valido, xi: "2,5" })).toBe(true);
    expect(mismosValores(valido, { ...valido, xi: "2.50" })).toBe(true);
    expect(mismosValores(valido, { ...valido, xi: "2.6" })).toBe(false);
    expect(mismosValores(valido, { ...valido, carteraId: "otra" })).toBe(false);
  });

  it("traduce los campos de error del backend", () => {
    expect(campoDesdeBackend("severidad.lam")).toBe("lam");
    expect(campoDesdeBackend("configuracion.severidad.delta")).toBe("delta");
    expect(campoDesdeBackend("escenarios")).toBe("escenarios");
    expect(campoDesdeBackend("cartera_id")).toBe("carteraId");
    expect(campoDesdeBackend("cuerpo")).toBeNull();
  });
});

describe("los límites locales coinciden con backend/app/config.py", () => {
  const v = LIMITES_POR_DEFECTO.variables;
  it("severidad, confianza, escenarios y semilla", () => {
    expect(CONFIG).toContain(`"xi": (${v.xi.minimo!.toFixed(1)}, ${v.xi.maximo!.toFixed(1)}, True)`);
    expect(CONFIG).toContain(`"lam": (${v.lam.minimo!.toFixed(1)}, ${v.lam.maximo!.toFixed(1)}, False)`);
    expect(CONFIG).toContain(`"gamma": (${v.gamma.minimo!.toFixed(1)}, ${v.gamma.maximo!.toFixed(1)}, True)`);
    expect(CONFIG).toContain(`"delta": (${v.delta.minimo}, ${v.delta.maximo!.toFixed(1)}, True)`);
    expect(CONFIG).toContain(`"severidad": ${v.xi.decimales}`);
    expect(CONFIG).toContain(`CONFIANZAS_PERMITIDAS = (${v.confianza.permitidos!.join(", ")})`);
    expect(CONFIG).toContain("ESCENARIOS_MIN = 1_000");
    expect(CONFIG).toContain("ESCENARIOS_MAX = 1_000_000");
    expect(CONFIG).toContain("SEMILLA_MAXIMA = 2**32 - 1");
    expect(v.semilla.maximo).toBe(2 ** 32 - 1);
    expect(CONFIG).toContain(`DIGITOS_SIGNIFICATIVOS_MAX = ${LIMITES_POR_DEFECTO.digitos_significativos_max}`);
    expect(CONFIG).toContain(`LONGITUD_LITERAL_MAX = ${LIMITES_POR_DEFECTO.longitud_literal_max}`);
  });
});
