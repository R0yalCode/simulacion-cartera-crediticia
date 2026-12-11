# Informe: interacción con el sistema y 3 escenarios de prueba

**Fecha:** 2026-12-04
**Objetivo:** (1) explicar cómo interactuar con la aplicación paso a paso y (2) definir tres escenarios
—**normal, bajo y banca rota**— con los valores exactos que hay que introducir, verificados
empíricamente ejecutando las simulaciones reales sobre el backend.

> Los tres escenarios se probaron con **100 000 escenarios, semilla 123 456 789 y nivel de
> confianza 0,99**. Las cifras de resultados son las que devolvió la aplicación en esas corridas.

---

## 1. Cómo se levanta el sistema

Dos terminales (el backend debe arrancar primero):

```bash
# Terminal 1 — Backend
source .venv/bin/activate
cd backend
python -m uvicorn app.main:app --port 8010        # el 8000 está ocupado por otro proyecto

# Terminal 2 — Frontend (en otra terminal)
cd frontend
API_PROXY=http://127.0.0.1:8010 npm run dev
```

Comprobación: `http://127.0.0.1:8010/api/v1/health` → `{"estado":"ok"}` y la app en
`http://localhost:5173`.

---

## 2. Mapa de interacción (qué hacer en cada página)

El menú lateral da acceso a 6 secciones. El flujo de trabajo completo es:

```
Cartera (preparar datos) → Simulación (configurar y ejecutar) → Resultados (leer) → Historial/Comparación (comparar)
```

| # | Página (ruta) | Qué hace el usuario | Qué debe mirar |
|---|---|---|---|
| 1 | **Dashboard** (`/`) | Punto de partida: resumen | Nº de carteras/simulaciones, VaR y ES de la última corrida. Si dice «No se pudo conectar con el backend», el backend no está levantado. |
| 2 | **Cartera** (`/carteras`) | (a) **Cargar cartera CSV** con columnas `identificador,EAD,PD,rho` (coma o punto y coma); o (b) **Crear cartera sintética** (10–1 000 créditos + semilla). Después selecciona una cartera de la lista | EAD total, **PD ponderada por EAD**, ρ medio y el etiquetado «SINTÉTICA – solo pruebas». Errores de fila se listan todos y la carga se rechaza. |
| 3 | **Modelos** (`/modelos`) | Consulta las fórmulas (LCG, Φ⁻¹, Vasicek, Johnson SU, VaR/ES) y los supuestos | Solo lectura. |
| 4 | **Validación del generador** (`/validacion`) | Ejecuta χ², KS (uniformidad y normalidad) y Ljung–Box sobre el LCG con la semilla elegida | p-valores originales y ajustados (Holm). Si rechaza, la simulación pedirá confirmación explícita. |
| 5 | **Simulación** (`/simulacion`) | Configura: **Cartera** (select), **Número de escenarios** (1 000–1 000 000), **Nivel de confianza** (0,95 / 0,99 / 0,995), **Semilla** (0–2³²−1) y **Severidad** ξ, λ, γ, δ. Pulsa **Ejecutar** | La barra de progreso se actualiza sola (cada 0,5 s). Al terminar abre solo los **Resultados**. |
| 6 | **Resultados** (`/resultados/:id`) | Lee los indicadores: E[L], desv., VaR, ES, mín/máx, frecuencia de incumplimiento, histograma, ECDF, convergencia y **verificación de E[L]** | VaR/ES vs. capital (ver §4). Las curvas de convergencia estabilizadas = número de escenarios suficiente. |
| 7 | **Historial** (`/historial`) y **Comparación** (`/comparacion`) | Selecciona de 2 a 4 corridas completadas y las compara lado a lado | Avisos si se mezclan carteras reales/sintéticas, si las carteras difieren o si se repite la semilla. |

**Restricciones que conviene conocer al interactuar:**

- Solo **un proceso** de Uvicorn (sin `--workers`): el progreso vive en memoria.
- Máximo **2 simulaciones simultáneas**; el resto espera en cola. Una simulación **idéntica**
  (misma cartera + misma configuración) se rechaza con aviso.
- Si `N·(1+2n) > 2³²`, la configuración se rechaza y la API indica el máximo de escenarios posible.
- Si la validación del generador rechaza H0 con la semilla elegida, aparece un aviso de calidad y hay
  que marcar la casilla de confirmación para poder ejecutar (en las tres corridas de este informe
  **no** apareció el aviso con la semilla 123 456 789).
- Todo es reproducible: misma semilla + misma cartera + mismos parámetros = mismos resultados.

---

## 3. Palancas del sistema: qué parámetro mueve qué

