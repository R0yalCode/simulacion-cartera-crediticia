# PLAN R3 CORREGIDO — Modernización Liquid Glass con simulación en tiempo real

| Campo | Valor |
|---|---|
| Proyecto | `simulacion-cartera-crediticia` |
| Base | `main` en `9ff375b`; referencia: `AUDITORIA_Y_PLAN_MODERNIZACION_LIQUID_GLASS.md` (sin versionar, se conserva intacto) |
| Versión del plan | 6.3 (2026-12-09): D8 definitiva «Graphite & Petroleum Blue» y revisiones A1-R2 y A7-R2. El resto de la versión 6.2 no cambia |
| Estado | **Aprobado** por R0yalCode el 2026-12-08 («AUTORIZO LA IMPLEMENTACIÓN DEL PLAN R3, VERSIÓN 6»). El avance de cada tarea se registra en la bitácora local, no en este documento |
| Ubicación definitiva (D12) | `docs/planes/PLAN_R3_CORREGIDO.md`. Es viable: `docs/` ya existe (`docs/metodologia/`) y `docs/planes/` se creará. Se copiará allí solo tras la autorización, en su **versión sin correos** (§2B) |
| Condición para empezar | Cumplida el 2026-12-08 |

**Copias de este plan:**

| Copia | Correos | Dónde |
|---|---|---|
| De trabajo | Contiene los correos literales del §2A | Fuera del repositorio. Al implementar, en `.git/PLAN_R3_CORREGIDO.literal.md`, junto a la política local |
| Versionada (esta) | Los correos se sustituyen por «correo registrado en la política local» | `docs/planes/PLAN_R3_CORREGIDO.md` |

Convenciones:

- **[VERIFICADO]**: comprobado en esta revisión ejecutando código del repositorio desde un directorio temporal, fuera del árbol de trabajo. Los scripts y salidas están en el Anexo B.
- **[PLANIFICADO]**: no existe todavía.
- Los integrantes se identifican por su usuario de GitHub. Los correos solo aparecen en el §2A de la copia de trabajo y en la política local de `.git/`.

**Convención de rutas** (comprobada contra el árbol real el 2026-12-08). Para abreviar, las tablas usan rutas relativas:

| Prefijo omitido | Se aplica a | Ejemplos |
|---|---|---|
| `backend/app/` | `api/`, `domain/`, `generators/`, `repositories/`, `risk/`, `services/`, `simulation/`, `validation/`, `main.py`, `config.py`, `errores.py` | `simulation/montecarlo.py` → `backend/app/simulation/montecarlo.py` |
| `backend/` | `tests/test_*.py`, `tests/fixtures/` | `tests/test_capacidad.py` → `backend/tests/test_capacidad.py` |
| `frontend/src/` | `charts/`, `components/`, `content/`, `hooks/`, `layouts/`, `pages/`, `services/`, `types/`, `utils/`, `App.tsx`, `index.css` | `charts/graficos.tsx` → `frontend/src/charts/graficos.tsx` |
| `frontend/` | `tests/*.test.ts(x)`, `index.html`, `package.json`, `package-lock.json` | `tests/simulacion.test.tsx` → `frontend/tests/simulacion.test.tsx` |

**Regla de desambiguación:** `services/` y `tests/` existen en el backend y en el frontend. La extensión decide: `.py` → `backend/app/` (o `backend/` para `tests/`); `.ts`/`.tsx`/`.css` → `frontend/src/` (o `frontend/` para `tests/`). Por ejemplo, `services/api.ts` es `frontend/src/services/api.ts` y `services/casos_uso.py` es `backend/app/services/casos_uso.py`.

**Carpetas:**

- **Existen:** `frontend/src/charts/`, `frontend/src/components/`, `frontend/src/hooks/` (vacía), `docs/metodologia/`.
- **Se crearán:** `frontend/src/components/{ui,simulacion,modelos}/`, `frontend/src/content/`, `backend/tests/fixtures/`, `docs/planes/`.
- **No existe y no se usa:** `frontend/src/components/charts/`. Las gráficas viven en `frontend/src/charts/`.

---

## 1. Decisiones incorporadas

| ID | Decisión | Concreción en este plan |
|---|---|---|
| D1 | Autoría centralizada | §2 y política v3 (propuesta en un archivo aparte) |
| D2 | SSE como mecanismo principal, polling como respaldo | `GET /simulations/{id}/stream` + `GET /simulations/{id}/progress` con el mismo contrato (§5) |
| D3 | Rechazar las simulaciones que superen el periodo 2³² | Rechazo con 422 si `N·(1+2n) > 2³²`, verificado en §4.1. Se documenta que **un periodo completo no demuestra independencia estadística**: solo garantiza que no se reutilizan valores. La calidad la evalúan, de forma limitada, las pruebas χ², KS y Ljung–Box |
| D4 | KaTeX | Componente `Formula`, con salida accesible (MathML de KaTeX) |
| D5 | Inter local | `@fontsource-variable/inter`, sin peticiones a terceros |
| D6 | Simulación como inicio | La ruta `/` muestra la simulación; el Panel sigue en el menú |
| D7 | Exportación CSV por su utilidad | Dos unidades funcionales (C15 y C16, §6.3), cada una con su uso concreto |
| D8 | Identidad **Graphite & Petroleum Blue** (definitiva, aprobada por R0yalCode el 2026-12-09) | Tema oscuro sobrio con Liquid Glass refinado: fondo grafito liso sin gradientes, tarjetas grafito ligeramente translúcidas, bordes finos, sombras naturales, desenfoque moderado y radios moderados. Acento único azul acero; colores semánticos apagados (VaR acero continuo, ES ámbar discontinuo, E[L] petróleo, incumplimiento terracota, éxito salvia, error rojo apagado). WCAG AA. Historial de D8: oscuro (2026-12-08) → claro (A1-R1/A7-R1) → gris (solo vista previa, no implementado) → Graphite & Petroleum Blue (A1-R2/A7-R2) |
| D9 | CTA al terminar | Sin redirección automática; botones «Ver resultados completos» y «Comparar» |
| D10 | Conservar el trabajo anterior | No se tocan los worktrees `../r2-worktrees/*`, las ramas R2, el documento de auditoría ni los registros existentes. La bitácora solo recibe **filas nuevas** de R3 |
| D11 | E[L]: cerrada sin cambios de código | **Cerrada** (R0yalCode, 2026-12-08). No se modifican el motor, el LCG ni el cálculo de referencia de E[L]. El solapamiento se documenta como **nota técnica** en C11 (§6.3). La evidencia está en §4.4 y en `R3_verificaciones/d11/INFORME_D11.md`; C6 la automatiza como prueba. Ampliar los diagnósticos es trabajo **opcional posterior** y no bloquea |
| D12 | Ubicación del plan | `docs/planes/PLAN_R3_CORREGIDO.md` (tarea P0, §7) |

---

## 2. Autoría y flujo de trabajo (D1)

1. **Ejecución centralizada.** Claude Code implementa desde el equipo de R0yalCode, en ramas locales `feature/r3-*`.
2. **Author y Committer: R0yalCode**, con la identidad Git ya configurada en el repositorio. No se usa `--author`, no se toca la configuración global y no se alteran las identidades registradas.
3. **Coautoría.** Formato y correspondencias según §2A, que prevalece sobre cualquier otra indicación de este plan.
   - El responsable de una tarea asignada a Dan-San837, BrTrl3, 7777-C o Anthony-YP es el candidato a coautor de su commit, pero **ser responsable no equivale a haber contribuido**: el trailer solo se añade con contribución sustancial registrada (§2.4) y autorización de privacidad (§2.10).
   - Lleva varias líneas `Co-authored-by` solo si varios integrantes hicieron contribuciones sustanciales al mismo commit.
   - Nunca se añaden coautores de forma automática.
   - Las tareas de R0yalCode y los merges de integración no llevan coautor, salvo que haya una contribución sustancial registrada.
4. **Participación verificable antes del commit.** El trailer de cada coautor solo se añade si ese integrante ha hecho, sobre ese commit, al menos una de estas cosas: revisión técnica del diff, validación de las pruebas de aceptación, una corrección o una decisión de diseño documentada. La misma regla vale para un segundo coautor.
   - **Mecanismo:** R0yalCode le entrega el diff de la tarea (`git diff develop...feature/r3-x -- <archivos>`) y la salida de las pruebas. El responsable devuelve su revisión o conformidad.
   - La bitácora registra: tipo de participación, fecha, medio y observaciones atendidas.
   - **Si no hay contribución registrada, el commit se crea igualmente, sin trailer** (política v3.1 §2.7). No se reescribe el historial para añadir coautores después: ese commit queda sin coautoría.
5. **Claude Code** no figura como autor, committer ni coautor.
6. **Control.** R0yalCode conserva el control de commits, merges a `develop`, `develop → main` y publicación en GitHub. Claude no hace `push` ni merges a `main`, y pide confirmación antes de cada merge a `develop`.
7. **Política local.** La v2 (§2.3) prescribe `--author` del responsable, lo que contradice este procedimiento. Se propone la **v3**: el borrador está en `POLITICA_LOCAL_v3_PROPUESTA.md`, sin correos. Al aplicarla se copia la tabla de identidades de la v2 sin cambios, y la v2 se conserva como `.git/LOCAL_TEAM_POLICY.md.anterior-v2`. Solo se aplica tras la autorización.
8. **Verificación local de trailers.** Antes de cada merge y antes de pedir autorización para publicar:
   - `git log --format='%(trailers:key=Co-authored-by)'` sobre los commits de la rama;
   - cada línea debe coincidir carácter a carácter con la tabla 2 del §2A y con el §1 de la política local.

   Que GitHub reconozca a los coautores **no se afirma** hasta comprobarlo tras un `push` autorizado.
