"""Parámetros fijos y valores por defecto de la primera fase.

Los parámetros de severidad Johnson SU por defecto son marcadores NO CALIBRADOS:
sirven para ejecutar la aplicación, no representan una calibración de datos reales.
"""

import os
from pathlib import Path

# Generador congruencial lineal: X(n+1) = (a·X(n) + c) mod m
LCG_A = 1664525
LCG_C = 1013904223
LCG_M = 2**32
SEMILLA_DEFECTO = 123456789
SEMILLA_MAXIMA = 2**32 - 1

# Simulación
ALFA_SIGNIFICANCIA = 0.05
CONFIANZA_DEFECTO = 0.99
ESCENARIOS_DEFECTO = 100_000
ESCENARIOS_MIN = 1_000
ESCENARIOS_MAX = 1_000_000
TAMANO_BLOQUE = 10_000
PUNTOS_HISTOGRAMA = 60
PUNTOS_ECDF = 500

# Validación del generador
MUESTRA_VALIDACION = 100_000
INTERVALOS_CHI2 = 100
REZAGOS_LJUNG_BOX = 10
MUESTRA_REFERENCIA_LGD = 1_000_000
DESPLAZAMIENTO_SEMILLA_REFERENCIA = 7919

# Carga de carteras
MAX_CREDITOS_CSV = 5_000
MAX_BYTES_CSV = 2_000_000
ORIGENES_VALIDOS = ("real", "sintetica")

# Severidad Johnson SU por defecto (NO CALIBRADA: marcador de arranque)
SEVERIDAD_DEFECTO = {"xi": 0.0, "lam": 1.0, "gamma": 0.0, "delta": 1.0}

DIR_DATOS = Path(os.environ.get("CARTERA_DATA_DIR", Path(__file__).resolve().parents[1] / "data"))