| Palanca | Dónde | Efecto sobre las pérdidas |
|---|---|---|
| **PD** (probabilidad de incumplimiento) | Cartera CSV (por crédito) | Proporcional a E[L]: más PD → más incumplimientos → más pérdida |
| **ρ** (correlación) | Cartera CSV (por crédito) | No sube mucho la media, pero **dispara la cola**: los incumplimientos se concentran → VaR y ES mucho mayores |
| **EAD** (exposición) | Cartera CSV (por crédito) | Escala lineal todas las pérdidas |
| **ξ** (localización de severidad) | Simulación | Sube la LGD media: ξ = −2 → E[LGD] = 0,18 · ξ = 0 → 0,50 · ξ = +1,5 → 0,76 · ξ = +2,5 → 0,87 · ξ = +3 → 0,90 |
| **λ, γ, δ** (escala/forma) | Simulación | λ↑ o γ↓ también suben la LGD; δ controla la dispersión |
| **Nivel de confianza** | Simulación | Solo mueve el cuantil: 0,95 → VaR 4,18 % / ES 5,81 %; 0,99 → 6,78 % / 8,53 %; 0,995 → 7,98 % / 9,76 % (cartera normal). **No cambia E[L]** |
| **Número de escenarios** | Simulación | Solo precisión/estabilidad de la estimación, no el nivel esperado |
| **Semilla** | Simulación | Reproducibilidad; cambia levemente los valores por muestreo |

**Conclusión práctica:** para provocar los tres escenarios hay que mover la **cartera** (PD y ρ vía CSV)
y la **severidad** (ξ). Los demás parámetros afinan la medición, no el régimen de pérdida.

---

## 4. Cómo se evalúa si la cartera «sube» o «fracasa»

Criterio de referencia usado en este informe: **patrimonio propio = 10 % de la EAD total**
(p. ej. 500 000 sobre una cartera de 5 M de exposición).

| Señal | Criterio |
|---|---|
| **Sano / escenario bajo** | VaR ≪ patrimonio |
| **Normal (límite)** | VaR < patrimonio pero ES cercano a él |
| **Banca rota** | VaR y ES **muy por encima** del patrimonio: la pérdida esperada en la cola destruye el capital |

---

## 5. Los tres escenarios (valores exactos a introducir)

### Escenario A — NORMAL (línea base)

**Paso 1 (Cartera):** botón **«Crear cartera sintética»** con:

| Campo | Valor |
|---|---|
| Número de créditos | **200** |
| Semilla | **123456789** |

*(Genera: EAD total 5 009 887,98 · PD ponderada 2,63 % · ρ medio 0,145)*

**Paso 2 (Simulación):**

| Parámetro | Valor |
|---|---|
| Cartera | la sintética recién creada |
| Número de escenarios | **100000** |
| Nivel de confianza | **0,99** |
| Semilla | **123456789** |
| Severidad ξ, λ, γ, δ | **0, 1, 0, 1** (valores por defecto) |

**Resultado obtenido:**

| Métrica | Valor | % de EAD |
|---|---|---|
| Pérdida esperada E[L] | 65 886 | **1,32 %** |
| Desviación estándar | 73 018 | 1,46 % |
| VaR 99 % | 339 818 | **6,78 %** |
| ES 99 % | 427 293 | **8,53 %** |
| Pérdida máxima observada | 992 511 | 19,81 % |
| Frecuencia de incumplimiento | 2,61 % (5,2 créditos/escenario) | — |

→ VaR y ES por debajo del patrimonio de referencia (10 %): **cartera viable, escenario normal.**

---

### Escenario B — BAJO (cartera sana, pérdidas mínimas)

**Paso 1 (Cartera):** **«Cargar cartera CSV»** con el archivo
[`docs/escenarios/escenario_bajo.csv`](../escenarios/escenario_bajo.csv) (200 créditos;
PD entre 0,4 % y 1,2 %, ρ entre 0,03 y 0,08).

*(Genera: EAD total 5 020 061,58 · PD ponderada 0,80 % · ρ medio 0,056)*

**Paso 2 (Simulación):**

| Parámetro | Valor |
|---|---|
| Cartera | «ESCENARIO BAJO - cartera sana» |
| Número de escenarios | **100000** |
| Nivel de confianza | **0,99** |
| Semilla | **123456789** |
| Severidad **ξ** | **−2** (λ = 1, γ = 0, δ = 1) → E[LGD] ≈ 0,18 |

**Resultado obtenido:**

| Métrica | Valor | % de EAD |
|---|---|---|
| Pérdida esperada E[L] | 7 280 | **0,15 %** |
| Desviación estándar | 10 303 | 0,21 % |
| VaR 99 % | 46 550 | **0,93 %** |
| ES 99 % | 57 123 | **1,14 %** |
| Pérdida máxima observada | 106 728 | 2,13 % |
| Frecuencia de incumplimiento | 0,81 % (1,6 créditos/escenario) | — |

→ Con severidad por defecto (ξ = 0) daría E[L] = 0,40 %, VaR = 2,03 %, ES = 2,46 %: sigue siendo
muy bajo. **La cartera «sube» y las pérdidas son casi nulas.**

---

### Escenario C — BANCA ROTA (cartera deteriorada, quiebra)