9. **Direcciones `noreply` de GitHub.** No se usan, salvo decisión expresa de R0yalCode. Los correos registrados no se cambian ni se sustituyen por direcciones inventadas.
   - **Investigación hecha el 2026-12-08**, solo lectura, con la API pública de GitHub (`gh api users/<usuario>`):
     - las cinco cuentas existen, son de tipo `User` y figuran como **colaboradoras** de `R0yalCode/simulacion-cartera-crediticia`;
     - GitHub asigna a cada cuenta una dirección `ID+usuario@users.noreply.github.com`, derivada de su identificador numérico.

     | Usuario | ID de la cuenta | Dirección `noreply` candidata (no aplicada) |
     |---|---|---|
     | Dan-San837 | 158290540 | (no se versiona; derivable del ID) |
     | BrTrl3 | 112989791 | (no se versiona; derivable del ID) |
     | 7777-C | 197119243 | (no se versiona; derivable del ID) |
     | Anthony-YP | 170466860 | (no se versiona; derivable del ID) |
   - **Qué falta para darlas por verificadas:**
     1. que cada integrante confirme que esa cuenta es la suya;
     2. tu aprobación para usarla en lugar del correo registrado.

     No se puede comprobar desde aquí que la persona detrás de cada cuenta sea el integrante; solo que la cuenta existe y colabora en el repositorio.
10. **Autorización de privacidad (decisión 6 de R0yalCode; política v3.1 §2.6–§2.7).** Ningún commit lleva el trailer de un integrante si no consta **una** de estas dos cosas:
    - (a) su consentimiento explícito para publicar su correo registrado;
    - (b) tu aprobación de su dirección `noreply`, con la cuenta confirmada.

    Sin esa autorización, R0yalCode crea el commit como autor y committer **sin** `Co-authored-by`; la falta de coautoría no detiene la implementación. Como el historial no se reescribe, el trailer ya no podrá añadirse a ese commit. La bitácora registra qué opción eligió cada integrante y en qué fecha.

---

## 2A. Formato obligatorio de commits y coautorías (texto literal de R0yalCode)

> Este apartado se incorpora literalmente y sustituye cualquier instrucción anterior de este plan que contradiga este formato.
>
> **Única modificación posterior, por decisión A de R0yalCode (revisión del 2026-12-08):** la ruta del primer ejemplo decía `frontend/src/components/charts/`, que no existe. Se sustituye por archivos reales de `frontend/src/charts/`.

1. Formato obligatorio
Cada commit debe seguir esta estructura:
```
tipo(área): descripción breve del cambio

Descripción de lo implementado y validado.

Co-authored-by: NombreDelIntegrante <correo@dominio.com>
```

La identidad de R0yalCode será la del autor principal del commit. No se debe sustituir por la identidad del coautor.

2. Correspondencia de coautores por integrante

| Responsable de la tarea | Coautoría que debe utilizarse |
|---|---|
| Dan-San837 | `Co-authored-by: Dan-San837 <correo registrado en la política local>` |
| BrTrl3 | `Co-authored-by: BrTrl3 <correo registrado en la política local>` |
| 7777-C | `Co-authored-by: 7777-C <correo registrado en la política local>` |
| Anthony-YP | `Co-authored-by: Anthony-YP <correo registrado en la política local>` |

3. Asignación según las tareas del proyecto

| Integrante | Área | Commits en los que corresponde incluirlo |
|---|---|---|
| R0yalCode | Backend e integración | Autor principal de sus commits y de los commits centralizados que realice |
| Dan-San837 | Interfaz y navegación | Cambios de interfaz, formularios, navegación y accesibilidad |
| BrTrl3 | Motor de simulación | Cambios del LCG, bloques adaptativos, observador y rendimiento |
| 7777-C | Visualización | Implementación de gráficos, actualizaciones y visualización de resultados |
| Anthony-YP | Modelos y documentación | Fórmulas, modelos matemáticos, explicaciones y documentación |

Si un commit contiene contribuciones sustanciales de varios integrantes, puede incluir varias líneas Co-authored-by, una por cada coautor que corresponda.

4. Ejemplo de commit
Supongamos que se implementa el módulo de gráficos asignado a 7777-C:
```
git add frontend/src/charts/graficos.tsx frontend/src/charts/TarjetaGrafica.tsx
git commit \
  -m "feat(charts): implementar gráficos de resultados en tiempo real" \
  -m "Incorpora visualizaciones de VaR, ES y evolución de pérdidas." \
  -m "Co-authored-by: 7777-C <correo registrado en la política local>"
```

Otro ejemplo, para una tarea de modelos matemáticos de Anthony-YP:
```
git commit \
  -m "docs(models): documentar el modelo de Vasicek y Johnson SU" \
  -m "Añade las expresiones matemáticas y sus explicaciones." \
  -m "Co-authored-by: Anthony-YP <correo registrado en la política local>"
```

5. Reglas que Claude debe cumplir
1. R0yalCode debe permanecer como autor principal en los commits centralizados.
2. Cada integrante debe aparecer como coautor únicamente en los commits relacionados con sus tareas y en los que haya realizado una contribución sustancial.
3. No incluir coautores de forma automática en todos los commits.
4. No utilizar --author para sustituir a R0yalCode por otro integrante.
5. Mantener los correos exactamente como aparecen en la tabla.
6. Comprobar que GitHub reconozca las coautorías mediante los trailers Co-authored-by.
7. No modificar la configuración global de Git.

### 2B. Cómo se aplica el §2A en este plan (notas operativas, no modifican el §2A)

- **Rutas (decisión A):**
  - Las gráficas están en `frontend/src/charts/`. **No se usa `frontend/src/components/charts/`**, porque no existe.
  - Antes de cada commit se revisa el diff y se añaden **solo** los archivos de la tarea, nombrándolos uno a uno según el §6. No se añaden carpetas enteras.
- **Coautor de cada tarea:** se asigna según la columna «Resp.» del §6 y la tabla 3 del §2A. La contribución sustancial de cada coautor se registra en la bitácora antes del commit (§2.4).
- **Comprobación local de los trailers (decisión B), antes de integrar y antes de publicar:**
  - `git log --format='%(trailers:key=Co-authored-by)'` debe mostrar exactamente las líneas de la tabla 2.
  - `git interpret-trailers --parse` sobre el mensaje no debe dar errores.
  - El trailer va en el último párrafo, sin líneas añadidas detrás.
  - Comprobado el 2026-12-08 en un repositorio temporal desechable: el primer ejemplo produce un trailer que Git reconoce.
- **Comprobación en GitHub (decisión B):** que GitHub muestre a los coautores **solo se puede verificar después de un `push` autorizado** por R0yalCode. Hasta entonces la verificación es solo local, y no se afirmará que GitHub los reconoce.
- **Privacidad en GitHub (decisión D):**
  - Los trailers `Co-authored-by` forman parte del mensaje del commit. Al publicar los commits, los correos de la tabla 2 **quedan visibles públicamente** en el historial de GitHub, uno de ellos personal, y no se pueden retirar sin reescribir el historial publicado, cosa que la política prohíbe.
  - Cada integrante debe dar su consentimiento explícito **antes de que se cree el primer commit** con su trailer, no solo antes del `push` (§2.10). La otra opción es una dirección `noreply` aprobada.
  - Los correos registrados no se cambian ni se sustituyen por otros inventados.
  - Las direcciones `noreply` de GitHub solo se usarían con autorización de R0yalCode y después de comprobar que cada una corresponde a la cuenta real del integrante.
- **Copia versionada del plan (decisión C, D12):** la política local (§8) prohíbe incluir correos en documentos versionados.
  - En `docs/planes/PLAN_R3_CORREGIDO.md`, cada correo de la tabla 2 y de los ejemplos se sustituye por `correo registrado en la política local`, conservando los usuarios y el formato. Ejemplo: `Co-authored-by: Dan-San837 <correo registrado en la política local>`.
  - Antes de commitearla se comprueba con el procedimiento del §7 (P0) que no contiene ningún correo real.
  - Los correos exactos permanecen solo en `.git/LOCAL_TEAM_POLICY.md` y en `.git/PLAN_R3_CORREGIDO.literal.md`, que no se versionan ni se publican.

---

## 3. Responsabilidades (rotación respecto a R2)

| Integrante | Área en R3 |
|---|---|
| Integrante | Área en R3 | Tareas | ¿Coautor en sus commits? |
|---|---|---|---|
| **R0yalCode** | Coordinación e integración; backend de instantáneas, registro de simulaciones, SSE y cancelación; cliente SSE (contrato del flujo); errores 422 | A13, A14, A15, B1, B2, B3, B4, C14 + integración | No: es el autor principal |
| **Dan-San837** | Interfaz Liquid Glass, pantalla de simulación, formularios, navegación y accesibilidad | A1, A2, A3, B7, B8, B9, C1, C2, C3 | Sí: Dan-San837 |
| **BrTrl3** | Motor de simulación, LCG, observador, bloques adaptativos, cadencia y rendimiento; verificación de coherencia y reproducibilidad del motor | A4, A5, A6, B5, B6, C4, C6, C13 | Sí: BrTrl3 |
| **7777-C** | Gráficas, actualización en vivo y visualización de resultados; exportación CSV de resultados | A7, A8, A9, B10, B11, B12, C7, C8, C15 | Sí: 7777-C |
| **Anthony-YP** | Modelos matemáticos, fórmulas, explicaciones de los métodos y documentación; CSV de pérdidas para recalcular VaR y ES | A10, A11, A12, B13, B14, B15, C10, C11, C12, C16 | Sí: Anthony-YP |

---

## 4. Verificaciones previas (resultados) [VERIFICADO]

### 4.1 Consumo exacto de números aleatorios por escenario

**Todos los usos de `LCG(` y `simular(` en `backend/app`:**

| Camino | Archivo | Consumo | ¿Pertenece a la simulación? |
|---|---|---|---|
| Motor | `simulation/montecarlo.py:60` | `LCG(semilla)` y, por bloque, `uniformes(b·(1+2n))` | **Sí: único** |
| Validación del generador | `validation/pruebas_generador.py:169` | `LCG(semilla).uniformes(100 000)` | No (instancia propia; analiza el inicio del mismo flujo) |
| Referencia E[L] | `validation/montecarlo.py:32` | `LCG((semilla+7919) mod 2³²).uniformes(10⁶)` | No (otra instancia; ver §4.4) |
| Cartera sintética | `domain/sintetica.py:16` | `LCG(semilla_cartera).uniformes(3n)` | No |
| Orquestación | `services/casos_uso.py:169` | única llamada a `simular()` | — |

**Orden por escenario**, del código y comprobado: `reshape(b, 1+2n)` en orden de filas. La columna 0 da `Z`, las columnas 1..n dan `ε_i` y las columnas n+1..2n dan `Z_LGD,i`.

**Medición** (V1): se contó cada llamada a `uniformes()` sustituyendo la clase LCG del motor por una subclase contadora.

