import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GlassCard } from "../src/components/ui/GlassCard";
import { TarjetaMetrica } from "../src/components/ui/TarjetaMetrica";
import { ACENTO_EQUIVALENTE, Panel, Tarjeta } from "../src/components/Tarjeta";
import { Alerta, BannerSintetica, Cargando } from "../src/components/Alerta";
import { DecisionBadge, EstadoBadge, OrigenBadge } from "../src/components/Badges";
import { Tabla } from "../src/components/Tabla";
import type { EstadoSimulacion } from "../src/types/api";

// Componentes Liquid Glass (ronda 3, A2): niveles, anatomía, compatibilidad de API y ausencia de
// clases de color del tema claro anterior.
const ANTIGUA = /(?<![\w-])(?:[a-z-]+:)*(?:text|bg|border|border-l|ring|divide)-(?:slate|indigo|rose|amber|teal|emerald)-\d{2,3}(?![\w/-])|(?<![\w-])bg-white(?![\w/-])/;
const clasesDe = (c: HTMLElement) => [c, ...Array.from(c.querySelectorAll("*"))].map((e) => e.getAttribute("class") ?? "").join(" ");

describe("GlassCard", () => {
  it.each(["n0", "n1", "n2"] as const)("aplica la superficie %s", (nivel) => {
    const { container } = render(<GlassCard nivel={nivel}>contenido</GlassCard>);
    expect(container.firstElementChild).toHaveClass(`glass-${nivel}`);
    expect(container.firstElementChild).toHaveAttribute("data-nivel", nivel);
  });

  it("anatomía: etiqueta, título con su nivel, descripción, acciones, pie y acento decorativo", () => {
    const { container } = render(
      <GlassCard as="article" acento="var" etiqueta="Sección" titulo="Título" nivelTitulo={3} descripcion="Desc" acciones={<button>Acción</button>} pie="Unidades: u.m.">
        cuerpo
      </GlassCard>,
    );
    expect(container.querySelector("article")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "Título" })).toBeInTheDocument();
    for (const t of ["Sección", "Desc", "cuerpo", "Unidades: u.m."]) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Acción" })).toBeInTheDocument();
    const barra = container.querySelector("[data-acento]");
    expect(barra).toHaveAttribute("aria-hidden", "true");
    expect(barra).toHaveAttribute("data-acento", "var");
  });

  it("sin cabecera no dibuja el separador", () => {
    const { container } = render(<GlassCard>solo cuerpo</GlassCard>);
    expect(container.querySelector("header")).toBeNull();
  });
});

describe("TarjetaMetrica, Tarjeta y Panel (misma API que main 9ff375b)", () => {
  it("TarjetaMetrica muestra valor, detalle e insignia", () => {
    render(<TarjetaMetrica titulo="VaR 99 %" valor="412 300" detalle="IC95 ±1,8 %" insignia="Parcial" acento="var" />);
    expect(screen.getByRole("heading", { level: 3, name: "VaR 99 %" })).toBeInTheDocument();
    for (const t of ["412 300", "IC95 ±1,8 %", "Parcial"]) expect(screen.getByText(t)).toBeInTheDocument();
  });

  it("Tarjeta traduce los acentos anteriores a los semánticos", () => {
    expect(ACENTO_EQUIVALENTE).toEqual({ indigo: "acento", rose: "var", amber: "es", teal: "el", slate: "neutro" });
    const { container } = render(<Tarjeta titulo="ES" valor="1" acento="amber"><span>hijo</span></Tarjeta>);
    expect(container.querySelector("[data-acento]")).toHaveAttribute("data-acento", "es");
    expect(screen.getByText("hijo")).toBeInTheDocument();
  });

  it("Panel conserva título h2, descripción y className", () => {
    const { container } = render(<Panel titulo="Configuración" descripcion="Parámetros" className="xl:col-span-2">x</Panel>);
    expect(screen.getByRole("heading", { level: 2, name: "Configuración" })).toBeInTheDocument();
    expect(screen.getByText("Parámetros")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("glass-n1", "xl:col-span-2");
  });
});

describe("Alerta, insignias y tabla", () => {
  it("las alertas conservan roles y textos", () => {
    const { rerender } = render(<Alerta tipo="error" titulo="Fallo">detalle</Alerta>);
    expect(screen.getByRole("alert")).toHaveTextContent("Fallodetalle");
    rerender(<Alerta tipo="info">nota</Alerta>);
    expect(screen.getByRole("status")).toHaveTextContent("nota");
    rerender(<BannerSintetica />);
    expect(screen.getByText("Datos sintéticos, no reales")).toBeInTheDocument();
  });

  it("Cargando conserva el texto y aria-live", () => {
    render(<Cargando />);
    expect(screen.getByText("Cargando…")).toHaveAttribute("aria-live", "polite");
  });

  it("EstadoBadge admite un estado futuro sin romper (cancelada)", () => {
    render(<EstadoBadge estado={"cancelada" as EstadoSimulacion} />);
    expect(document.querySelector("[data-estado='cancelada']")).not.toBeNull();
  });

  it("Tabla conserva encabezados con scope y alineación numérica", () => {
    render(<Tabla encabezados={["Crédito", "EAD"]} filas={[["C1", "1 000"]]} alineacion={["izq", "der"]} />);
    expect(screen.getAllByRole("columnheader")[1]).toHaveAttribute("scope", "col");
    expect(screen.getByRole("cell", { name: "1 000" })).toHaveClass("text-right");
  });

  it("ningún componente compartido usa clases de color del tema claro anterior", () => {
    const { container } = render(
      <div>
        <GlassCard titulo="t" etiqueta="e" descripcion="d" acento="acento" pie="p">c</GlassCard>
        <TarjetaMetrica titulo="t" valor="v" insignia="i" />
        <Tarjeta titulo="t" valor="v" acento="rose" /><Panel titulo="t">c</Panel>
        <Alerta tipo="info" titulo="t">c</Alerta><Alerta tipo="exito" titulo="t">c</Alerta>
        <Alerta tipo="advertencia" titulo="t">c</Alerta><Alerta tipo="error" titulo="t">c</Alerta><Cargando />
        <OrigenBadge esSintetica /><OrigenBadge esSintetica={false} /><DecisionBadge rechaza /><DecisionBadge rechaza={false} />
        {(["en_cola", "ejecutando", "completada", "fallida"] as const).map((e) => <EstadoBadge key={e} estado={e} />)}
        <Tabla encabezados={["a"]} filas={[["b"]]} />
      </div>,
    );
    expect(clasesDe(container as HTMLElement)).not.toMatch(ANTIGUA);
  });
});
