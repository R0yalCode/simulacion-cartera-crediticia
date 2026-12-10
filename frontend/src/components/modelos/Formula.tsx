import katex from "katex";
import "katex/dist/katex.min.css";
import { useMemo } from "react";

// Fórmula matemática con KaTeX (ronda 3, A11, decisión D4). Fuentes servidas en local.
// Salida «htmlAndMathml»: la parte visual (HTML) va oculta a los lectores de pantalla y la parte
// MathML les ofrece la estructura matemática. `trust: false` impide comandos que inserten enlaces o
// HTML; el LaTeX procede de /models (backend), que es la fuente de verdad de los modelos.

export interface FormulaProps {
  /** Expresión LaTeX, p. ej. el campo formula_latex de /models. */
  latex: string;
  /** Modo bloque (centrado) o en línea. */
  bloque?: boolean;
  /** Texto alternativo (p. ej. la fórmula en Unicode) que se muestra si el LaTeX no es válido. */
  alternativa?: string;
  className?: string;
}

export function renderizarFormula(latex: string, bloque = true): { html: string; valida: boolean } {
  try {
    const html = katex.renderToString(latex, { displayMode: bloque, output: "htmlAndMathml", throwOnError: true, trust: false, strict: "ignore" });
    return { html, valida: true };
  } catch {
    return { html: "", valida: false };
  }
}

export function Formula({ latex, bloque = true, alternativa, className = "" }: FormulaProps) {
  const { html, valida } = useMemo(() => renderizarFormula(latex, bloque), [latex, bloque]);
  if (!valida) {
    return <code className={`mono text-sm text-lg-texto-1 ${className}`} data-formula="alternativa">{alternativa ?? latex}</code>;
  }
  const Etiqueta = bloque ? "div" : "span";
  return (
    <Etiqueta
      className={`formula overflow-x-auto text-lg-texto-1 ${bloque ? "glass-n0 px-3 py-2" : ""} ${className}`}
      data-formula="katex"
      // KaTeX genera el marcado a partir del LaTeX con trust: false (sin HTML ni enlaces arbitrarios).
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