| n | N | bloque | instancias LCG | consumidos | N(1+2n) | estado final = referencia secuencial |
|---|---|---|---|---|---|---|
| 1 | 1 000 | 10 000 | 1 | 3 000 | 3 000 | sí |
| 37 | 3 001 | 777 | 1 | 225 075 | 225 075 | — (demasiado largo para la referencia) |
| 200 | 2 500 | 256 | 1 | 1 002 500 | 1 002 500 | — |
| 5 | 10 | 1 | 1 | 110 | 110 | sí |

**Conclusión:** una simulación consume exactamente **K = N·(1+2n)** valores `X(1)…X(K)`, con `X(0) = semilla`. Hay reutilización si y solo si K > 2³², así que **K = 2³² está permitido**. Límites: con N = 10⁶, n ≤ 2 146; con n = 5 000, N ≤ 429 453. Por encima del límite no se repiten escenarios completos: se reutilizan uniformes en posiciones desalineadas (1+2n es impar).

### 4.2 Invariancia frente al tamaño de bloque

**Prueba existente:** `test_montecarlo.py::test_tamano_de_bloque_no_altera_resultados` (bloques 777 y 10 000, n = 20).

**V2:** SHA-256 de `perdidas | n_incumplimientos | incumplimientos_por_credito`, con N = 3 001 y semilla 3.

| n | 1 | 7 | 256 | 777 | 10 000 | ¿Iguales? |
|---|---|---|---|---|---|---|
| 1 | 4fdc2e49… | 4fdc2e49… | 4fdc2e49… | 4fdc2e49… | 4fdc2e49… | sí |
| 20 | 81decef6… | ídem | ídem | ídem | ídem | sí |
| 37 | 76849821… | ídem | ídem | ídem | ídem | sí |
| 200 | add659d3… | ídem | ídem | ídem | ídem | sí |

**Motivos:**

- `LCG.enteros` no depende del troceo (ya lo prueba `test_lcg.py`).
- `norm.ppf` y la aritmética operan elemento a elemento.
- `sum(axis=1)` reduce cada fila por separado.
- Los conteos son enteros.

### 4.3 Observador e instantánea final

**V3: prototipo en un directorio temporal.** Es una copia de `simular()` con `observador(hechos, total, vista_perdidas, vista_n_inc)`, a la que se pasan vistas con `setflags(write=False)`.

- Resultados idénticos con y sin observador.
- Los 7 intentos de escritura en la vista lanzaron `ValueError`.

**V4: última instantánea frente a resultado final.** Con `hechos = N`, `metricas.estadisticas(prefijo)` es **igual** (`==`) a los indicadores de `_calcular_resultados`, y la frecuencia de incumplimiento media también. ES ≥ VaR en todas las instantáneas.

**Garantías de diseño:**

- El observador no recibe el generador.
- Solo se le pasan vistas de solo lectura.
- Se invoca entre bloques.
- La instantánea con `hechos == total` es **obligatoria**: el limitador de cadencia no puede descartarla.
- El evento `fin` reutiliza los `indicadores` del resultado persistido.

### 4.4 Referencia de E[L]: verificación matemática y diagnósticos (D11, sin cambios de código)

El informe completo, con scripts, salidas y limitaciones, está en `R3_verificaciones/d11/INFORME_D11.md`. Este apartado lo resume.

**Corrección de un dato.**

- En la revisión aparecía «semilla 11: d = 694565». Es **incorrecto**: el desplazamiento de la semilla 11 es **d = 658306141**.
- d = 694565 corresponde a la semilla de demostración **1532359141**.
- El error salía de la redacción de mi informe anterior, que daba esa cifra sin indicar su semilla. Las cifras de los scripts eran correctas.
- Con d = 694565, el umbral con N = 1000000 sería n ≥ 1 y no n ≥ 329. Solo d = 658306141 es compatible con n ≥ 329.

**Demostrado (exacto):**

- **Consumo del motor:** K = N(1+2n). Es el único camino de consumo, y se comprobó contando las llamadas al generador también con el motor real (657000000 y 659000000 valores consumidos).
- **Condición de solapamiento:** hay solapamiento si y solo si K ≥ d+1, o d + 10⁶ > 2³².

| Semilla s | X(0) | X'(0) = (s+7919) mod 2³² | d (entero completo) | Recorrido secuencial | Umbral N = 100000 | Umbral N = 1000000 |
|---|---|---|---|---|---|---|
| 123456789 (por defecto) | 123456789 | 123464708 | 2680760549 | sí (28,2 s) | ninguno con n ≤ 5000 | n ≥ 1340 |
| 11 | 11 | 7930 | 658306141 | sí (6,9 s) | n ≥ 3292 | n ≥ 329 |
| 1532359141 (demostración) | 1532359141 | 1532367060 | 694565 | sí | n ≥ 3 | todas |

- **Motor real con la semilla 11 y N = 1000000:**
  - con n = 328, X'(0) no aparece en el flujo;
  - con n = 329, aparece en la posición 658306141, seguida de X'(1..3); comparten 693859 valores.
- **Igualdad exacta uniforme a uniforme** de 81975 valores con la semilla 1532359141.
- **Semillas extremas construidas** con d = 1 (203548748, 1277290572, 2351032396, 3424774220) y d = 5. Con d = 1 la referencia es el flujo de la simulación desplazado una posición.

**Experimental:**

- **Diagnóstico A (impacto):** 67 casos con `simular()` real, comparando la referencia actual con una referencia disjunta (X(K+1..K+10⁶)) obtenida solo cambiando el argumento `semilla`.
  - **0 cambios de decisión.**
  - \|Δz\| máximo 0,88, frente a un umbral de 4.
  - Diferencia relativa de E[L] teórica ≤ 1,9·10⁻³.
  - Covarianza inducida calculada analíticamente: negativa, con un efecto sobre la tolerancia ≤ 0,75 %.
- **Diagnóstico B (frecuencia):** 10000 semillas con `default_rng(20261208)`.
  - Se observa solapamiento en el 0,92 % de las semillas con n = 200 y N = 100000, en el 9,42 % con n = 200 y N = 1000000, y en el 46,6 % con n = 1000 y N = 1000000.
  - La distribución de d no rechaza la uniformidad (KS p = 0,474). Las frecuencias son **observadas**, no probabilidades teóricas.

**Limitaciones:** solo la severidad por defecto (no calibrada), solo carteras sintéticas y un único caso realista. Detalle en `INFORME_D11.md` §4.

**Inicialización de semillas revisada:**

- `LCG` toma `X(0) = semilla mod 2³²`.
- La semilla está validada en [0, 2³²−1] por Pydantic y por el constructor.
- `semilla_ref` se reduce módulo 2³².
- La cartera sintética y la simulación comparten la semilla por defecto 123456789. Los 3n uniformes de la cartera son los mismos que los del inicio de la simulación: con n = 200, afectan a los escenarios 1–2.

**Alcance y cierre:** ni el motor ni el cálculo de E[L] se modifican. C6 automatiza la demostración con `test_d11_solapamiento.py` (11 pruebas) y C11 la documenta como nota técnica. D11 queda **cerrada** por decisión de R0yalCode.

### 4.5 Tamaño de bloque adaptativo: justificación medida

**Regla propuesta:** `bloque(n) = clamp(⌊2·10⁶ / (1+2n)⌋, 256, 5 000)`.

- La matriz de uniformes ocupa como máximo 2·10⁶ valores `float64`, unos 16 MB.
- El tope de 5 000 garantiza al menos 20 bloques con N = 10⁵.

**V5** (proceso independiente por medición; RSS = pico del proceso, incluido el intérprete):

| n | N | bloque | actualizaciones | tiempo | µs/escenario | RSS pico |
|---|---|---|---|---|---|---|
| 200 | 100 000 | 10 000 (actual) | 10 | 3,59 s | 35,9 | 344 MB |
| 200 | 100 000 | **4 987** | **21** | 3,17 s | 31,7 | **228 MB** |
| 1 000 | 20 000 | 10 000 (actual) | 2 | 5,80 s | 290 | 1 194 MB |
| 1 000 | 20 000 | **999** | **21** | 3,10 s | 155 | **220 MB** |
| 5 000 | 4 000 | 10 000 → 4 000 (actual) | 1 | 5,19 s | 1 297 | 1 815 MB |
| 5 000 | 4 000 | **256** | **16** | 3,15 s | 788 | **265 MB** |

**Conclusión:** la regla adaptativa da más actualizaciones, menos memoria (hasta −85 %) y no es más lenta (fue más rápida en las tres medidas). Con el bloque actual y n = 5 000 y N ≥ 10 000, la matriz de uniformes ocuparía unos 800 MB más los temporales.

**Límite:** con N = 1 000 y n pequeño hay 1 bloque. Es aceptable, porque la ejecución dura milisegundos.

### 4.6 Cancelación, duplicadas y errores (estado actual)

| Caso | Resultado | Implicación |
|---|---|---|
| V7a · 4 `POST /simulations` idénticos simultáneos | **202, 202, 202, 202** | La comprobación de duplicadas no es atómica: hay un `SELECT` en la línea 123 de `casos_uso.py`, luego `validar_generador` (lenta) y luego el `INSERT`. → B3 |
| V7b · excepción dentro del motor | `estado = 'fallida'`, `error = 'fallo inyectado'` | Correcto. `SimulacionCancelada` tendrá que capturarse **antes** del `except Exception` |
| V7c · `lam = 0` | 422 con la clave `detail` y sin `mensaje` | Se confirma P6 → A13 |
| Cancelación | No existe | B3 |

### 4.7 Limitaciones de SSE (se documentan en el README, C12)

1. **Un único proceso de Uvicorn.** El registro de instantáneas vive en memoria. `--workers > 1` no está soportado. `--reload` funciona (un solo worker), pero un reinicio pierde el registro.
2. **Las instantáneas no se persisten.** Tras un reinicio, las simulaciones activas se marcan `fallida` (comportamiento actual, `marcar_huerfanas_como_fallidas`).
3. **El endpoint es `async def`** con `asyncio.sleep`. Un generador síncrono ocuparía un hilo del threadpool de anyio por cliente conectado.
4. **Proxies.** Cabeceras `Cache-Control: no-cache` y `X-Accel-Buffering: no`, y latido `: ping` cada 15 s. Si el flujo falla, el cliente pasa a polling sobre `/progress`.
5. **`EventSource` se reconecta solo.** El cliente debe cerrarlo al recibir `fin`. El servidor envía `retry: 2000`.
6. **Concurrencia.** `max_workers = 2`: la tercera simulación espera `en_cola`, y el flujo emite eventos `estado`.
7. **Ids fuera del registro.** Si llega un id que no está en memoria, se lee SQLite: si es terminal, se emite un `fin` y se cierra; si está `en_cola`, se emite su estado. El registro se limpia 60 s después de `fin`.

