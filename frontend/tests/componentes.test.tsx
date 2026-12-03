import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DecisionBadge, OrigenBadge } from "../src/components/Badges";
import { BannerSintetica } from "../src/components/Alerta";

describe("identificación de datos sintéticos", () => {
  it("marca explícitamente una cartera sintética", () => {
    render(<OrigenBadge esSintetica={true} />);
    expect(screen.getByText("Datos sintéticos")).toBeInTheDocument();
  });

  it("no marca como sintética una cartera cargada", () => {
    render(<OrigenBadge esSintetica={false} />);
    expect(screen.getByText("Cartera cargada")).toBeInTheDocument();
    expect(screen.queryByText("Datos sintéticos")).toBeNull();
  });

  it("muestra el aviso de datos sintéticos en resultados", () => {
    render(<BannerSintetica />);
    expect(screen.getByText(/Datos sintéticos, no reales/)).toBeInTheDocument();
  });
});

describe("decisión estadística", () => {
  it("distingue rechazar y no rechazar H0", () => {
    const { rerender } = render(<DecisionBadge rechaza={true} />);
    expect(screen.getByText("Rechazar H0")).toBeInTheDocument();
    rerender(<DecisionBadge rechaza={false} />);
    expect(screen.getByText("No rechazar H0")).toBeInTheDocument();
  });
});
