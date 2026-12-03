# Metodología: modelo de riesgo y simulación

Estado: primera fase. Parámetros de severidad Johnson SU **no calibrados** (valores de arranque).

## 1. Modelo de incumplimiento (factor gaussiano)

- Activo latente: `X_i = √ρ_i·Z + √(1−ρ_i)·ε_i`, con `Z` y `ε_i` normales estándar independientes.
- Incumplimiento: `D_i = 1{X_i < Φ⁻¹(PD_i)}`, de modo que `P(D_i = 1) = PD_i`.
- Probabilidad condicional al factor: `p_i(z) = Φ((Φ⁻¹(PD_i) − √ρ_i·z)/√(1−ρ_i))`.
- Requisitos: `0 < PD_i < 1` y `0 ≤ ρ_i < 1`.

## 2. Severidad (LGD)

- `Y = ξ + λ·sinh((Z_LGD − γ)/δ)` con `λ > 0`, `δ > 0` (Johnson SU).
- `LGD = 1/(1 + exp(−Y))`, que sitúa la LGD en `[0, 1]`.
- Supuesto de independencia: `Z_LGD` es una normal independiente por crédito y escenario, distinta de `Z` y de `ε_i`.
- Saturación numérica: para `|Y|` grande la logística vale exactamente 0 o 1 en coma flotante. La saturación es **asimétrica**. Con los valores de arranque (ξ = γ = 0, λ = δ = 1, así que `Y = sinh(z)`):
  - Cola superior: `LGD = 1,0` exacto para `z ≳ 4,3`. En `z = 4` la LGD aún difiere de 1 en unos 10⁻¹².
  - Cola inferior: `LGD` sólo llega a `0,0` exacto para `z ≲ −8` (en `z = −7` vale aproximadamente 7·10⁻²³⁹). Para `z = −4` vale aproximadamente 1,4·10⁻¹².
  Un parámetro calibrado distinto cambiará estos umbrales. Las pruebas `backend/tests/test_modelo_casos_manuales.py` fijan este comportamiento.

## 3. Pérdidas

- `L_i = EAD_i · LGD_i · D_i`, `L = Σ_i L_i`.
- EAD determinista (supuesto).
- Severidad global: los mismos parámetros Johnson SU para toda la cartera (supuesto a confirmar).

## 4. Monte Carlo

- Por escenario se consumen `1 + 2n` uniformes del LCG en orden fijo: `U_0` (factor), `U_1..U_n` (ε), `U_{n+1}..U_{2n}` (LGD).
- Resultado independiente del tamaño de bloque y reproducible con la semilla.
- Por defecto: 100 000 escenarios, confianza 99 %.

## 5. Medidas de riesgo

- Pérdida esperada: media muestral de `L`.
- VaR: `VaR_α = L_(k)`, con `k = ⌈αN⌉`. Con empates la definición sigue siendo un valor observado.
- Expected Shortfall: `ES_α = VaR_α + Σ(L_s − VaR_α)⁺ / ((1−α)N)` (Rockafellar–Uryasev). Coincide con la integral de la función cuantil empírica sobre `[α, 1]` dividida entre `(1−α)`, y trata correctamente empates y `αN` no entero.

## 6. Validación

- Pérdida esperada: `E[L] = Σ EAD_i·PD_i·E[LGD]`. La igualdad exige independencia entre `D_i` y `LGD_i` (supuesto 2). `E[LGD]` se estima con una muestra independiente de un millón de valores.
- Generador LCG: χ² de uniformidad (100 intervalos), KS de uniformidad, KS de normalidad sobre `Φ⁻¹(U)` y Ljung–Box (10 rezagos), con α = 0,05 y corrección de Holm.

### Limitaciones de las pruebas

- χ² y KS solo verifican la distribución marginal; Ljung–Box verifica dependencia serial. Ninguna demuestra independencia estadística.
- No rechazar H0 con p > α no demuestra que la distribución sea perfecta.
- Los dos KS (uniformidad y normalidad) son equivalentes cuando la transformación `Φ⁻¹` es exacta: producen el mismo estadístico. Son dos verificaciones del mismo fenómeno, no dos evidencias independientes.
- Con varias pruebas al 5 % se esperan falsos rechazos; la corrección de Holm controla el error familiar.

## 7. Generador LCG

- `X(n+1) = (a·X(n) + c) mod m`, con `a = 1664525`, `c = 1013904223`, `m = 2³²`, semilla por defecto `123456789`.
- `U = (X + 1/2)/m`.
- Los LCG de baja calidad tienen defectos conocidos en bits de bajo orden; por eso las pruebas se aplican sobre uniformes completos, pero el generador no es una elección recomendada para aplicaciones criptográficas.