---

## 5. Contratos que se fijan antes de paralelizar

1. **Instantánea:** `{simulacion_id, version, estado, hechos, total, progreso, transcurrido_s, escenarios_por_s, eta_s, indicadores, referencias, histograma, cola, incumplimientos, serie}`.
   - `indicadores` = las claves de `metricas.estadisticas` + `frecuencia_incumplimiento_media` + `var_ic95`.
   - Eventos SSE: `progreso` (instantánea), `estado` (`{estado}`), `fin` (`{estado, indicadores?, error?}`).
   - Lo fija A14 con una prueba de esquema y un fixture JSON exportado (`backend/tests/fixtures/instantanea.json`).
   - B4 lo replica en TypeScript y valida ese mismo fixture: lo lee con `fs` desde `frontend/tests/en-vivo.test.ts` por ruta relativa al repositorio, sin copiarlo.
2. **Observador:** `observador(hechos: int, total: int, perdidas: ndarray[solo lectura], n_inc: ndarray[solo lectura]) -> None`. Si lanza `SimulacionCancelada`, se detiene. Lo fija A5.
3. **Capacidad:** `maximo_escenarios(n) = ⌊2³² / (1+2n)⌋`. Mismos casos de frontera en el backend (A6) y en el cliente (B9): (n = 2 146, N = 10⁶) se acepta; (2 147, 10⁶) se rechaza; (5 000, 429 453) se acepta; (5 000, 429 454) se rechaza.
4. **Huecos de la página** (los fija B7): `SeccionGraficas({instantanea, resultadoFinal, estado})` y `SeccionModelos({modelos})`.
5. **Ayudas contextuales** (las fija B15): `content/ayudas.ts` exporta `{[campo]: {titulo, texto}}`.

---

## 6. Tareas por ciclo, ordenadas por dependencias

Cada tarea es **una unidad funcional con sus propias pruebas y un commit**. Notas comunes:

- Ninguna tarea modifica `risk/metricas.py`, el LCG, Φ⁻¹, el modelo de Vasicek, la severidad logit-Johnson SU ni la fórmula de pérdida.
- La columna «Archivos» indica los archivos que **solo** esa tarea (o tareas del mismo responsable en la misma rama, en secuencia) puede tocar dentro del ciclo. Rutas según la convención del encabezado.
- **Coautor del commit** = el responsable de la columna «Resp.», salvo en las tareas de R0yalCode.
- Los ID se conservan de la auditoría cuando la tarea es la misma. B6 y B15 se **reutilizan** para unidades nuevas; C5 y C9 desaparecen (Anexo A).
- Complejidad: S = 1, M = 2, L = 3.

### 6.1 Ciclo A — Cimientos, correcciones del motor, contratos, pruebas y componentes visuales

| Ola | ID | Tarea | Resp. | Archivos (propiedad exclusiva en el ciclo) | Depende de | C. | Rama |
|---|---|---|---|---|---|---|---|
| 1 | A4 | Caracterización del motor: invariancia con bloques 1, 7, 256, 777 y 10 000 (n = 1, 20, 37 y 200); contador de consumo = N(1+2n); SHA-256 dorado calculado en `9ff375b` y guardado como fixture | BrTrl3 | `tests/test_montecarlo.py`, `tests/fixtures/sha_dorado.json` (nuevo) | — | M | `feature/r3-motor` |
| 1 | A5 | Observador de solo lectura + bloque adaptativo (§4.5) + nueva medición | BrTrl3 | `simulation/montecarlo.py`, `config.py`, `tests/test_montecarlo.py` | A4 | L | ídem |
| 1 | A6 | Límite K ≤ 2³²: `maximo_escenarios`, guarda en `simular`, 422 previo en `iniciar_simulacion`; docstring «periodo completo ≠ independencia» | BrTrl3 | `simulation/montecarlo.py`, `services/casos_uso.py`, `tests/test_capacidad.py` (nuevo) | A5 | M | ídem |
| 1 | A13 | Traducir los 422 de Pydantic a `{codigo, mensaje, errores[]}` | R0yalCode | `main.py`, `tests/test_api_errores.py` (nuevo) | — | S | `feature/r3-tiempo-real` |
| 1 | A14 | `instantaneas.py`: indicadores con `metricas.estadisticas` sobre el prefijo, IC 95 % del VaR (solo presentación), histograma estable, cola, serie diezmada; fixture del contrato | R0yalCode | `simulation/instantaneas.py`, `tests/test_instantaneas.py`, `tests/fixtures/instantanea.json` | contrato §5.1 | L | ídem |
| 1 | A15 | `RegistroProgreso` thread-safe (versión, `Event` de cancelación, limpieza diferida) | R0yalCode | `simulation/registro.py`, `tests/test_registro.py` | — | M | ídem |
| 1 | A3 | Caracterización de la `SimulacionPage` actual (envío, 409 duplicada y de calidad, progreso, error) | Dan-San837 | `tests/simulacion.test.tsx` | — | M | `feature/r3-glass-ui` |
| 1 | A1 | Tokens Liquid Glass, halos, alternativas opacas, foco, movimiento y transparencia reducidos, Inter local (D5) | Dan-San837 | `index.css`, `index.html`, `package.json`, `package-lock.json` | — | M | ídem |
| 1 | A2 | `GlassCard` y `TarjetaMetrica`; reestilizar `Tarjeta`, `Panel`, `Alerta`, `Badges` y `Tabla` **con la misma API** | Dan-San837 | `components/ui/*`, `components/{Tarjeta,Alerta,Badges,Tabla}.tsx` | A1 | M | ídem |
| 1 | A7 | Tema de gráficas (oscuro en A7; claro en la revisión A7-R1), `COLORES`, `isAnimationActive` configurable | 7777-C | `charts/graficos.tsx` | — | S | `feature/r3-graficas` |
| 1 | A8 | Histograma con eje numérico: VaR (continuo) y ES (discontinuo) en su valor exacto | 7777-C | `charts/graficos.tsx`, `tests/graficas.test.tsx` (nuevo) | A7 | M | ídem |
| 1 | A10 | `/models`: `formula_latex`, `etapa`, `relaciones` + tipo `ModeloDescripcion` | Anthony-YP | `api/rutas.py` (solo `modelos()`), `tests/test_api_modelos.py` (nuevo), `types/api.ts` (solo `ModeloDescripcion`) | — | S | `feature/r3-modelos` |
| 1 | A12 | `content/modelos.ts` (7 modelos) + pruebas: `id` coherentes con `/models`, sin «aceptación-rechazo» ni «Box–Muller», rótulo «no calibrado» | Anthony-YP | `content/modelos.ts`, `tests/modelos.test.tsx` (nuevo) | A10 | M | ídem |
| 2 | A9 | `TarjetaGrafica` (ejes y unidades, insignia vivo/final, `figcaption` sr-only, estado vacío) | 7777-C | `charts/TarjetaGrafica.tsx`, `tests/graficas.test.tsx` | A2 integrada | M | `feature/r3-graficas` (tras `merge develop`) |
| 2 | A11 | `Formula` con KaTeX (D4), salida accesible | Anthony-YP | `components/modelos/Formula.tsx`, `package.json`, `package-lock.json` | A1 integrada (comparte el lock) | S | `feature/r3-modelos` (tras `merge develop`) |

### 6.2 Ciclo B — SSE, cancelación, seguimiento en vivo, gráficas y modelos

| Ola | ID | Tarea | Resp. | Archivos | Depende de | C. | Rama |
|---|---|---|---|---|---|---|---|
| 1 | B5 | `cadencia.py`: limitador `max(0,1 s, 10 × coste)` con reloj inyectable y paso final obligatorio | BrTrl3 | `simulation/cadencia.py`, `tests/test_cadencia.py` | — | M | `feature/r3-rendimiento` |
| 1 | B1 | Publicar instantáneas: observador → cadencia → `instantaneas` → registro; SQLite ≤ 1 Hz; instantánea final obligatoria | R0yalCode | `services/casos_uso.py`, `config.py`, `tests/test_publicacion.py` | A5, A14, A15, B5 | M | `feature/r3-sse` |
| 1 | B2 | `GET /stream` (async, latido, `retry`, `fin`, respaldo desde SQLite) + `GET /progress` | R0yalCode | `api/rutas.py`, `tests/test_stream.py` | B1 | M | ídem |
| 1 | B3 | Cancelación (`POST /cancel`, `cancelada`, `SimulacionCancelada` antes de `except Exception`, UPDATE condicional) + **duplicadas atómicas** (V7a) | R0yalCode | `api/rutas.py`, `services/casos_uso.py`, `errores.py`, `repositories/almacen.py`, `tests/test_cancelacion.py`, `tests/test_duplicadas.py` | B1 | M | ídem |
| 1 | B4 | Cliente SSE: tipos (`Instantanea`, `cancelada`), `progreso()`, `cancelar()`, `urlStream()`, hook `useSimulacionEnVivo` (reanudar por id, rAF, polling de respaldo, cierre en `fin`) + pruebas con un `EventSource` simulado | R0yalCode | `types/api.ts`, `services/api.ts`, `utils/formato.ts`, `hooks/useSimulacionEnVivo.ts`, `tests/en-vivo.test.ts` | contrato §5.1 | L | `feature/r3-cliente-vivo` |
| 1 | B6 | Pruebas de rendimiento `-m lenta`: sobrecoste de las instantáneas ≤ 10 %; RSS con n = 1 000 ≤ 400 MB; latencia de cancelación ≤ 1 bloque | BrTrl3 | `tests/test_rendimiento.py` | B1, B3 | M | `feature/r3-rendimiento` |
| 1 | B15 | Ayudas contextuales: PD, ρ, EAD, confianza, semilla y parámetros Johnson SU (con «no calibrado») | Anthony-YP | `content/ayudas.ts`, `tests/ayudas.test.ts` | — | S | `feature/r3-seccion-modelos` |
| 2 | B7 | `SimulacionPage` en 3 secciones; ruta `/simulacion/:id` con `navigate(replace)`; `/` → simulación (D6); hook; CTA final (D9); enlace de duplicada corregido; `Boton` y `Campo`; huecos | Dan-San837 | `pages/SimulacionPage.tsx`, `App.tsx`, `components/ui/{Boton,Campo}.tsx`, `components/simulacion/{SeccionGraficas,SeccionModelos}.tsx` (solo el hueco), `tests/simulacion.test.tsx` | A2, A3, B4 | M | `feature/r3-pantalla-simulacion` |
| 3 | B8 | `PanelEjecucion`: barra, contador, %, tiempo, ETA, velocidad, KPIs parciales, cancelar, `aria-live` cada 10 % | Dan-San837 | `components/simulacion/PanelEjecucion.tsx`, `tests/panel-ejecucion.test.tsx` | B7 | M | ídem |
| 3 | B9 | `FormularioParametros`: básico y avanzado, validación en el cliente, chips, % del periodo consumido, ayudas de B15 | Dan-San837 | `components/simulacion/FormularioParametros.tsx`, `utils/validacion.ts`, `tests/formulario.test.tsx` | B7, B15 | M | ídem |
| 3 | B10 | Gráfica 1 en vivo: distribución de pérdidas | 7777-C | `components/simulacion/SeccionGraficas.tsx`, `charts/*`, `tests/graficas-vivo.test.tsx` | A8, A9, B7 | M | `feature/r3-graficas-vivo` |
| 3 | B11 | Gráficas 2–4: VaR con IC, ES y estabilidad | 7777-C | ídem | B10 | M | ídem |
| 3 | B12 | Gráficas 5–6: frecuencia de incumplimiento con PD media y pérdidas extremas | 7777-C | ídem | B10 | M | ídem |
| 3 | B13 | `TarjetaModelo` + `SeccionModelos` (cadena LCG → Φ⁻¹ → Vasicek → logit-Johnson SU → L → VaR → ES) | Anthony-YP | `components/modelos/TarjetaModelo.tsx`, `components/simulacion/SeccionModelos.tsx`, `tests/modelos.test.tsx` | A11, A12, B7 | M | `feature/r3-seccion-modelos` |
| 3 | B14 | `ModelosPage` reutiliza `TarjetaModelo` (supuestos y parámetros no calibrados) | Anthony-YP | `pages/ModelosPage.tsx`, `tests/modelos.test.tsx` | B13 | S | ídem |