**Paso 1 (Cartera):** **«Cargar cartera CSV»** con el archivo
[`docs/escenarios/escenario_banca_rota.csv`](../escenarios/escenario_banca_rota.csv) (200 créditos;
PD entre 7 % y 16 %, ρ entre 0,45 y 0,75).

*(Genera: EAD total 4 797 527,63 · PD ponderada 11,39 % · ρ medio 0,600)*

**Paso 2 (Simulación):**

| Parámetro | Valor |
|---|---|
| Cartera | «ESCENARIO BANCA ROTA - cartera deteriorada» |
| Número de escenarios | **100000** |
| Nivel de confianza | **0,99** |
| Semilla | **123456789** |
| Severidad **ξ** | **2,5** (λ = 1, γ = 0, δ = 1) → E[LGD] ≈ 0,87 |

**Resultado obtenido:**

| Métrica | Valor | % de EAD |
|---|---|---|
| Pérdida esperada E[L] | 477 909 | **9,96 %** |
| Desviación estándar | 758 361 | 15,81 % |
| VaR 99 % | 3 426 275 | **71,42 %** |
| ES 99 % | 3 719 835 | **77,54 %** |
| Pérdida máxima observada | 4 262 792 | **88,85 %** |
| Frecuencia de incumplimiento | 11,40 % (22,8 créditos/escenario) | — |

→ VaR = 71 % y ES = 78 % de la exposición, muy por encima del patrimonio de 10 %:
**quiebra demostrada.** Aun con severidad por defecto (ξ = 0) bastaría: E[L] = 5,74 %,
VaR = 41,15 %, ES = 44,90 % — la cartera ya es insolvente por la sola PD y ρ.

---

## 6. Tabla resumen (las tres corridas, mismas condiciones)

| Métrica (% de EAD) | **A: NORMAL** | **B: BAJO** | **C: BANCA ROTA** |
|---|---|---|---|
| Cartera | sintética 200 (seed 123456789) | CSV `escenario_bajo.csv` | CSV `escenario_banca_rota.csv` |
| PD ponderada | 2,63 % | 0,80 % | 11,39 % |
| ρ medio | 0,145 | 0,056 | 0,600 |
| Severidad ξ (E[LGD]) | 0 (0,50) | −2 (0,18) | 2,5 (0,87) |
| **E[L]** | **1,32 %** (65 886) | **0,15 %** (7 280) | **9,96 %** (477 909) |
| **VaR 99 %** | **6,78 %** (339 818) | **0,93 %** (46 550) | **71,42 %** (3 426 275) |
| **ES 99 %** | **8,53 %** (427 293) | **1,14 %** (57 123) | **77,54 %** (3 719 835) |
| Pérdida máxima | 19,81 % | 2,13 % | 88,85 % |
| **Veredicto (patrimonio 10 %)** | **Viable, normal** | **Muy sano** | **BANCA ROTA** |

Separación entre escenarios: el VaR va de **0,93 % → 6,78 % → 71,42 %** de la EAD (factores ~7 y ~10).

---

## 7. Variantes útiles para ampliar la evaluación

| Qué probar | Cómo | Efecto medido |
|---|---|---|
| Sensibilidad al nivel de confianza | Misma cartera A, confianza 0,95 / 0,99 / 0,995 | VaR 4,18 % / 6,78 % / 7,98 %; ES 5,81 % / 8,53 % / 9,76 %; E[L] inalterada (1,32 %) |
| Solo correlación, sin severidad | Cartera C con ξ = 0 | E[L] 5,74 %, VaR 41,15 %, ES 44,90 % (ya insolvente) |
| Solo calidad crediticia, sin cola | Cartera B con ξ = 0 | E[L] 0,40 %, VaR 2,03 %, ES 2,46 % |
| Comparar los tres | Historial → seleccionar las 3 corridas → comparación | Indicadores lado a lado, ECDF superpuestas y estabilidad de VaR/ES |

---

## 8. Notas y advertencias

1. **Los parámetros de severidad no están calibrados** (aviso propio del proyecto): sirven para
   demostrar regímenes de pérdida, no para decisiones reales de riesgo.
2. Las carteras sintéticas están etiquetadas «SINTÉTICA – solo pruebas»; las CSV cargadas se
   declaran de origen **real** aunque sean de prueba — el sistema avisa si se mezclan en la comparación.
3. Los CSV de este informe están en [`docs/escenarios/`](../escenarios/) y se pueden subir tal cual
   desde la página **Cartera**.
4. Reproducibilidad: conservar semilla 123 456 789 y 100 000 escenarios para repetir exactamente
   estas cifras; con menos escenarios el VaR/ES oscila ligeramente.
5. Verificación interna: en las tres corridas la aplicación comparó E[L] simulada con
   Σ EAD·PD·E[LGD] (muestra de 1 M de valores) sin rechazar la tolerancia de 4 errores estándar.
