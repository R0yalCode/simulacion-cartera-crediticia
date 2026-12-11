# Límites y política numérica de las entradas

Este documento justifica cada límite que aplica el sistema a las entradas numéricas. La definición
única está en `backend/app/config.py` y `backend/app/validation/entradas.py` (tabla `REGLAS`). La API
la publica en `GET /api/v1/limits` y el frontend (`frontend/src/utils/validacion.ts`) valida con esos
mismos valores. **El backend es la autoridad final**: valida de nuevo todo lo que recibe, venga o no de
la interfaz.

## 1. Tabla de dominios y límites

| Variable | Dominio aceptado | Decimales máx. | Tipo | Dónde se introduce |
|---|---|---:|---|---|
| PD | 0 < PD < 1 | 8 | decimal | CSV de cartera |
| ρ (rho) | 0 ≤ ρ < 1 | 6 | decimal | CSV de cartera |
| EAD | 0 < EAD ≤ 10 000 000 000 | 2 | decimal | CSV de cartera |
| LGD | 0 ≤ LGD ≤ 1 | — | resultado del modelo | (no es entrada; se garantiza por construcción y se prueba) |
| Nivel de confianza | 0,95; 0,99; 0,995 | — | lista cerrada | Simulación |
| Número de escenarios | 1 000 – 1 000 000 | 0 | entero | Simulación |
| Semilla | 0 – 4 294 967 295 (2³² − 1) | 0 | entero | Simulación y cartera sintética |
| Nº de créditos sintéticos | 10 – 1 000 | 0 | entero | Cartera sintética |
| Nº de créditos por CSV | ≤ 5 000 | — | — | CSV de cartera |
| ξ (Johnson SU) | −20 ≤ ξ ≤ 20 | 6 | decimal | Simulación |
| λ (Johnson SU) | 0 < λ ≤ 100 | 6 | decimal | Simulación |
| γ (Johnson SU) | −10 ≤ γ ≤ 10 | 6 | decimal | Simulación |
| δ (Johnson SU) | 0,05 ≤ δ ≤ 100 | 6 | decimal | Simulación |
| Además: N·(1 + 2n) ≤ 2³² | — | — | restricción conjunta | Simulación (N escenarios, n créditos) |

## 2. Política de representación (todas las variables)

Cada número pasa, en este orden, por:

1. **Literal decimal estricto.** No se aceptan `NaN`, `Infinity`, `-Infinity`, hexadecimales ni
   separadores `_`. En la interfaz tampoco se acepta notación científica.
2. **Longitud ≤ 32 caracteres.** Acota el coste de analizar el literal; un entero de miles de cifras se
   rechaza (422) sin llegar a convertirse.
3. **≤ 15 cifras significativas.** Un `float64` garantiza 15 cifras decimales exactas. Con más, la
   conversión redondea en silencio: `0.999999999999999999` se convertiría en `1.0`, de modo que el
   valor que llega al modelo no sería el que escribió el usuario. Se rechaza en lugar de redondear.
   En la API esta comprobación se hace sobre el **texto original del JSON**, antes de que `json.loads`
   lo convierta a `float` (dependencia `_verificar_numeros` en `api/rutas.py`).
4. **Finito.** `1e9999` se rechaza como «fuera de los límites representables».
5. **Dominio de la variable** (tabla anterior). Los extremos abiertos son estrictos: PD = 0, PD = 1 y
   ρ = 1 se rechazan; ρ = 0 se acepta.
6. **Decimales máximos** de la variable (ceros finales no cuentan: `0,50` tiene 1 decimal).

Ningún valor inválido se recorta ni se redondea para volverlo válido. Los enteros son estrictos: no se
aceptan como texto (`"5000"`), como decimal (`1000.0`) ni como booleano. Los campos desconocidos se
rechazan (`extra="forbid"`), así que una petición no puede colar parámetros no previstos.

## 3. Justificación de los límites propios

### Precisión decimal
- **PD: 8 decimales** (resolución 10⁻⁸ = 0,000001 %): muy por debajo de cualquier PD con sentido
  económico; Φ⁻¹(PD) es estable en todo (10⁻⁸, 1 − 10⁻⁸).
- **ρ: 6 decimales**: la correlación de activos se calibra con 2–3 cifras; 6 deja margen sin admitir
  ruido de máquina.
