"""Lectura y validación de carteras CSV.

Columnas obligatorias (sin distinguir mayúsculas): identificador, EAD, PD, rho.
Separador: coma; si la cabecera contiene punto y coma, se usa ';' y la coma decimal.
Cualquier error de fila bloquea la carga y se devuelve la lista completa de errores.
"""

import csv
import io
import math

from app.config import MAX_BYTES_CSV, MAX_CREDITOS_CSV
from app.domain.cartera import Credito
from app.errores import ErrorDominio, ValidacionCSV

COLUMNAS = ("identificador", "ead", "pd", "rho")


def _leer_numero(texto: str, decimal_coma: bool) -> float:
    valor = texto.strip()
    if decimal_coma:
        valor = valor.replace(",", ".")
    return float(valor)


def parsear_cartera_csv(contenido: str) -> list[Credito]:
    if len(contenido.encode("utf-8")) > MAX_BYTES_CSV:
        raise ErrorDominio(f"El archivo supera el tamaño máximo de {MAX_BYTES_CSV} bytes.")
    # Excel guarda CSV con BOM UTF-8; el BOM no forma parte del primer nombre de columna.
    contenido = contenido.removeprefix("\ufeff")
    primera = contenido.splitlines()[0] if contenido.strip() else ""
    if not primera:
        raise ErrorDominio("El archivo CSV está vacío.")
    separador = ";" if ";" in primera else ","
    decimal_coma = separador == ";"

    lector = csv.DictReader(io.StringIO(contenido), delimiter=separador)
    cabecera = [c.strip().lower() for c in (lector.fieldnames or [])]
    faltantes = [c for c in COLUMNAS if c not in cabecera]
    if faltantes:
        raise ErrorDominio(f"Faltan columnas obligatorias: {', '.join(faltantes)}.")
    lector.fieldnames = cabecera

    errores: list[dict] = []
    creditos: list[Credito] = []
    vistos: set[str] = set()
    for fila, registro in enumerate(lector, start=2):
        if len(creditos) + len(errores) >= MAX_CREDITOS_CSV:
            raise ErrorDominio(f"La cartera supera el máximo de {MAX_CREDITOS_CSV} créditos.")
        ident = (registro.get("identificador") or "").strip()
        if not ident:
            errores.append({"fila": fila, "campo": "identificador", "mensaje": "Identificador vacío."})
            continue
        if ident in vistos:
            errores.append({"fila": fila, "campo": "identificador", "mensaje": f"Identificador duplicado: {ident}."})
            continue
        vistos.add(ident)

        valores = {}
        fila_valida = True
        for campo in ("ead", "pd", "rho"):
            bruto = registro.get(campo) or ""
            try:
                valor = _leer_numero(bruto, decimal_coma)
            except ValueError:
                errores.append({"fila": fila, "campo": campo.upper(), "mensaje": f"Valor no numérico: '{bruto}'."})
                fila_valida = False
                continue
            if not math.isfinite(valor):
                errores.append({"fila": fila, "campo": campo.upper(), "mensaje": "El valor debe ser finito."})
                fila_valida = False
                continue
            valores[campo] = valor

        if not fila_valida:
            continue
        if valores["ead"] <= 0:
            errores.append({"fila": fila, "campo": "EAD", "mensaje": "La EAD debe ser mayor que cero."})
            continue
        if not 0 < valores["pd"] < 1:
            errores.append({"fila": fila, "campo": "PD", "mensaje": "La PD debe estar entre 0 y 1 (exclusivo)."})
            continue
        if not 0 <= valores["rho"] < 1:
            errores.append({"fila": fila, "campo": "rho", "mensaje": "ρ debe estar en [0, 1)."})
            continue
        creditos.append(Credito(identificador=ident, ead=valores["ead"], pd=valores["pd"], rho=valores["rho"]))

    if errores:
        raise ValidacionCSV(errores)
    if not creditos:
        raise ErrorDominio("El archivo no contiene créditos.")
    return creditos
