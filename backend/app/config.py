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

# Política numérica de entradas (justificación en docs/metodologia/limites.md) --------------------
# Representación: un float64 conserva con seguridad 15 cifras significativas decimales; un literal con
# más cifras se redondearía en silencio al convertirlo (p. ej. 0.999999999999999999 → 1.0), así que se
# rechaza. La longitud máxima del literal acota el coste de analizarlo.
DIGITOS_SIGNIFICATIVOS_MAX = 15
LONGITUD_LITERAL_MAX = 32
CONFIANZAS_PERMITIDAS = (0.95, 0.99, 0.995)
CREDITOS_SINTETICOS_MIN = 10
CREDITOS_SINTETICOS_MAX = 1_000
# EAD: con ≤ 5 000 créditos de ≤ 1e10 y 2 decimales, la suma en céntimos (≤ 5e15) es < 2^53 ≈ 9,007e15,
# es decir, la EAD total sigue siendo exacta al céntimo en float64.
EAD_MAXIMA = 1e10
DECIMALES = {"ead": 2, "pd": 8, "rho": 6, "severidad": 6}
# Johnson SU: Y = ξ + λ·sinh((Z−γ)/δ). El LCG da U ∈ [0,5/2^32, 1−0,5/2^32], luego |Z| ≤ 6,338.
# Con |γ| ≤ 10 y δ ≥ 0,05 el argumento de sinh es ≤ (6,338+10)/0,05 ≈ 327 < 710,48 (desbordamiento
# de sinh en float64), así que Y es siempre finito. |ξ| ≤ 20 mantiene la LGD central en
# [2·10⁻⁹, 1−2·10⁻⁹]; la logística satura a 0/1 exactos a partir de |Y| ≈ 37. λ ≤ 100 y δ ≤ 100:
# por encima la forma ya no cambia en la práctica (saturación o LGD casi constante).
SEVERIDAD_LIMITES = {
    # nombre: (mínimo, máximo, mínimo_inclusivo)
    "xi": (-20.0, 20.0, True),
    "lam": (0.0, 100.0, False),
    "gamma": (-10.0, 10.0, True),
    "delta": (0.05, 100.0, True),
}
# Cola de simulaciones: además de los 2 hilos de cálculo, como máximo esta cantidad de simulaciones
# en cola o ejecutándose a la vez (cada una retiene su cartera y reservará su vector de pérdidas).
MAX_SIMULACIONES_ACTIVAS = 8
# Cuerpo de las peticiones: el mayor es una carga CSV (≤ MAX_BYTES_CSV), más margen por el escapado JSON.
MAX_BYTES_PETICION = 2 * MAX_BYTES_CSV + 64_000
# Escenarios personalizados guardados
MAX_ESCENARIOS_PERSONALIZADOS = 100

# Escenarios base: CSV de referencia del informe (docs/escenarios).
DIR_ESCENARIOS = Path(os.environ.get(
    "CARTERA_ESCENARIOS_DIR", Path(__file__).resolve().parents[2] / "docs" / "escenarios"))
