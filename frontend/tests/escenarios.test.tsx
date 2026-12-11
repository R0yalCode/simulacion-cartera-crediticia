import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../src/services/api";
import type { Cartera, EscenarioBase, EscenarioPersonalizado, PreparacionEscenario, Simulacion } from "../src/types/api";
import { SimulacionPage } from "../src/pages/SimulacionPage";

// Sección «Escenarios de simulación»: escenarios base, personalizados y validación del formulario.
// La API está simulada aquí; el comportamiento real del backend lo cubren backend/tests/test_escenarios.py.

vi.mock("../src/services/api", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/services/api")>();
  return {
    ...real,
    api: {
      listarCarteras: vi.fn(), iniciarSimulacion: vi.fn(), obtenerSimulacion: vi.fn(), crearSintetica: vi.fn(),
      listarEscenarios: vi.fn(), prepararEscenario: vi.fn(), listarPersonalizados: vi.fn(), limites: vi.fn(),
      guardarPersonalizado: vi.fn(), eliminarPersonalizado: vi.fn(),
    },
  };
});

const mockApi = api as unknown as Record<string, ReturnType<typeof vi.fn>>;

const sev = (xi: number) => ({ xi, lam: 1, gamma: 0, delta: 1 });
const parametros = (xi: number) => ({ escenarios: 100000, confianza: 0.99, semilla: 123456789, severidad: sev(xi) });

const ESCENARIOS: EscenarioBase[] = [
  { id: "normal", nombre: "NORMAL - Cartera de referencia", descripcion: "Condiciones habituales.", nivel_riesgo: "moderado",
    cartera: { tipo: "sintetica", nombre: "NORMAL - Cartera de referencia", numero_creditos: 200, semilla: 123456789, archivo: null },
    referencia: { ead_total: 5009887.98, pd_ponderada: 0.0263, rho_media: 0.145 }, configuracion: parametros(0) },
  { id: "bajo", nombre: "BAJO - Cartera saludable", descripcion: "Buena calidad crediticia.", nivel_riesgo: "bajo",
    cartera: { tipo: "csv", nombre: "BAJO - Cartera saludable", numero_creditos: 200, semilla: null, archivo: "escenario_bajo.csv" },
    referencia: { ead_total: 5020061.58, pd_ponderada: 0.008, rho_media: 0.056 }, configuracion: parametros(-2) },
  { id: "banca_rota", nombre: "BANCA ROTA - Cartera deteriorada", descripcion: "Cartera deteriorada.", nivel_riesgo: "alto",
    cartera: { tipo: "csv", nombre: "BANCA ROTA - Cartera deteriorada", numero_creditos: 200, semilla: null, archivo: "escenario_banca_rota.csv" },
    referencia: { ead_total: 4797527.63, pd_ponderada: 0.1139, rho_media: 0.6 }, configuracion: parametros(2.5) },
];
const COPIA_ESCENARIOS = JSON.parse(JSON.stringify(ESCENARIOS));

const cartera = (id: string, nombre: string, sintetica: boolean): Cartera => ({
  id, nombre, origen: sintetica ? "sintetica" : "real", es_sintetica: sintetica, etiqueta: "", numero_creditos: 200,
  ead_total: 5_000_000, pd_media_ponderada_ead: 0.02, pd_media: 0.02, rho_media: 0.1,
});
const OTRA = cartera("otra", "Otra cartera", false);
const CARTERAS: Record<string, Cartera> = {
  normal: cartera("escenario-normal-aaa", "NORMAL - Cartera de referencia · sintética", true),
  bajo: cartera("escenario-bajo-bbb", "BAJO - Cartera saludable", false),
  banca_rota: cartera("escenario-banca_rota-ccc", "BANCA ROTA - Cartera deteriorada", false),
};

function preparacion(id: string): PreparacionEscenario {
  const e = ESCENARIOS.find((x) => x.id === id)!;
  return { escenario: e, cartera: CARTERAS[id], cartera_creada: true, configuracion: { cartera_id: CARTERAS[id].id, ...e.configuracion } };
}

const simulacion = (): Simulacion => ({
  id: "sim-1", cartera_id: "x", estado: "en_cola", progreso: 0, error: null, advertencia_calidad: null,
  configuracion: parametros(0), creado: "", actualizado: "", indicadores: null,
});

function montar() {
  return render(
    <MemoryRouter initialEntries={["/simulacion"]}>
      <Routes><Route path="/simulacion" element={<SimulacionPage />} /></Routes>
    </MemoryRouter>,
  );
}