### 6.3 Ciclo C — Integración visual, accesibilidad, documentación y pruebas finales

| Ola | ID | Tarea | Resp. | Archivos | Depende de | C. | Rama |
|---|---|---|---|---|---|---|---|
| 1 | C4 | Coherencia del motor de extremo a extremo: `simular()` directo == último evento del stream == `fin` == `/results` (y SHA-256 dorado a través de la API); cancelación a mitad sin resultado; reinicio con una simulación activa | BrTrl3 | `tests/test_e2e_stream.py` | B2, B3 | M | `feature/r3-verificacion` |
| 1 | C6 | Prueba automática de los índices de consumo del LCG y de la demostración de §4.4 (sin cambios de producción, D11) | BrTrl3 | `tests/test_indices_lcg.py` | A4 | M | ídem |
| 1 | C13 | Reproducibilidad: igual con y sin observador, y tras una cancelación previa; una `cancelada` no deja `.npy` | BrTrl3 | `tests/test_reproducibilidad.py` | B1, B3 | S | `feature/r3-verificacion` |
| 1 | C14 | Arranque y limpieza: las huérfanas respetan `cancelada`; limpieza del registro a los 60 s | R0yalCode | `repositories/almacen.py`, `simulation/registro.py`, `tests/test_registro.py` | B3 | S | `feature/r3-cierre` |
| 1 | C16 | CSV de pérdidas `GET /simulations/{id}/perdidas.csv` en streaming desde `.npy`. **Utilidad:** permite recalcular VaR y ES fuera de la aplicación | Anthony-YP | `api/rutas.py` (solo el endpoint `perdidas.csv`), `tests/test_exportacion.py` | B2 | S | `feature/r3-docs` (antes de C12) |
| 1 | C1 | `AppLayout` con vidrio, menú móvil, nuevo orden; el Panel sigue en el menú (D6) | Dan-San837 | `layouts/AppLayout.tsx`, `tests/navegacion.test.tsx` | A2 | M | `feature/r3-pulido-ui` |
| 1 | C2 | Dashboard y Cartera reestilizados + etiqueta de confianza dinámica | Dan-San837 | `pages/DashboardPage.tsx`, `pages/CarterasPage.tsx` | A2 | S | ídem |
| 1 | C3 | Accesibilidad: foco, `aria-live` limitado, movimiento y transparencia reducidos, roles | Dan-San837 | `tests/accesibilidad.test.tsx` + correcciones solo en archivos de Dan: `index.css`, `components/ui/*`, `components/simulacion/{PanelEjecucion,FormularioParametros}.tsx`, `pages/SimulacionPage.tsx`, `layouts/AppLayout.tsx` | B8, B9, C1 | M | ídem |
| 1 | C7 | Resultados: `TarjetaGrafica`, gráfica final de la cola, CTA | 7777-C | `pages/ResultadosPage.tsx`, `tests/resultados.test.tsx` | A9 | M | `feature/r3-resultados` |
| 1 | C8 | Historial («Estado» → `/simulacion/:id`, `cancelada`) y Comparación reestilizados | 7777-C | `pages/HistorialPage.tsx`, `pages/ComparacionPage.tsx` | B7 | S | ídem |
| 2 | C15 | Exportación CSV en el cliente: indicadores, convergencia e histograma de una ejecución, o tabla de una comparación. **Utilidad:** llevarlos a informes | 7777-C | `utils/exportarCsv.ts`, `pages/ResultadosPage.tsx`, `pages/ComparacionPage.tsx`, `tests/exportar-csv.test.ts` | C7, C8 | M | ídem |
| 1 | C10 | `ValidacionPage`: explicación de los métodos de validación (χ², KS de uniformidad y de normalidad, Ljung–Box, corrección de Holm) con `Formula`, hipótesis H₀/H₁ e interpretación, usando los componentes de vidrio de Dan **sin modificarlos** | Anthony-YP | `pages/ValidacionPage.tsx`, `content/validacion.ts`, `tests/validacion.test.tsx` | A2, A11 | M | `feature/r3-docs` |
| 2 | C11 | Metodología: Φ⁻¹ como único método; consumo K = N(1+2n) y límite 2³²; periodo completo ≠ independencia; instantáneas; IC del VaR; **nota técnica D11** (contenido obligatorio en §6.8) | Anthony-YP | `docs/metodologia/modelo.md` | A6, A14, C6 | M (se mantiene el esfuerzo aprobado) | ídem |
| 2 | C12 | README: modo en vivo, SSE y polling, cancelación, CSV, limitaciones (§4.7) | Anthony-YP | `README.md` | B2, B3, C16 | S | ídem |

### 6.4 Propiedad de archivos compartidos

| Archivo | Ciclo A | Ciclo B | Ciclo C |
|---|---|---|---|
| `services/casos_uso.py` | BrTrl3 (A6) | R0yalCode (B1 → B3) | — |
| `api/rutas.py` | Anthony (A10) | R0yalCode (B2 → B3) | Anthony (C16) |
| `config.py` | BrTrl3 (A5) | R0yalCode (B1) | — |
| `repositories/almacen.py` | — | R0yalCode (B3) | R0yalCode (C14) |
| `test_montecarlo.py` | BrTrl3 | — | — |
| `types/api.ts` | Anthony (solo `ModeloDescripcion`) | R0yalCode (B4) | — |
| `App.tsx`, `SimulacionPage.tsx` | — | Dan (B7) | — |
| `components/simulacion/*` | — | B7 crea los huecos; luego un archivo por responsable | — |
| `ResultadosPage`, `ComparacionPage` | — | — | 7777-C (C7, C8 → C15) |
| `package.json` y lock | Dan (A1) → Anthony (A11), en olas distintas | — | — |
| `pages/ValidacionPage.tsx` | — | — | Anthony (C10) |
| `index.css`, `components/ui/*`, `layouts/AppLayout.tsx` | Dan | Dan | Dan (C1 → C3) |
| `tests/test_registro.py` | R0yalCode (A15) | — | R0yalCode (C14) |

Dentro de una misma rama, las tareas del mismo responsable son secuenciales.

### 6.5 Recuento y esfuerzo

| Integrante | A | B | C | Commits | Esfuerzo (S1 M2 L3) |
|---|---|---|---|---|---|
| R0yalCode | 3 | 4 | 1 | 8 (+ merges) | 6 + 9 + 1 = **16** + integración |
| Dan-San837 | 3 | 3 | 3 | 9 | 6 + 6 + 5 = **17** |
| BrTrl3 | 3 | 2 | 3 | 8 | 7 + 4 + 5 = **16** |
| 7777-C | 3 | 3 | 3 | 9 | 5 + 6 + 5 = **16** |
| Anthony-YP | 3 | 3 | 4 | 10 | 4 + 4 + 6 = **14** |

- El número de commits **sale de las unidades funcionales**. No se divide trabajo para igualar cifras: por ejemplo, las pruebas van en el mismo commit que su funcionalidad.
- Tras la redistribución aprobada (§6.6) hay entre 8 y 10 commits por integrante y entre 14 y 17 puntos de esfuerzo, más la integración de R0yalCode, que no se contabiliza.
- Anthony-YP queda con el menor esfuerzo nominal (14). No se ha subido artificialmente: su trabajo incluye verificar cada fórmula y cada texto contra el código, cosa que la escala S/M/L no recoge del todo.
- La política v3 mide el equilibrio por esfuerzo, admite esta diferencia y la deja documentada.

### 6.6 Redistribución del esfuerzo (APROBADA por R0yalCode el 2026-12-08 y aplicada en §3, §6.3, §6.4 y §6.5)

**Diagnóstico:**

- Esfuerzo actual: R0yalCode 18 (+ integración), Dan 17, 7777-C 16, BrTrl3 15, Anthony 13.
- Revisé las 44 estimaciones y no encontré ninguna mal estimada que justifique subir a Anthony solo con números.
- R0yalCode, además de tener la cifra más alta, lleva toda la integración, que no se contabiliza.

**Propuesta:** mover dos tareas **existentes**, completas, sin dividirlas:

