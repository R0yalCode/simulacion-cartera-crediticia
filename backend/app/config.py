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
# Bloque adaptativo de escenarios: la matriz de uniformes de un bloque tiene b·(1+2n) valores.
# b(n) = clamp(⌊PRESUPUESTO_UNIFORMES_BLOQUE / (1+2n)⌋, BLOQUE_MINIMO, BLOQUE_MAXIMO): ≤ 16 MB de
# uniformes por bloque y ≥ 20 bloques con 100 000 escenarios. El tamaño de bloque no altera los
# resultados (consumo secuencial por escenario; ver tests/test_montecarlo.py).
PRESUPUESTO_UNIFORMES_BLOQUE = 2_000_000
BLOQUE_MINIMO = 256
BLOQUE_MAXIMO = 5_000
PUNTOS_HISTOGRAMA = 60
# Seguimiento en vivo (ronda 3, B1): el progreso se escribe en SQLite como máximo una vez por segundo;
# las instantáneas en memoria siguen la cadencia de simulation/cadencia.py.
INTERVALO_PROGRESO_SQLITE_S = 1.0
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