const botonEjecutar = () => screen.getByRole("button", { name: "Ejecutar simulación" });
const campo = (etiqueta: string) => screen.getByLabelText(etiqueta) as HTMLInputElement;
const seleccionar = (nombre: string) => fireEvent.click(screen.getByRole("button", { name: `Seleccionar escenario ${nombre}` }));

describe("Escenarios de simulación", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const todas = [OTRA];
    mockApi.listarCarteras.mockImplementation(async () => [...todas]);
    mockApi.listarEscenarios.mockResolvedValue(ESCENARIOS);
    mockApi.listarPersonalizados.mockResolvedValue([]);
    mockApi.limites.mockRejectedValue(new Error("sin conexión"));
    mockApi.prepararEscenario.mockImplementation(async (id: string) => {
      const p = preparacion(id);
      if (!todas.some((c) => c.id === p.cartera.id)) todas.push(p.cartera);
      return p;
    });
    mockApi.iniciarSimulacion.mockResolvedValue(simulacion());
    mockApi.obtenerSimulacion.mockResolvedValue({ ...simulacion(), estado: "ejecutando" });
  });

  it("muestra los tres escenarios con nombre, riesgo, descripción y parámetros", async () => {
    montar();
    const lista = await screen.findByRole("list", { name: "Escenarios base" });
    const tarjetas = within(lista).getAllByRole("listitem");
    expect(tarjetas).toHaveLength(3);
    expect(within(tarjetas[0]).getByText("NORMAL - Cartera de referencia")).toBeInTheDocument();
    expect(within(tarjetas[0]).getByText("Riesgo moderado")).toBeInTheDocument();
    expect(within(tarjetas[1]).getByText("Riesgo bajo")).toBeInTheDocument();
    expect(within(tarjetas[2]).getByText("Riesgo alto")).toBeInTheDocument();
    expect(within(tarjetas[1]).getByText(/CSV escenario_bajo\.csv/)).toBeInTheDocument();
    expect(within(tarjetas[2]).getByText(/ξ = 2,5/)).toBeInTheDocument();
    expect(within(tarjetas[0]).getByText(/Sintética · 200 créditos · semilla 123456789/)).toBeInTheDocument();
    expect(within(tarjetas[0]).getByText(/100.000 escenarios · α 99,0 % · semilla 123456789/)).toBeInTheDocument();
  });

  it.each([
    ["NORMAL - Cartera de referencia", "normal", "0"],
    ["BAJO - Cartera saludable", "bajo", "-2"],
    ["BANCA ROTA - Cartera deteriorada", "banca_rota", "2.5"],
  ])("%s: prepara la cartera en el backend, carga todos los campos y no ejecuta", async (nombre, id, xi) => {
    montar();
    await screen.findByRole("list", { name: "Escenarios base" });
    seleccionar(nombre);
    await waitFor(() => expect(campo("ξ (localización)").value).toBe(xi));
    expect(mockApi.prepararEscenario).toHaveBeenCalledWith(id);
    expect((screen.getByLabelText("Cartera") as HTMLSelectElement).value).toBe(CARTERAS[id].id);
    expect(campo("Número de escenarios").value).toBe("100000");
    expect((screen.getByLabelText("Nivel de confianza") as HTMLSelectElement).value).toBe("0.99");
    expect(campo("Semilla").value).toBe("123456789");
    expect(campo("λ > 0 (escala)").value).toBe("1");
    expect(campo("γ (forma)").value).toBe("0");
    expect(campo("δ > 0 (forma)").value).toBe("1");
    const indicador = document.querySelector("[data-indicador-escenario='base']")!;
    expect(indicador).toHaveTextContent(nombre);
    expect(screen.getByRole("button", { name: `Seleccionar escenario ${nombre}` })).toHaveAttribute("aria-pressed", "true");
    expect(mockApi.iniciarSimulacion).not.toHaveBeenCalled();
    // Lo que se envía al ejecutar coincide con lo mostrado.
    expect(botonEjecutar()).toBeEnabled();
    fireEvent.click(botonEjecutar());
    await waitFor(() => expect(mockApi.iniciarSimulacion).toHaveBeenCalledWith({
      cartera_id: CARTERAS[id].id, ...ESCENARIOS.find((e) => e.id === id)!.configuracion, aceptar_advertencia_calidad: false,
    }));
  });

  it("bloquea la ejecución mientras se prepara la cartera", async () => {
    let resolver: (p: PreparacionEscenario) => void = () => undefined;
    mockApi.prepararEscenario.mockReturnValue(new Promise((r) => { resolver = r; }));
    montar();
    await screen.findByRole("list", { name: "Escenarios base" });
    await waitFor(() => expect(botonEjecutar()).toBeEnabled());
    seleccionar("BAJO - Cartera saludable");
    await waitFor(() => expect(botonEjecutar()).toBeDisabled());
    expect(screen.getByText("Cargando cartera…")).toBeInTheDocument();
    resolver(preparacion("bajo"));
    await waitFor(() => expect(botonEjecutar()).toBeEnabled());
  });

  it("si falla la carga de la cartera, muestra el motivo y no permite ejecutar", async () => {
    mockApi.prepararEscenario.mockRejectedValue(new ApiError(422, {
      codigo: "dato_invalido", mensaje: "No se pudo leer el archivo de la cartera del escenario «BAJO» (escenario_bajo.csv).",
    }));
    montar();
    await screen.findByRole("list", { name: "Escenarios base" });
    seleccionar("BAJO - Cartera saludable");
    expect(await screen.findByText(/escenario_bajo\.csv/)).toBeInTheDocument();
    expect(screen.getByText("Escenario no disponible")).toBeInTheDocument();
    expect(botonEjecutar()).toBeDisabled();
  });

  it("los parámetros se pueden modificar sin alterar la definición; «Restablecer» vuelve a ella", async () => {
    montar();
    await screen.findByRole("list", { name: "Escenarios base" });
    seleccionar("BANCA ROTA - Cartera deteriorada");
    await waitFor(() => expect(campo("ξ (localización)").value).toBe("2.5"));
    fireEvent.change(campo("ξ (localización)"), { target: { value: "1,5" } });
    expect(screen.getByText("Modificado")).toBeInTheDocument();
    fireEvent.click(botonEjecutar());
    await waitFor(() => expect(mockApi.iniciarSimulacion).toHaveBeenCalledWith(expect.objectContaining({ severidad: { ...sev(1.5) } })));
    expect(ESCENARIOS).toEqual(COPIA_ESCENARIOS);
    fireEvent.click(screen.getByRole("button", { name: "Restablecer valores del escenario" }));
    expect(campo("ξ (localización)").value).toBe("2.5");
    expect(screen.queryByText("Modificado")).not.toBeInTheDocument();
  });

  it.each([
    ["ξ (localización)", "1e9999", /notación científica/],
    ["ξ (localización)", "NaN", /NaN e Infinity/],
    ["ξ (localización)", "45", /\[-20, 20\]/],
    ["λ > 0 (escala)", "0", /\(0, 100\]/],
    ["δ > 0 (forma)", "", /Campo obligatorio/],
    ["Número de escenarios", "999", /\[1000, 1000000\]/],
    ["Número de escenarios", "100000000000000000000000", /\[1000, 1000000\]/],
    ["Semilla", "4294967296", /\[0, 4294967295\]/],
    ["Semilla", "-1", /\[0, 4294967295\]/],
    ["γ (forma)", "0.999999999999999999", /cifras significativas/],
  ])("%s = «%s»: error bajo el campo y ejecución bloqueada", async (etiqueta, texto, mensaje) => {
    montar();
    await screen.findByRole("option", { name: /Otra cartera/ });
    await waitFor(() => expect(botonEjecutar()).toBeEnabled());
    fireEvent.change(campo(etiqueta), { target: { value: texto } });
    expect(campo(etiqueta)).toHaveAttribute("aria-invalid", "true");
    const descripcion = campo(etiqueta).getAttribute("aria-describedby")!.split(" ")[0];
    expect(document.getElementById(descripcion)).toHaveTextContent(mensaje);
    expect(botonEjecutar()).toBeDisabled();
    fireEvent.click(botonEjecutar());
    expect(mockApi.iniciarSimulacion).not.toHaveBeenCalled();
  });

  it("muestra bajo el campo el error por campo que devuelve el backend", async () => {
    mockApi.iniciarSimulacion.mockRejectedValue(new ApiError(422, {
      codigo: "dato_invalido", mensaje: "Los datos enviados no son válidos (severidad.delta: δ fuera de rango).",
      errores: [{ fila: 0, campo: "severidad.delta", mensaje: "δ fuera de rango" }],
    }));
    montar();
    await screen.findByRole("option", { name: /Otra cartera/ });
    await waitFor(() => expect(botonEjecutar()).toBeEnabled());
    fireEvent.click(botonEjecutar());
    await waitFor(() => expect(campo("δ > 0 (forma)")).toHaveAttribute("aria-invalid", "true"));
    expect(botonEjecutar()).toBeDisabled();
    fireEvent.change(campo("δ > 0 (forma)"), { target: { value: "2" } });
    expect(campo("δ > 0 (forma)")).not.toHaveAttribute("aria-invalid");
  });

  describe("escenario personalizado", () => {
    const abrir = async () => {
      montar();
      await screen.findByRole("option", { name: /Otra cartera/ });
      fireEvent.click(screen.getByRole("button", { name: "+ Crear escenario personalizado" }));
    };

    it("aplicar exige nombre y marca la configuración como personalizada", async () => {
      await abrir();
      fireEvent.click(screen.getByRole("button", { name: "Aplicar configuración" }));
      expect(screen.getByText("Indique un nombre para el escenario.")).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText("Nombre del escenario"), { target: { value: "Estrés" } });
      fireEvent.change(campo("ξ (localización)"), { target: { value: "1" } });
      fireEvent.click(screen.getByRole("button", { name: "Aplicar configuración" }));
      const indicador = document.querySelector("[data-indicador-escenario='personalizado']")!;
      expect(indicador).toHaveTextContent("Estrés");
      expect(indicador).toHaveTextContent("Configuración personalizada");
    });

    it("no se puede aplicar ni guardar con campos inválidos", async () => {
      await abrir();
      fireEvent.change(screen.getByLabelText("Nombre del escenario"), { target: { value: "Malo" } });
      fireEvent.change(campo("Número de escenarios"), { target: { value: "1000001" } });
      expect(screen.getByRole("button", { name: "Aplicar configuración" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Guardar escenario" })).toBeDisabled();
    });

    it("guardar envía la configuración al backend y la lista; cargar y eliminar", async () => {
      const guardado: EscenarioPersonalizado = {
        id: "p1", nombre: "Estrés", descripcion: "ξ alto", creado: "",
        configuracion: { cartera_id: "otra", escenarios: 20000, confianza: 0.995, semilla: 7, severidad: sev(3) },
      };
      mockApi.guardarPersonalizado.mockResolvedValue(guardado);
      mockApi.eliminarPersonalizado.mockResolvedValue(undefined);
      await abrir();
      fireEvent.change(screen.getByLabelText("Nombre del escenario"), { target: { value: "Estrés" } });
      fireEvent.change(screen.getByLabelText("Descripción (opcional)"), { target: { value: "ξ alto" } });
      fireEvent.change(campo("Número de escenarios"), { target: { value: "20000" } });
      fireEvent.change(screen.getByLabelText("Nivel de confianza"), { target: { value: "0.995" } });
      fireEvent.change(campo("Semilla"), { target: { value: "7" } });
      fireEvent.change(campo("ξ (localización)"), { target: { value: "3" } });
      fireEvent.click(screen.getByRole("button", { name: "Guardar escenario" }));
      await waitFor(() => expect(mockApi.guardarPersonalizado).toHaveBeenCalledWith("Estrés", "ξ alto", guardado.configuracion));
      const lista = await screen.findByRole("list", { name: "Escenarios personalizados guardados" });
      expect(within(lista).getByText("Estrés")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Restablecer valores" }));
      expect(campo("ξ (localización)").value).toBe("0");
      expect(campo("Número de escenarios").value).toBe("100000");

      fireEvent.click(screen.getByRole("button", { name: "Cargar escenario Estrés" }));
      expect(campo("ξ (localización)").value).toBe("3");
      expect(campo("Semilla").value).toBe("7");

      fireEvent.click(screen.getByRole("button", { name: "Eliminar escenario Estrés" }));
      await waitFor(() => expect(screen.queryByRole("list", { name: "Escenarios personalizados guardados" })).not.toBeInTheDocument());
      expect(mockApi.eliminarPersonalizado).toHaveBeenCalledWith("p1");
    });

    it("crea una cartera sintética nueva con el endpoint real y la selecciona", async () => {
      const nueva = cartera("sint-nueva", "Cartera SINTÉTICA (semilla 5)", true);
      mockApi.crearSintetica.mockResolvedValue(nueva);
      await abrir();
      mockApi.listarCarteras.mockResolvedValue([OTRA, nueva]);
      fireEvent.click(screen.getByText("Usar una cartera sintética nueva"));
      fireEvent.change(campo("Número de créditos"), { target: { value: "1001" } });
      expect(screen.getByRole("button", { name: "Crear cartera sintética" })).toBeDisabled();
      fireEvent.change(campo("Número de créditos"), { target: { value: "50" } });
      fireEvent.change(campo("Semilla de la cartera"), { target: { value: "5" } });
      fireEvent.click(screen.getByRole("button", { name: "Crear cartera sintética" }));
      await waitFor(() => expect((screen.getByLabelText("Cartera") as HTMLSelectElement).value).toBe("sint-nueva"));
      expect(mockApi.crearSintetica).toHaveBeenCalledWith(50, 5);
    });
  });
});