| Tarea | De → a | C. | Por qué encaja | Efecto sobre archivos y dependencias |
|---|---|---|---|---|
| **C16** · CSV de pérdidas (`GET /simulations/{id}/perdidas.csv`) | R0yalCode → **Anthony-YP** | S | Su finalidad es que un tercero recalcule `VaR_α = L_(⌈αN⌉)` y el ES con la fórmula documentada. El formato y la explicación forman una unidad con C11 (metodología) y C12 (README), que ya son de Anthony, quien además ya tocó el backend en A10 (`/models`) | `api/rutas.py` sigue con un único propietario en el ciclo C (pasa de R0yalCode a Anthony). C12 dependía de C16: ahora quedan en la misma rama `feature/r3-docs`, en secuencia C16 → C12, y desaparece una dependencia entre ramas. Depende de B2, que ya está integrada |
| **C13** · Reproducibilidad con y sin observador y tras una cancelación | R0yalCode → **BrTrl3** | S | Es invariancia del motor, la misma área que A4 y A5. Queda junto a C4 en `feature/r3-verificacion`, lo que facilita separar C13 (servicio) de C4 (HTTP) (§6.7) | Archivo nuevo `tests/test_reproducibilidad.py`, sin conflictos. Depende de B1 y B3, ya integradas |

**Resultado:**

| Integrante | Commits (antes → después) | Esfuerzo (antes → después) |
|---|---|---|
| R0yalCode | 10 → 8 | 18 → **16** (+ integración) |
| Dan-San837 | 9 → 9 | 17 → **17** |
| BrTrl3 | 7 → 8 | 15 → **16** |
| 7777-C | 9 → 9 | 16 → **16** |
| Anthony-YP | 9 → 10 | 13 → **14** |

La diferencia máxima baja de 5 a 3 puntos. No se crea trabajo nuevo, no se divide ninguna tarea y no se añade ninguna dependencia entre ramas (se elimina una).

**Alternativas descartadas:**

| Alternativa | Motivo |
|---|---|
| Subir C11 de M a L | Solo cambia la cuenta, no el trabajo |
| Mover C6 a Anthony | Traslada la diferencia a BrTrl3 |
| Dividir A14 (instantáneas, IC del VaR) | Fragmentaría una unidad funcional |
| Darle a Anthony tareas de interfaz | Fuera de su área según la tabla 3 del §2A |

**Aplicado:** cambian el «Resp.» y la rama de C13 (`feature/r3-verificacion`) y de C16 (`feature/r3-docs`), los coautores de esos dos commits (BrTrl3 y Anthony-YP), y las tablas de §3, §6.3, §6.4 y §6.5.

### 6.7 Límites de responsabilidad de C4 y C10 (aprobados por R0yalCode)

**C4 · Coherencia del motor de extremo a extremo** (responsable: BrTrl3; coordinación con R0yalCode)

| Aspecto | Definición |
|---|---|
| Qué verifica | A través de HTTP: `simular()` directo == último evento `progreso` == `fin` == `/results` (igualdad exacta de los indicadores); SHA-256 de `perdidas` igual al dorado de A4, a través de la API; cancelación a mitad → `cancelada` sin `.npy`; reinicio con una simulación activa → `fallida` y `fin` desde SQLite; ≥ 20 eventos `progreso` con n = 200 y N = 100 000 (criterio 8.2.1) |
| Archivo que modifica | **Solo** `tests/test_e2e_stream.py` (nuevo). Define su propio fixture `cliente(tmp_path)`, como `test_api.py`. **No se crea `conftest.py`** ni archivos auxiliares compartidos. Lee `tests/fixtures/sha_dorado.json` (de A4) sin modificarlo |
| Archivos que no puede tocar | `api/rutas.py`, `services/casos_uso.py`, `simulation/{instantaneas,registro,cadencia,montecarlo}.py`, `repositories/almacen.py` y las pruebas de otros |
| Si encuentra un defecto | C4 se detiene. El defecto lo corrige el propietario del área en un commit propio: R0yalCode si es del stream, los endpoints o la cancelación; BrTrl3 si es del motor o la cadencia. C4 se reanuda después. La corrección lleva como coautor a quien aportó el diagnóstico, si fue una contribución sustancial |
| Coordinación con R0yalCode | Antes del commit, R0yalCode revisa que las aserciones sobre el stream, `fin` y la cancelación reflejan los contratos de B2 y B3 (§5.1). Eso queda en la bitácora |
| Frontera con C13 | C13 prueba la reproducibilidad **sin HTTP** (`simular()` y `_ejecutar_simulacion` con observador). C4 prueba **por HTTP**. Ninguna repite las aserciones de la otra |
| Dependencias | A4, A5, A14, B1, B2, B3, B5 integradas en `develop` (es decir, el ciclo B cerrado) |
| Orden | Primera rama del ciclo C (`feature/r3-verificacion`) |

**C10 · Explicación de los métodos de validación en `ValidacionPage`** (responsable: Anthony-YP)

| Aspecto | Definición |
|---|---|
| Qué hace | Explica χ², KS de uniformidad, KS de normalidad sobre Φ⁻¹(U), Ljung–Box y la corrección de Holm: fórmula con `Formula` (KaTeX), H₀/H₁, interpretación del p-valor y advertencia de que no rechazar H₀ no demuestra la independencia (coherente con D3). Conserva el funcionamiento actual de la página |
| Archivos que modifica | **Solo** `pages/ValidacionPage.tsx`, `content/validacion.ts` (nuevo) y `tests/validacion.test.tsx` (nuevo) |
| Archivos que no puede tocar | `components/**` y `index.css` (de Dan), `charts/**` (de 7777-C). Los usa sin modificarlos |
| Si necesita un cambio visual | Lo pide a Dan-San837, que lo hace en un commit propio en su área |
| Accesibilidad de la página | Sus comprobaciones de accesibilidad (roles, encabezados, fórmulas accesibles) están en `tests/validacion.test.tsx`. C3 (Dan) no modifica `ValidacionPage` |
| Pruebas existentes | Ninguna prueba actual cubre `ValidacionPage` (comprobado) |
| Dependencias | A2 (componentes de vidrio) y A11 (`Formula`) integradas; A13 no hace falta |
| Orden | Ciclo C, rama `feature/r3-docs`, antes de C11 y C12 |

### 6.8 Nota técnica D11 en la metodología (C11, Anthony-YP)

**Contenido obligatorio** de la sección «Nota técnica: secuencias de la simulación y de la referencia de E[L]» en `docs/metodologia/modelo.md`:

1. **Causa matemática.**
   - El LCG de periodo completo tiene un único ciclo de 2³² estados.
   - Toda semilla es un punto de ese ciclo. Por tanto, la referencia, que usa la semilla `(s + 7919) mod 2³²`, recorre el mismo ciclo que la simulación, a partir de otra posición.
2. **Relación entre semillas y desplazamiento.**
   - La simulación parte de `X(0) = s` y consume `X(1..K)`, con K = N(1+2n).
   - La referencia parte de `X(d) = (s+7919) mod 2³²` y consume `X(d+1..d+10⁶)`.
   - d depende de s y no es 7919.
   - Las posiciones coinciden si y solo si K ≥ d+1, o d + 10⁶ > 2³².
3. **Umbrales demostrados**, como enteros completos junto a su semilla:
   - semilla 123456789: d = 2680760549; con N = 1000000, n ≥ 1340;
   - semilla 11: d = 658306141; con N = 100000, n ≥ 3292; con N = 1000000, n ≥ 329; comprobado con el motor real;
   - existen semillas con d = 1.
4. **Resultados experimentales:**
   - diagnóstico A: 67 casos, 0 cambios de decisión, |Δz| ≤ 0,88, efecto analítico sobre la tolerancia ≤ 0,75 %;
   - diagnóstico B: frecuencias observadas en 10000 semillas, presentadas como frecuencias de la muestra y no como probabilidades teóricas.
5. **Limitaciones:** solo la severidad por defecto (no calibrada), solo carteras sintéticas, un único caso realista, covarianza analítica no validada por réplicas, uniformidad de d no rechazada pero no demostrada.
6. **Alcance de la conclusión.** Hay que escribir expresamente que **los resultados no demuestran la ausencia de efectos en todas las configuraciones**.

**Prohibido en la nota:**

- presentar el solapamiento como un fallo confirmado del cálculo;
- afirmar independencia estadística entre las secuencias;
- añadir avisos en la interfaz.

**Aceptación de C11:**

- revisión del texto frente a `INFORME_D11.md`: cifras idénticas, enteros completos, cada d con su semilla;
- `grep` de los términos prohibidos: «fallo», «error del cálculo», «independientes» aplicado a las secuencias;
- cualquier fórmula de la nota debe coincidir con la que comprueba `test_d11_solapamiento.py` (C6).

---

## 7. Secuencia de ejecución e integración

**P0 · Preparación** (tras la autorización; no se crea ningún commit de código):

1. Aplicar la política v3 (**aprobado** por R0yalCode):
   - `python3 -I ../R3_verificaciones/preparar_politica_v3.py . ../POLITICA_LOCAL_v3_PROPUESTA.md --aplicar`;
   - copia la v2 a `.git/LOCAL_TEAM_POLICY.md.anterior-v2` y compone la v3 con la tabla de identidades de la v2 sin cambios;
   - se detiene si las 5 identidades no son idénticas o si el respaldo ya existe;
   - comprobación en seco del 2026-12-08: 5 de 5 identidades idénticas, huella de la tabla `ffcd1d85f251` en la v2 y en la v3, y no se escribió nada;
   - no se elimina ni modifica la v1, `.git/local-team-identities`, la bitácora existente ni la configuración de identidad.
2. Guardar la copia de trabajo literal en `.git/PLAN_R3_CORREGIDO.literal.md` (**aprobado**).
2b. Registrar en la bitácora, por integrante, la autorización de privacidad del §2.10 (consentimiento u opción `noreply` aprobada). Sin ella, sus tareas se implementan y se commitean sin trailer.
3. Añadir las filas de R3 a `.git/LOCAL_TASK_LOG.md` con las columnas nuevas, sin modificar las filas existentes (D10).
4. Generar la copia versionada sin correos (decisión C) y comprobarla:
   - sustituir los 4 correos del §2A por `correo registrado en la política local`;
   - las direcciones `noreply` candidatas del §2.9 también se retiran de la copia versionada: solo se conserva el ID público de cada cuenta;
   - `grep -nE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' docs/planes/PLAN_R3_CORREGIDO.md` solo puede devolver los marcadores genéricos `correo@dominio.com` e `ID+usuario@users.noreply.github.com`;
   - además se busca explícitamente cada correo de la política local en el archivo y debe haber **0** coincidencias.
