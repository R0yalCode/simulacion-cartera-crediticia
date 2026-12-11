import { useId } from "react";

// Campo numérico como texto (no type="number"): el navegador no puede vaciar en silencio una entrada que
// no entiende ni aceptar «1e9999», y la validación ve exactamente lo que escribió el usuario.

interface Props {
  etiqueta: string;
  valor: string;
  onChange: (texto: string) => void;
  error?: string | null;
  ayuda?: string;
  entero?: boolean;
  className?: string;
}

export const CLASE_CONTROL =
  "mt-1 block w-full rounded-md border px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2";
const NORMAL = "border-lg-borde-control focus:ring-lg-acento/40";
const CON_ERROR = "border-lg-error focus:ring-lg-error/40";

export function CampoNumerico({ etiqueta, valor, onChange, error, ayuda, entero = false, className = "" }: Props) {
  const id = useId();
  const idError = `${id}-error`;
  const idAyuda = `${id}-ayuda`;
  const describe = [error ? idError : null, ayuda ? idAyuda : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-medium text-lg-texto-1">{etiqueta}</label>
      <input
        id={id}
        type="text"
        inputMode={entero ? "numeric" : "decimal"}
        autoComplete="off"
        spellCheck={false}
        maxLength={64}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe}
        className={`${CLASE_CONTROL} ${error ? CON_ERROR : NORMAL}`}
      />
      {error && <p id={idError} className="mt-1 text-xs font-medium text-lg-error-texto" data-error-campo>{error}</p>}
      {ayuda && <p id={idAyuda} className="mt-1 text-xs text-lg-texto-2">{ayuda}</p>}
    </div>
  );
}
