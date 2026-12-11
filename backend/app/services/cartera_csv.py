"""Lectura y validación de carteras CSV.

Columnas obligatorias (sin distinguir mayúsculas): identificador, EAD, PD, rho.
Separador: coma; si la cabecera contiene punto y coma, se usa ';' y la coma decimal.
Cualquier error de fila bloquea la carga y se devuelve la lista completa de errores.
Los números siguen la política de app/validation/entradas.py: literal decimal estricto (sin NaN, inf ni
«_»), ≤ 15 cifras significativas, dominio por variable y decimales máximos (EAD 2, PD 8, ρ 6).
"""

import csv
import io

from app.config import MAX_BYTES_CSV, MAX_CREDITOS_CSV
from app.domain.cartera import Credito
from app.errores import ErrorDominio, ValidacionCSV
from app.validation.entradas import NumeroInvalido, leer_numero

COLUMNAS = ("identificador", "ead", "pd", "rho")


def _primera_mayuscula(texto: str) -> str:
    # Solo letras latinas: «ρ = 1…» no debe convertirse en «Ρ = 1…» (rho mayúscula griega).
    return texto[:1].upper() + texto[1:] if texto[:1].isascii() else texto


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
        if fila - 2 >= MAX_CREDITOS_CSV:  # fila 2 = primer crédito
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
        for clave, campo in (("ead", "EAD"), ("pd", "PD"), ("rho", "rho")):
            bruto = (registro.get(clave) or "").strip()
            if decimal_coma:
                bruto = bruto.replace(",", ".")
            try:
                valores[clave] = leer_numero(bruto, clave, campo)
            except NumeroInvalido as exc:
                errores.append({"fila": fila, "campo": campo, "mensaje": _primera_mayuscula(exc.mensaje)})

        if len(valores) < 3:
            continue
        creditos.append(Credito(identificador=ident, ead=valores["ead"], pd=valores["pd"], rho=valores["rho"]))

    if errores:
        raise ValidacionCSV(errores)
    if not creditos:
        raise ErrorDominio("El archivo no contiene créditos.")
    return creditos