5. Commit de la copia versionada en una rama `feature/r3-plan`:
   - `docs(plan): añadir el plan de implementación de la ronda 3`, en el formato del §2A;
   - Author R0yalCode, sin coautor (**aprobado**, siempre que no haya contribuciones sustanciales de otros integrantes en ese cambio; si las hubiera, se añade su trailer con la condición del §2.10);
   - `git add docs/planes/PLAN_R3_CORREGIDO.md` como único archivo.
6. No tocar los worktrees R2, sus ramas, el documento de auditoría ni los registros existentes.

**Por tarea:**

1. Rama desde `develop`.
2. Implementación.
3. `pytest`, `npm test` y `npm run typecheck`.
4. `git status` y revisión del diff completo.
5. Si el responsable participa: envío del diff y de las pruebas y revisión por su parte.
6. Registro de su contribución, si la hay, y comprobación de su autorización de privacidad.
7. `git add` solo de los archivos de la tarea, nombrados uno a uno.
8. Commit con el formato del §2A: Author R0yalCode; `Co-authored-by` solo de quienes tengan contribución sustancial registrada y autorización de privacidad; si nadie las tiene, sin trailer.
9. Comprobación local con `git log -1 --format='%(trailers:key=Co-authored-by)'` y `git log -1 --format=fuller`.
10. Hash en la bitácora.

**Merges a `develop`** (`--no-ff`, con confirmación de R0yalCode en cada uno; sin rebase ni force-push):

| Ciclo | Orden |
|---|---|
| A | `r3-plan` → `r3-motor` → `r3-tiempo-real` → `r3-glass-ui` → `r3-modelos` (A10, A12) → `r3-graficas` (A7, A8) → **ola 2:** `r3-graficas` (A9), `r3-modelos` (A11) → cierre |
| B | `r3-rendimiento` (B5) → `r3-sse` → `r3-cliente-vivo` → `r3-seccion-modelos` (B15) → **ola 2:** `r3-pantalla-simulacion` (B7) → **ola 3:** B8 y B9, `r3-graficas-vivo`, `r3-seccion-modelos` (B13, B14), `r3-rendimiento` (B6) → cierre |
| C | `r3-verificacion` (C4, C6, C13; BrTrl3) → `r3-cierre` (C14; R0yalCode) → `r3-pulido-ui` → `r3-resultados` (C7, C8 y, en la ola 2, C15) → `r3-docs` (C10, C16, C11, C12; Anthony) → cierre final |

**Cierre de cada ciclo:**

- Suites completas en `develop`.
- `git log --format=fuller develop` comprobando Author y Committer.
- `git log --format='%(trailers:key=Co-authored-by)' develop` comprobando cada trailer contra la tabla del §2A.
- Bitácora actualizada.
- Informe a R0yalCode.

`develop → main`, `push` y cualquier publicación **solo con su autorización expresa**.

---

## 8. Pruebas y criterios de aceptación

### 8.1 Pruebas obligatorias para cerrar cada ciclo

| Ciclo | Pruebas |
|---|---|
| A | Las 98 de backend y 25 de frontend existentes + `tsc`. Invariancia con bloques {1, 7, 256, 777, 10 000}. Contador de consumo. SHA-256 dorado. Escribir en la vista del observador lanza `ValueError`. Resultados iguales con y sin observador. Fronteras de capacidad (§5.3). 422 con `mensaje` no vacío. Última instantánea == `estadisticas(perdidas)`. ES ≥ VaR y VaR ∈ IC en cada instantánea. Registro: 1 escritor y 8 lectores sin estados a medias. Caracterización de `SimulacionPage`. VaR y ES en la coordenada exacta. Coherencia de `/models` y de los textos |
| B | Cadencia: no descarta la final y cumple su intervalo. Stream: `version` creciente, `fin`, latido, id desconocido → `fin`. Cancelación en `en_cola`, a mitad y después del final (409); `cancelada` nunca pisa `completada`. **4 POST idénticos simultáneos → un 202 y tres 409.** Excepción del motor → `fallida`. Hook: eventos, rAF, polling, cierre, reanudación. Página con un `EventSource` simulado. Gráficas en vivo: vacía, parcial y final. Modelos y ayudas. Rendimiento `-m lenta` |
| C | Extremo a extremo stream == `/results`. Reproducibilidad. Índices del LCG (C6). CSV: cabeceras, separador, número de filas = N, valores que reproducen el VaR. Accesibilidad. Revisión manual a 1440, 1024, 768 y 375 px, con la alternativa opaca y con movimiento reducido |

### 8.2 Criterios globales de aceptación

1. Con n = 200 y N = 100 000: ≥ 20 actualizaciones de progreso y las 6 gráficas dibujadas antes de `fin` (se cuentan los eventos en C4).
2. Igualdad exacta entre los indicadores de la última instantánea, `fin` y `/results`.
3. SHA-256 de `perdidas` igual al de `main 9ff375b` en las configuraciones doradas.
4. La cancelación surte efecto en ≤ 1 bloque; queda `cancelada`, sin `.npy` y sin resultado.
5. Recargar `/simulacion/:id` durante la ejecución retoma el seguimiento.
6. K > 2³² → 422 con `N_max`; K = 2³² → aceptada.
7. Solicitudes duplicadas simultáneas → exactamente una aceptada.
8. Ningún error se muestra vacío.
9. Contraste WCAG AA sobre todas las superficies; uso correcto a 375 px.
10. Modelos: solo los declarados por `/models`; sin aceptación-rechazo ni Box–Muller; «no calibrado» visible.
11. Sobrecoste de las instantáneas ≤ 10 %; RSS con n = 1 000 ≤ 400 MB.
12. CSV exportados correctos y documentados.
13. Suites en verde; README y metodología actualizados.
14. Historial con Author R0yalCode y Committer R0yalCode. Un integrante figura como `Co-authored-by` (con el correo exacto de la tabla del §2A) solo en commits con su contribución sustancial registrada y su autorización de privacidad; ningún commit lleva coautores sin ambas. Los commits sin coautoría no se reescriben. Los trailers se comprueban en local; en GitHub, solo tras el `push` autorizado.
15. `docs/planes/PLAN_R3_CORREGIDO.md` no contiene ningún correo real (comprobación de P0.4).

---

## 9. Riesgos técnicos pendientes

| Riesgo | Estado | Mitigación |
|---|---|---|
| Coste de la instantánea con N = 10⁶ | Estimado en 10–20 ms, sin medir | Cadencia adaptativa (B5), medición (B6) |
| Solapamiento de la referencia de E[L] | Demostrado (§4.4); D11 cerrada | C6 lo automatiza como prueba; C11 lo documenta (§6.8) |
| Semillas por defecto compartidas entre cartera y simulación | Demostrado; efecto en 1–2 escenarios | Sin cambios de código; se menciona en la nota técnica de C11 |
| Pérdida del registro al reiniciar | Por diseño | Regla de huérfanas + `fin` desde SQLite |
| Proxy de Vite con SSE | Por verificar en B2 | Cabeceras + polling de respaldo |
| `backdrop-filter` en equipos modestos | Abierto | Alternativa opaca; desenfoque reducido en móvil |
| Falta de participación de un responsable | Organizativo | El commit se crea sin trailer (política v3.1 §2.7); la bitácora registra el motivo |
| Correos en los trailers si se publica en GitHub | Abierto | Los integrantes deben aceptarlo antes de cualquier `push`. Una vez publicados no se pueden retirar sin reescribir el historial. `noreply` solo con autorización y verificación de las cuentas |
| Correos filtrados en la copia versionada del plan | Controlado | Sustitución + `grep` obligatorio (P0.4) |
| Commits con el trailer de un integrante que no consiente la publicación | Prevenido | §2.10: sin consentimiento o `noreply` aprobado, el commit se crea sin su trailer |
| Efecto del solapamiento sobre la verificación de E[L] en configuraciones no estudiadas (otras severidades, semilla por defecto con n ≥ 1340) | **Medido** en 67 casos: 0 cambios de decisión, efecto ≤ 0,75 %. No probado en todas las configuraciones | D11 cerrada; documentada en C11 (§6.8). La ampliación es trabajo **opcional posterior**, no bloqueante |
| CSV de 10⁶ filas (≈ 20 MB) | Bajo | Streaming; sin cargarlo en memoria del cliente |

---

## 10. Compatibilidad con la política local (v3 propuesta)

| Requisito | Cumplimiento |
|---|---|
| Implementación centralizada desde el equipo de R0yalCode | Sí |
| Author y Committer R0yalCode, sin modificar identidades ni configuración global o local | Sí |
| Formato obligatorio y correspondencia de coautores (§2A) | Sí, literal. Varios coautores solo con contribución sustancial registrada |
| Claude no figura | Sí |
| Conventional Commits; sin commits vacíos ni divididos artificialmente | Sí |
| `feature/*` desde `develop`; `main` y publicación con autorización; sin force-push ni reescritura | Sí |
| Política e identidades solo en `.git/`; documentos versionados sin correos | Sí. La copia de trabajo con correos se guarda en `.git/`; la versionada pasa la comprobación de P0.4. Los correos en los trailers son una excepción decidida por R0yalCode (§2A), con el aviso de privacidad del §2B |
| Conservación del trabajo anterior (D10) | Sí |

---

## Anexo A — Qué cambia respecto al documento de auditoría