- **EAD: 2 decimales** (céntimos).
- **Severidad: 6 decimales**: los parámetros de forma no ganan nada con más resolución.

### EAD ≤ 10¹⁰
Con como máximo 5 000 créditos de 10¹⁰ con 2 decimales, la suma en céntimos es ≤ 5·10¹⁵ < 2⁵³ ≈ 9,007·10¹⁵:
la EAD total y las pérdidas por escenario siguen siendo exactas al céntimo en `float64`.

### Parámetros Johnson SU
La severidad es Y = ξ + λ·sinh((Z − γ)/δ) y LGD = logística(Y).
- El LCG produce U ∈ [0,5/2³², 1 − 0,5/2³²], así que **|Z| ≤ 6,338**.
- `sinh` desborda en `float64` a partir de un argumento ≈ 710,48. Con **|γ| ≤ 10 y δ ≥ 0,05** el
  argumento es ≤ (6,338 + 10)/0,05 ≈ 327: **Y es siempre finito** para cualquier Z posible.
- **|ξ| ≤ 20** mantiene la LGD central en [2·10⁻⁹, 1 − 2·10⁻⁹]; la logística satura a 0 o 1 exactos
  a partir de |Y| ≈ 37, así que valores mayores no cambian nada salvo ocultar errores de entrada.
- **λ ≤ 100 y δ ≤ 100**: por encima la forma de la LGD ya no cambia en la práctica (saturación o LGD
  casi constante).
- λ > 0 y δ > 0 son condiciones del propio modelo.

`ParametrosSeveridad` (dominio) repite la comprobación de rango, por lo que ni una llamada interna
puede llevar parámetros fuera de estos límites a las fórmulas. Las esquinas de este rango se prueban
en `test_esquinas_de_severidad_no_desbordan_y_lgd_en_0_1`.

### Escenarios, créditos y LCG
- Cada escenario consume 1 + 2n uniformes (factor sistémico, idiosincrático y severidad por crédito).
  El LCG (a = 1664525, c = 1013904223, m = 2³²) tiene periodo 2³²; si N·(1 + 2n) > 2³² la secuencia se
  repetiría y los escenarios dejarían de ser independientes, así que la configuración se rechaza antes
  de encolarla, indicando el máximo de escenarios para esa cartera. Se comprueba al ejecutar, al
  preparar un escenario base y al guardar un escenario personalizado.
- 1 000 000 de escenarios ocupan 8 MB por vector de pérdidas; el límite evita resultados de cientos de MB.

## 4. Protección del motor ante configuraciones costosas

| Riesgo | Protección |
|---|---|
| Matriz N × n completa en memoria | Procesamiento **por bloques**: b = clamp(⌊2 000 000/(1 + 2n)⌋, 256, 5 000) escenarios por bloque (≤ 16 MB de uniformes). El tamaño de bloque no altera el resultado. |
| Cuerpos HTTP enormes | Middleware `LimiteCuerpo`: 413 si `Content-Length` > 4 064 000 bytes, o si se superan al recibir por bloques (sin `Content-Length`). |
| CSV enorme | ≤ 2 000 000 bytes y ≤ 5 000 créditos; se corta al superar el máximo de filas. |
| Muchas simulaciones a la vez | 2 hilos de cálculo; como máximo **8** simulaciones en cola o ejecutándose (409 `cola_llena`); simulaciones idénticas simultáneas rechazadas (409). |
| Escenarios personalizados ilimitados | Máximo 100 guardados; nombre ≤ 80 caracteres, descripción ≤ 300. |
| Personalizado que evade límites | Se guarda con el mismo esquema `ConfiguracionSimulacion` que la ejecución y además se comprueba cartera y capacidad del LCG; al ejecutarlo se valida de nuevo. |

## 5. Respuestas de error

- **422** con `{"codigo": "dato_invalido", "mensaje", "errores": [{"campo", "mensaje"}]}`; el campo
  usa la ruta completa (`severidad.lam`) y el mensaje incluye el rango permitido. El frontend coloca
  cada error bajo su campo.
- **413** para cuerpos demasiado grandes; **409** para cola llena, duplicadas o nombres repetidos;
  **404** para carteras o escenarios inexistentes.