| Punto | Auditoría | Este plan |
|---|---|---|
| D1 | Cada integrante commitea (A) o todo a nombre de R0yalCode (B) | Author R0yalCode + `Co-authored-by` del responsable con participación registrada |
| P4 | «Escenarios repetidos» | Uniformes reutilizados; K = 2³² permitido; periodo ≠ independencia |
| §4.5 / P12 | No hay prueba de invariancia | Existe; se amplía (A4) |
| P14 | Bitácora desactualizada | Ya estaba al día; solo se añaden filas de R3 |
| Bloque | `clamp(4·10⁶/(1+2n), 256, 10 000)` | `clamp(2·10⁶/(1+2n), 256, 5 000)`, medido (§4.5) |
| Cadencia | ≤ 5 Hz | ≥ 0,1 s y coste ≤ 10 %, en un módulo propio (B5) |
| D3 | Aviso por encima de 2³¹ | Eliminado |
| Duplicadas | No detectado | Carrera demostrada (V7a) → B3 |
| E[L] | No detectado | Demostración y diagnósticos (§4.4); D11 cerrada sin cambios de código, con nota técnica en C11 |
| Archivos compartidos | `types/api.ts`, `test_api.py` y `SimulacionPage.tsx` en paralelo | Propiedad exclusiva por ciclo; archivos de prueba separados |
| Tareas solo de pruebas | B6 (pruebas del hook), B15 (pruebas de modelos) y C9 (pruebas de gráficas) separadas | Integradas en su unidad funcional. Los ID B6 y B15 se reutilizan (rendimiento y ayudas); C9 desaparece |
| C5, C6 de la auditoría | Extremo a extremo y rendimiento (BrTrl3) | El extremo a extremo pasa a C4, el rendimiento a B6, y C6 pasa a ser la prueba de índices del LCG |
| Reanudación (C4 de la auditoría) | BrTrl3 tocaba `App.tsx` y `SimulacionPage.tsx` | Pasa a B4 (hook) y B7 (ruta) |
| C10 | `ValidacionPage` reestilizada (Anthony) | Explicación de los métodos de validación (área de Anthony), sin tocar los componentes visuales de Dan |
| Hook y cliente | BrTrl3 | R0yalCode (SSE de extremo a extremo) |
| CSV | Opcional, para igualar commits | C15 (cliente) y C16 (pérdidas), justificados por su uso |

## Anexo B — Evidencia reproducible

Scripts en `../R3_verificaciones/`. Se ejecutan con `.venv/bin/python -I <script> "$PWD/backend" [dir_tmp]` desde la raíz del repositorio y usan un `CARTERA_DATA_DIR` temporal.

| ID | Script | Qué comprueba |
|---|---|---|
| V1–V4 | `v1_consumo_bloques.py` | Consumo exacto, invariancia con 5 bloques, observador de solo lectura, última instantánea |
| V5 | `v5_uno.py` (una ejecución por configuración) | Tiempo, RSS y número de actualizaciones por bloque |
| V6 | `v6_solapamiento.py` | Inicialización de semillas, distancia d, índices de solapamiento, demostración empírica |
| V7 | `v7_api.py` | Duplicadas concurrentes, error del motor, formato del 422 |
| D11 | `d11/demostracion_d11.py` (con `--completo`), `d11/test_d11_solapamiento.py`, `d11/lcg_ciclo.py` | Inicialización de ambas semillas, estado inicial, desplazamiento d (bit a bit y por recorrido secuencial), índices de consumo, igualdad uniforme a uniforme con `simular()` real |
| D11-V | `d11/verificacion_umbral.py` (`--motor`) | Verificación por semilla: estados iniciales, d, recorrido secuencial, intervalos, umbral con la fórmula del código y con el motor real |
| D11-A | `d11/diagnostico_a_impacto.py` (`--realista`) | Impacto sobre la verificación de E[L]: referencia actual frente a disjunta, 67 casos, covarianza analítica |
| D11-B | `d11/diagnostico_b_frecuencia.py` | Frecuencia del solapamiento en 10000 semillas, distribución de d, casos extremos |
| P0 | `preparar_politica_v3.py --comprobar` | Composición de la v3 con las identidades intactas (sin escribir) |

Las salidas literales están en `v1.log`, `v5.log`, `v6.log`, `v7.log` y `d11/demostracion_d11.log`, `d11/verificacion_umbral.log`, `d11/diagnostico_a_impacto.log`, `d11/diagnostico_b_frecuencia.log` y `d11/test_d11.log`. Informe: `d11/INFORME_D11.md`.

**Comandos de D11**, desde la raíz del repositorio. No escriben en el repositorio (`-B`, sin caché de pytest):

```
PYTHONPATH=backend .venv/bin/python -B -m pytest -q -p no:cacheprovider ../R3_verificaciones/d11/test_d11_solapamiento.py
.venv/bin/python -B ../R3_verificaciones/d11/demostracion_d11.py backend --completo
```

Los scripts no se versionan: están fuera del repositorio. Lo que comprueban se incorpora como pruebas automáticas en A4, A5, A6, B3, C4 y C6.

## Anexo C — Revisión de consistencia (versión 3)

| # | Contradicción encontrada | Resolución |
|---|---|---|
| 1 | El encabezado decía que «los correos permanecen en `.git/`», pero el §2A literal los contiene | Se distinguen dos copias: la de trabajo (con correos, en `.git/`) y la versionada (sin correos) |
| 2 | El ejemplo del §2A usaba `frontend/src/components/charts/`, que no existe | Se sustituye por archivos de `frontend/src/charts/`, por decisión A, y se deja nota de la única modificación |
| 3 | «Únicamente el responsable» (política §6.6) frente a «varios coautores con contribución sustancial» (§2A) | Se permiten varios coautores, cada uno con participación registrada |
| 4 | Plan: tareas de R0yalCode sin coautor «salvo contribución», frente a política: «nunca» | Se alinean: sin coautor salvo contribución sustancial registrada |
| 5 | La regla 6 del §2A («comprobar que GitHub reconozca») no puede cumplirse sin `push` | Se comprueba en local siempre; en GitHub solo tras un `push` autorizado, y no se afirma antes |
| 6 | La política §8 prohíbe publicar correos, pero el §2A los publica en los trailers | Excepción explícita decidida por R0yalCode, con aviso y consentimiento previo |
| 7 | C10 (reestilizar `ValidacionPage`) es trabajo de interfaz, área de Dan, pero estaba asignada a Anthony | Se redefine como explicación de los métodos de validación (área de Anthony), sin tocar los componentes de Dan |
| 8 | C4 (extremo a extremo del flujo) no encajaba en el área de BrTrl3 | Se redefine como verificación de la coherencia del motor de extremo a extremo |
| 9 | En §6.5, Anthony figuraba con 10 commits y esfuerzo 14, y 7777-C con esfuerzo 17 | Recalculado: Anthony 9 commits y esfuerzo 13; 7777-C esfuerzo 16 |
| 10 | Las tablas mezclaban rutas abreviadas de backend y frontend (por ejemplo, `tests/`) | Se añade una convención de rutas comprobada contra el árbol real |
| 11 | C3 tenía archivos sin delimitar («archivos de Dan») | Se listan explícitamente |
| 12 | Los ID B6 y B15 tenían otro significado en la auditoría | Se documenta la reutilización y la equivalencia de ID |
| 13 | La política usaba «tipo(ámbito)» y el §2A «tipo(área)» | Se unifica en «tipo(área)» |
| 14 | (versión 5) La revisión atribuía d = 694565 a la semilla 11 | Corregido: semilla 11 → d = 658306141; d = 694565 corresponde a la semilla 1532359141. Las cifras de d se escriben como enteros completos junto a su semilla |


## Anexo D — Registro de decisiones de R0yalCode (revisión 2026-12-08)

| # | Decisión | Estado | Dónde se refleja |
|---|---|---|---|
| 1 | Preparar la aplicación de la política v3, con la v2 como `.anterior-v2`, sin eliminar identidades ni registros | **Aprobada** (se ejecuta en P0, tras la autorización) | §7 P0.1 |
| 2 | Guardar el plan literal en `.git/PLAN_R3_CORREGIDO.literal.md`; `docs/planes/` sin correos | **Aprobada** | §7 P0.2 y P0.4, §2B |
| 3 | Redefinición de C4 y C10, con límites claros y C4 coordinada con R0yalCode | **Aprobada** | §6.7 |
| 4 | Redistribución del esfuerzo (C13 → BrTrl3, C16 → Anthony-YP) | **Aprobada y aplicada** | §3, §6.3–§6.6 |
| 5 | Commit del plan con Author R0yalCode, sin coautores, salvo contribuciones sustanciales | **Aprobada** | §7 P0.5 |
| 6 | Ningún correo personal publicado sin consentimiento; `noreply` investigado, no aplicado | **Aprobada**; consentimientos **pendientes** | §2.9, §2.10, §2B |
| 7 | D11: verificación matemática y diagnósticos A y B, sin modificar el cálculo | **Cerrada** sin cambios de código; nota técnica en C11 | §4.4, §6.8, `INFORME_D11.md` |
| 8 | Diagnósticos adicionales de D11 (otras severidades, configuraciones extremas) | **Opcional posterior**, no bloquea | §9 |
| 9 | Política v3 | **Preparada, sin aplicar** hasta «AUTORIZO LA IMPLEMENTACIÓN» | §7 P0.1 |

### D11 · Cierre

- **Cerrada** por R0yalCode el 2026-12-08, sin modificar el motor, el LCG ni el cálculo de referencia de E[L].
- **Documentación:** nota técnica en C11, con el contenido obligatorio del §6.8.
- **Trabajo opcional posterior** (no bloquea la implementación): ampliar el diagnóstico A a otras severidades Johnson SU y a la semilla por defecto con n ≥ 1340 y N = 1000000.

## Anexo E — Revisiones de tareas por cambio de decisiones

| Revisión | Tarea original | Responsable | Motivo | Alcance |
|---|---|---|---|---|
| A1-R1 | A1 (y componentes de A2, mismo responsable) | Dan-San837 | D8 revisada: tema Liquid Glass claro (2026-12-09) | Tokens, superficies de vidrio, capa de compatibilidad adaptada, componentes con variables neutras y tintes claros; contraste WCAG AA verificado |
| A7-R1 | A7 (y A9, mismo responsable) | 7777-C | D8 revisada | Colores y tema de las gráficas sobre fondo claro; VaR y ES siguen en su valor exacto |
| A1-R2 | A1 (y componentes de A2, mismo responsable) | Dan-San837 | D8 definitiva: Graphite & Petroleum Blue (2026-12-09) | Tokens grafito, superficies refinadas sin efectos decorativos, capa de compatibilidad traducida, tintes semánticos en Alerta y Badges; contraste WCAG AA verificado (pruebas y auditoría de los textos renderizados) |
| A7-R2 | A7 (y A9, mismo responsable) | 7777-C | D8 definitiva | Histograma azul acero (barras al 60 %), VaR acero continuo, ES ámbar discontinuo, ejes y cuadrícula discretos, tooltip grafito; insignias de TarjetaGrafica con el acento acero; VaR y ES siguen en su valor exacto |

Las revisiones son commits nuevos: no se modifican ni reescriben los commits de las tareas originales.
