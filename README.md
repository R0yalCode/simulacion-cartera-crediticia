# Simulación de Cartera Crediticia

Aplicación web para estimar la distribución de pérdidas de una cartera de créditos mediante simulación Monte Carlo y calcular, a partir de ella, el **Value at Risk (VaR)** y el **Expected Shortfall (ES)** al nivel de confianza elegido.

El cálculo se realiza íntegramente en un backend en Python (FastAPI, NumPy, SciPy). El frontend (React y TypeScript) solo configura las simulaciones y presenta los resultados.

> **Aviso.** Los parámetros de severidad Johnson SU que trae la aplicación son valores de arranque **no calibrados** con datos reales. Las carteras sintéticas sirven para pruebas y demostración, y se identifican como tales en toda la interfaz. Los resultados no deben usarse para decisiones reales de riesgo sin una calibración previa.

## Tabla de contenidos

1. [Presentación del proyecto](#1-presentación-del-proyecto)
2. [Objetivo y funcionamiento](#2-objetivo-y-funcionamiento)
3. [Fundamento matemático](#3-fundamento-matemático)
4. [Tecnologías utilizadas](#4-tecnologías-utilizadas)
5. [Requisitos previos](#5-requisitos-previos)
6. [Instalación](#6-instalación)
7. [Ejecución del sistema](#7-ejecución-del-sistema)
8. [Uso de la aplicación](#8-uso-de-la-aplicación)
9. [API REST](#9-api-rest)
10. [Estructura del proyecto](#10-estructura-del-proyecto)
11. [Pruebas y validación](#11-pruebas-y-validación)
12. [Consideraciones y limitaciones](#12-consideraciones-y-limitaciones)
13. [Estado del proyecto y contribuciones](#13-estado-del-proyecto-y-contribuciones)
14. [Licencia](#14-licencia)

---

## 1. Presentación del proyecto

### Contexto

Una entidad que concede créditos asume el riesgo de que algunos prestatarios no paguen. La pérdida total de la cartera en un horizonte dado es una **variable aleatoria**: depende de cuántos créditos incumplen, de cuánto se pierde en cada incumplimiento y de que los incumplimientos tienden a concentrarse cuando empeora la situación económica general.

Para gestionar ese riesgo no basta con la pérdida media: hace falta conocer la **cola** de la distribución, es decir, cuánto se puede perder en los escenarios adversos poco frecuentes.

### Objetivo general

Construir una herramienta que, a partir de una cartera de créditos descrita por su exposición (EAD), su probabilidad de incumplimiento (PD) y su correlación con el factor sistemático (ρ):

- genere escenarios de pérdida con un modelo de incumplimiento correlacionado y una severidad aleatoria;
- estime la distribución de la pérdida agregada mediante Monte Carlo;
- calcule la pérdida esperada, el VaR y el Expected Shortfall;
- presente los resultados de forma visual, reproducible (con semilla) y comparable entre ejecuciones.

### Utilidad en la gestión del riesgo de crédito

- **Pérdida esperada:** referencia para provisiones.
- **VaR y ES:** miden la pérdida en la cola de la distribución, relacionada con el capital necesario para absorber pérdidas inesperadas.
- **Comparación de ejecuciones:** permite observar cómo cambian las métricas al variar la cartera, la confianza, la semilla o la severidad.

---

## 2. Objetivo y funcionamiento

### Flujo general

```text
Cartera (CSV o sintética)
        │
        ▼
Configuración: escenarios, confianza, semilla, severidad Johnson SU
        │
        ▼
Validación automática del generador LCG (χ², KS, Ljung–Box)
        │   si alguna prueba rechaza H0 → se pide confirmación explícita
        ▼
Monte Carlo en segundo plano (por bloques de escenarios)
   LCG → uniformes → normales → incumplimientos (factor gaussiano)
                              → severidad (Johnson SU + logística)
        │
        ▼
Pérdida agregada por escenario → E[L], VaR, ES, histograma, ECDF, convergencia
        │
        ▼
Resultados, historial y comparación en la interfaz
```

### Funcionalidades implementadas

| Funcionalidad | Estado |
|---|---|
| Carga de carteras CSV con validación por fila | Implementada (backend e interfaz) |
| Generación de carteras sintéticas etiquetadas | Implementada (backend e interfaz) |
| Validación estadística del generador LCG | Implementada (backend e interfaz) |
| Simulación Monte Carlo configurable en segundo plano | Implementada (backend e interfaz) |
| Barra de progreso de la simulación | Implementada (la interfaz consulta el estado cada 0,5 s) |
| Rechazo de simulaciones idénticas simultáneas | Implementada (backend e interfaz) |
| Resultados: indicadores, histograma, ECDF, convergencia, incumplimientos, verificación de E[L] | Implementada |
| Historial y comparación de 2 a 4 ejecuciones | Implementada |
| Página de modelos con fórmulas, parámetros y supuestos | Implementada (fórmulas en texto) |
| Flujo de progreso en vivo por SSE (`/stream`) y consulta `/progress` | Implementado en el backend; **la interfaz aún no lo usa** |
| Cancelación de simulaciones (`/cancel`) | Implementada en el backend; **sin botón en la interfaz** |

### Funcionalidades en desarrollo (no integradas en la interfaz)

El código incluye piezas de la ronda de modernización que **existen y tienen pruebas, pero todavía no están conectadas a las páginas**:

- cliente SSE y hook `useSimulacionEnVivo` para el seguimiento en vivo;
- componente `Formula` que renderiza fórmulas con KaTeX;
- componentes visuales `GlassCard` y `TarjetaMetrica`;
- textos de ayuda contextual para los parámetros (`content/ayudas.ts`).

Fuera del alcance actual: exportación a PDF, generación de informes e impresión.

---

## 3. Fundamento matemático

La descripción completa de supuestos y limitaciones está en [`docs/metodologia/modelo.md`](docs/metodologia/modelo.md). Aquí se resumen los procedimientos que implementa el código.

### 3.1 Generador congruencial lineal (LCG)

$$
X_{n+1} = (a\,X_n + c) \bmod m, \qquad U_n = \frac{X_n + 1/2}{m}
$$

| Símbolo | Significado | Valor |
|---|---|---|
| $a$ | multiplicador | 1 664 525 |
| $c$ | incremento | 1 013 904 223 |
| $m$ | módulo | $2^{32}$ |
| $X_0$ | semilla | configurable (por defecto 123 456 789) |
| $U_n$ | uniforme en $(0,1)$ | el desplazamiento $1/2$ evita los valores 0 y 1 |

El generador tiene periodo completo $2^{32}$. Una simulación con $N$ escenarios y $n$ créditos consume $K = N(1+2n)$ uniformes; las configuraciones con $K > 2^{32}$ se rechazan para no reutilizar valores del ciclo.

### 3.2 Transformación a normal estándar

Se usa la inversa de la función de distribución normal (método de la transformada inversa):

$$
Z = \Phi^{-1}(U)
$$

### 3.3 Incumplimiento: modelo de un factor gaussiano (Vasicek)

Cada crédito $i$ tiene un activo latente que depende de un factor sistemático común $Z$ y de un componente idiosincrático $\varepsilon_i$, ambos $N(0,1)$ e independientes:

$$
X_i = \sqrt{\rho_i}\,Z + \sqrt{1-\rho_i}\,\varepsilon_i, \qquad D_i = \mathbb{1}\{X_i < \Phi^{-1}(PD_i)\}
$$

con lo que $P(D_i = 1) = PD_i$. Condicionado a $Z = z$, la probabilidad de incumplimiento es:

$$
p_i(z) = \Phi\!\left(\frac{\Phi^{-1}(PD_i) - \sqrt{\rho_i}\,z}{\sqrt{1-\rho_i}}\right)
$$

- $PD_i$: probabilidad de incumplimiento, con $0 < PD_i < 1$.
- $\rho_i$: correlación con el factor sistemático, con $0 \le \rho_i < 1$. Cuanto mayor es $\rho_i$, más tienden los incumplimientos a ocurrir juntos.

### 3.4 Severidad: Johnson SU con transformación logística

Para cada crédito y escenario se genera una normal independiente $Z_{LGD}$ (distinta de $Z$ y de $\varepsilon_i$):

$$
Y = \xi + \lambda \sinh\!\left(\frac{Z_{LGD} - \gamma}{\delta}\right), \qquad LGD = \frac{1}{1 + e^{-Y}}
$$

- $\xi$: localización; $\lambda > 0$: escala; $\gamma$ y $\delta > 0$: forma.
- La función logística lleva $Y$ al intervalo $[0,1]$. Por la precisión de coma flotante puede saturar en exactamente 0 o 1 para $|Y|$ muy grande.
- Valores por defecto (no calibrados): $\xi = 0,\ \lambda = 1,\ \gamma = 0,\ \delta = 1$.

### 3.5 Pérdidas individuales y agregadas

$$
L_i = EAD_i \cdot LGD_i \cdot D_i, \qquad L = \sum_{i=1}^{n} L_i
$$

La EAD es determinista y los parámetros de severidad son los mismos para toda la cartera.

### 3.6 Monte Carlo

En cada escenario $s = 1, \dots, N$ se consumen $1 + 2n$ uniformes en orden fijo: $U_0$ para el factor $Z_s$, $U_1, \dots, U_n$ para los $\varepsilon_{i,s}$ y $U_{n+1}, \dots, U_{2n}$ para las severidades. Gracias a este orden, el resultado es reproducible con la misma semilla y no depende del tamaño de bloque con que se procesen los escenarios.

### 3.7 Medidas de riesgo

Con $L_{(1)} \le \dots \le L_{(N)}$ las pérdidas simuladas ordenadas y $\alpha$ el nivel de confianza:

$$
\widehat{E[L]} = \frac{1}{N}\sum_{s=1}^{N} L_s, \qquad
\mathrm{VaR}_\alpha = L_{(\lceil \alpha N \rceil)}
$$

$$
\mathrm{ES}_\alpha = \mathrm{VaR}_\alpha + \frac{1}{(1-\alpha)N}\sum_{s=1}^{N}\left(L_s - \mathrm{VaR}_\alpha\right)^+
$$

El VaR es el cuantil empírico (siempre un valor observado de la muestra). El ES usa el estimador de Rockafellar–Uryasev, que equivale a promediar la función cuantil empírica sobre $[\alpha, 1]$ y trata correctamente los empates y los casos con $\alpha N$ no entero.

### 3.8 Verificación de la pérdida esperada

Bajo independencia entre incumplimiento y severidad:

$$
E[L] = \sum_{i=1}^{n} EAD_i \cdot PD_i \cdot E[LGD]
$$

$E[LGD]$ no tiene forma cerrada con este modelo, así que se estima con una muestra independiente de un millón de valores. La aplicación compara la pérdida esperada simulada con esta referencia usando una tolerancia de 4 errores estándar combinados.

---

## 4. Tecnologías utilizadas

Las versiones son los mínimos declarados en `backend/requirements*.txt` y los rangos de `frontend/package.json`.

### Backend

| Tecnología | Versión | Uso |
|---|---|---|
| Python | 3.12 o superior | Lenguaje del backend |
| FastAPI | ≥ 0.110 | API REST y flujo SSE |
| Uvicorn | ≥ 0.29 | Servidor ASGI |
| Pydantic | ≥ 2.6 | Validación de las peticiones |
| NumPy | ≥ 2.0 | Cálculo vectorizado y LCG por bloques |
| SciPy | ≥ 1.13 | $\Phi$, $\Phi^{-1}$, logística y pruebas estadísticas |
| SQLite (biblioteca estándar) | — | Persistencia de carteras, simulaciones y validaciones |
| pytest / httpx | ≥ 8 / ≥ 0.27 | Pruebas (solo desarrollo) |

### Frontend

| Tecnología | Versión | Uso |
|---|---|---|
| React / React DOM | ^19.3 | Interfaz de usuario |
| TypeScript | ^5.9 | Tipado estático |
| Vite | ^7.3 | Servidor de desarrollo, proxy y compilación |
| React Router | ^7.18 | Navegación entre páginas |
| Tailwind CSS | ^4.3 | Estilos |
| Recharts | ^3.11 | Gráficas |
| KaTeX | ^0.19 | Renderizado de fórmulas (componente aún no integrado) |
| Inter (`@fontsource-variable/inter`) | ^5.3 | Tipografía |
| Vitest, Testing Library, jsdom | ^3.2 / ^16.3 / ^26.1 | Pruebas |

### Almacenamiento

- `backend/data/app.db`: base SQLite con carteras, simulaciones y validaciones.
- `backend/data/perdidas/`: vectores de pérdidas simuladas en formato NumPy.

La carpeta se crea automáticamente al iniciar el backend y está excluida de Git.

---

## 5. Requisitos previos

| Herramienta | Versión | Notas |
|---|---|---|
| Git | cualquiera reciente | Para clonar el repositorio |
| Python | 3.12 o superior, con el módulo `venv` | Verificado con Python 3.14 |
| Node.js | 20.19 o superior (o 22.12 o superior) | Exigido por Vite 7; verificado con Node 24 |
| npm | incluido con Node.js | Verificado con npm 11 |

En Debian o Ubuntu, `python3 -m venv` necesita el paquete del sistema `python3-venv`. Sin él falla con el mensaje `ensurepip is not available`:

```bash
sudo apt install python3-venv
```

No se necesitan servicios externos: no hay base de datos que instalar ni claves de API.

---

## 6. Instalación

Todos los comandos se ejecutan desde una terminal. Los de Linux y macOS usan `bash`; las diferencias para Windows se indican aparte.

### 6.1 Clonar el repositorio

```bash
git clone https://github.com/R0yalCode/simulacion-cartera-crediticia.git
cd simulacion-cartera-crediticia
```

Descarga el proyecto y entra en su carpeta raíz. El resto de pasos parten de ella.

### 6.2 Backend: entorno virtual y dependencias

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements-dev.txt
```

- `python3 -m venv .venv` crea un entorno virtual aislado en `.venv/`.
- `source .venv/bin/activate` lo activa en la terminal actual (el indicador muestra `(.venv)`).
- `pip install -r backend/requirements-dev.txt` instala las dependencias de ejecución y de pruebas. Si solo se quiere ejecutar la aplicación, basta con `backend/requirements.txt`.

En Windows (PowerShell), el entorno se activa con `.venv\Scripts\Activate.ps1` en lugar de `source .venv/bin/activate`, y el intérprete suele invocarse como `python` en lugar de `python3`.

### 6.3 Frontend: dependencias

```bash
cd frontend
npm install
cd ..
```

Instala en `frontend/node_modules/` las dependencias fijadas en `package-lock.json`.

### 6.4 Variables de entorno (opcionales)

El proyecto no necesita un archivo `.env`. Hay dos variables opcionales:

| Variable | Componente | Valor por defecto | Para qué sirve |
|---|---|---|---|
| `CARTERA_DATA_DIR` | Backend | `backend/data` | Carpeta de la base SQLite y de las pérdidas simuladas |
| `API_PROXY` | Frontend (Vite) | `http://127.0.0.1:8000` | Dirección del backend a la que se reenvían las peticiones `/api` |

### 6.5 Base de datos

No requiere preparación: al iniciarse, el backend crea la carpeta de datos, la base SQLite y sus tablas si no existen. Si el servidor se detuvo con simulaciones a medias, al reiniciarse las marca como fallidas.

---

## 7. Ejecución del sistema

Se necesitan **dos terminales**: una para el backend y otra para el frontend. Inicie primero el backend.

### 7.1 Backend (terminal 1)

```bash
source .venv/bin/activate
cd backend
python -m uvicorn app.main:app --port 8000
```

La API queda disponible en `http://127.0.0.1:8000`. Debe ejecutarse **un único proceso** de Uvicorn (sin `--workers`): el progreso en vivo se guarda en memoria del proceso.

Si el puerto 8000 está ocupado, use otro (por ejemplo `--port 8010`) y apunte el frontend a él con `API_PROXY` (ver 7.2).

### 7.2 Frontend (terminal 2)

```bash
cd frontend
npm run dev
```

Abra `http://localhost:5173` en el navegador. Vite reenvía las peticiones `/api` al backend.

Si el backend usa otro puerto:

```bash
API_PROXY=http://127.0.0.1:8010 npm run dev
```

### 7.3 Comprobar que funciona

1. Backend: abra `http://127.0.0.1:8000/api/v1/health`. Debe responder `{"estado":"ok"}`.
2. Documentación interactiva de la API (generada por FastAPI): `http://127.0.0.1:8000/docs`.
3. Frontend: el **Dashboard** de `http://localhost:5173` debe cargar sin el mensaje «No se pudo conectar con el backend».

### 7.4 Compilación para producción (opcional)

```bash
cd frontend
npm run build
npm run preview
```

`npm run build` comprueba los tipos y genera `frontend/dist/`; `npm run preview` sirve esa compilación en local. El proyecto no incluye una configuración de despliegue en producción.

---

## 8. Uso de la aplicación

El menú lateral da acceso a las secciones: **Dashboard**, **Cartera**, **Modelos**, **Validación del generador**, **Simulación** e **Historial y comparación**.

### 8.1 Dashboard

Resume el número de carteras y simulaciones, y el VaR y el ES de la última simulación completada.

### 8.2 Preparar la cartera (Cartera)

Hay dos opciones:

- **Cargar un archivo CSV** con las columnas obligatorias `identificador, EAD, PD, rho`. Se admite separador coma, o punto y coma con coma decimal. Máximo 5 000 créditos y 2 MB.

  ```csv
  identificador,EAD,PD,rho
  C-001,25000,0.02,0.12
  C-002,40000,0.015,0.20
  C-003,12000,0.05,0.08
  ```

  Reglas: identificadores únicos y no vacíos, $EAD > 0$, $0 < PD < 1$ y $0 \le \rho < 1$. Si alguna fila no es válida, la carga se rechaza y se muestran todos los errores con su número de fila.

- **Crear una cartera sintética** de 10 a 1 000 créditos a partir de una semilla. Sus valores se generan en rangos arbitrarios (EAD entre 1 000 y 50 000, PD entre 0,5 % y 5 %, ρ entre 0,05 y 0,25) y se marcan como «SINTÉTICA – solo pruebas».

Al seleccionar una cartera se ven sus créditos, la EAD total, la PD ponderada por EAD y el ρ medio.

### 8.3 Consultar los modelos (Modelos)

Muestra las fórmulas de cada etapa (generación, transformación, incumplimiento, severidad, agregación y medición), sus parámetros, los valores por defecto y los supuestos del modelo.

### 8.4 Validar el generador (Validación del generador)

Ejecuta sobre el LCG, con la semilla y el tamaño de muestra elegidos (50 000, 100 000 o 500 000 en la interfaz; la API admite de 10 000 a 1 000 000):

- χ² de uniformidad (100 intervalos);
- Kolmogórov–Smirnov de uniformidad;
- Kolmogórov–Smirnov de normalidad sobre $\Phi^{-1}(U)$;
- Ljung–Box de autocorrelación (10 rezagos).

Se usa $\alpha = 0{,}05$ con corrección de Holm, y se muestran los p-valores originales y ajustados.

### 8.5 Configurar e iniciar la simulación (Simulación)

| Parámetro | Rango | Por defecto |
|---|---|---|
| Cartera | cualquiera de las cargadas | la primera de la lista |
| Número de escenarios | 1 000 a 1 000 000 | 100 000 |
| Nivel de confianza | $(0, 1)$ | 0,99 |
| Semilla | 0 a $2^{32}-1$ | 123 456 789 |
| Severidad $\xi, \lambda, \gamma, \delta$ | $\lambda > 0$, $\delta > 0$ | 0, 1, 0, 1 (no calibrados) |

Al pulsar el botón de ejecución:

- el backend valida el generador con la semilla elegida; si alguna prueba rechaza H0, la interfaz muestra la advertencia y exige marcar una confirmación para continuar;
- si ya hay en curso una simulación idéntica (misma cartera y configuración), se rechaza la nueva y se indica la existente;
- si $N(1+2n) > 2^{32}$, la configuración se rechaza e indica el máximo de escenarios posible para esa cartera.

### 8.6 Observar el progreso

La sección **Ejecución** muestra el estado (en cola, ejecutando, completada, fallida) y una barra de progreso por bloques de escenarios calculados. Al completarse, la aplicación abre automáticamente la página de resultados. El backend ejecuta hasta dos simulaciones a la vez; las demás esperan en cola.

### 8.7 Consultar e interpretar los resultados

| Elemento | Cómo interpretarlo |
|---|---|
| VaR al nivel $\alpha$ | Pérdida que no se supera en una proporción $\alpha$ de los escenarios simulados |
| Expected Shortfall | Pérdida media en la cola, a partir del VaR; siempre $\ge$ VaR |
| Pérdida esperada y desviación estándar | Media y dispersión de la pérdida agregada simulada |
| Pérdida mínima y máxima | Extremos observados en la muestra |
| Frecuencia de incumplimiento | Proporción media de créditos que incumplen por escenario |
| Histograma de pérdidas | Forma de la distribución, con VaR y ES marcados |
| Distribución acumulada | Probabilidad de no superar cada nivel de pérdida |
| Evolución de la simulación | VaR, ES y pérdida esperada con un número creciente de escenarios; si las curvas se estabilizan, el número de escenarios es suficiente para esa precisión |
| Créditos con mayor frecuencia de incumplimiento | Frecuencia observada frente a la PD de cada crédito |
| Verificación de la pérdida esperada | Compara E[L] simulada con $\sum EAD_i \cdot PD_i \cdot E[LGD]$ |
| Configuración usada | Parámetros exactos de la ejecución, para reproducirla |

### 8.8 Historial y comparación

El historial lista todas las ejecuciones. Se pueden seleccionar de 2 a 4 simulaciones completadas para ver sus indicadores lado a lado, las distribuciones acumuladas superpuestas y la estabilidad del VaR, del ES y de la pérdida esperada. La aplicación avisa si se mezclan carteras reales y sintéticas, si las carteras son distintas o si se repite la semilla.

---

## 9. API REST

Todas las rutas cuelgan de `/api/v1`. La documentación interactiva completa está en `/docs` con el backend en marcha.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Estado del servicio |
| POST | `/portfolios` | Crear cartera desde CSV (`nombre`, `contenido_csv`) |
| POST | `/portfolios/sintetica` | Crear cartera sintética (`numero_creditos`, `semilla`) |
| GET | `/portfolios` | Listar carteras |
| GET | `/portfolios/{id}` | Resumen de una cartera |
| GET | `/portfolios/{id}/credits` | Créditos paginados (`desplazamiento`, `limite`) |
| POST | `/simulations` | Iniciar simulación (responde 202) |
| GET | `/simulations` | Listar simulaciones |
| GET | `/simulations/{id}` | Estado de una simulación |
| POST | `/simulations/{id}/cancel` | Solicitar la cancelación |
| GET | `/simulations/{id}/progress` | Última instantánea de progreso (consulta puntual) |
| GET | `/simulations/{id}/stream` | Progreso en vivo mediante Server-Sent Events |
| GET | `/simulations/{id}/results` | Resultados completos |
| GET | `/simulations/{id}/expected-loss-check` | Verificación de la pérdida esperada |
| GET | `/models` | Modelos, fórmulas, parámetros por defecto y supuestos |
| POST | `/validation` | Pruebas estadísticas del generador (`semilla`, `muestra`) |

Ejemplo con la API en marcha:

```bash
curl -X POST http://127.0.0.1:8000/api/v1/portfolios/sintetica \
     -H "Content-Type: application/json" \
     -d '{"numero_creditos": 50}'
```

---

## 10. Estructura del proyecto

```text
simulacion-cartera-crediticia/
├── backend/
│   ├── app/
│   │   ├── main.py              # Aplicación FastAPI, CORS y manejo de errores
│   │   ├── config.py            # Constantes del LCG, límites y valores por defecto
│   │   ├── api/                 # Rutas REST/SSE y esquemas Pydantic
│   │   ├── domain/              # Cartera, cartera sintética y modelo de riesgo
│   │   ├── generators/          # LCG y transformaciones (normal, Johnson SU, logística)
│   │   ├── simulation/          # Motor Monte Carlo, cadencia, instantáneas y registro de progreso
│   │   ├── risk/                # VaR, ES, histograma, ECDF y convergencia
│   │   ├── validation/          # Pruebas del generador y verificación de E[L]
│   │   ├── services/            # Casos de uso y lectura de CSV
│   │   └── repositories/        # Persistencia SQLite y archivos de pérdidas
│   ├── tests/                   # Pruebas con pytest
│   ├── requirements.txt         # Dependencias de ejecución
│   ├── requirements-dev.txt     # Dependencias de ejecución y pruebas
│   └── pytest.ini
├── frontend/
│   ├── src/
│   │   ├── pages/               # Páginas de la aplicación
│   │   ├── components/          # Componentes de interfaz
│   │   ├── charts/              # Gráficas con Recharts
│   │   ├── hooks/               # Seguimiento en vivo (aún no integrado)
│   │   ├── content/             # Textos de modelos y ayudas
│   │   ├── services/api.ts      # Cliente HTTP de la API
│   │   ├── types/               # Tipos de las respuestas de la API
│   │   └── utils/               # Formato y valores por defecto
│   ├── tests/                   # Pruebas con Vitest y Testing Library
│   ├── package.json
│   └── vite.config.ts           # Proxy /api y configuración de pruebas
├── docs/
│   ├── metodologia/modelo.md    # Modelo, supuestos y limitaciones
│   ├── planes/                  # Plan de la ronda de modernización
│   └── revisiones/              # Procedimiento y fichas de revisión de tareas
├── LICENSE
└── README.md
```

---

## 11. Pruebas y validación

### 11.1 Backend

Con el entorno virtual activado:

```bash
cd backend
python -m pytest
```

Ejecuta las pruebas de `backend/tests/` (la configuración está en `pytest.ini`).

### 11.2 Frontend

```bash
cd frontend
npm run typecheck   # comprobación de tipos con TypeScript (tsc --noEmit)
npm test            # pruebas con Vitest (vitest run)
npm run build       # comprobación de tipos y compilación de producción
```

### 11.3 Qué se comprueba del modelo

| Aspecto | Qué verifican las pruebas |
|---|---|
| LCG | Coincidencia exacta del cálculo por bloques con la recurrencia secuencial; reproducibilidad; uniformes estrictamente en $(0,1)$; rechazo de parámetros inválidos |
| Transformaciones | $\Phi^{-1}$, Johnson SU y logística en casos calculados a mano, incluida la saturación de la LGD |
| Monte Carlo | Reproducibilidad con la semilla; independencia del resultado respecto al tamaño de bloque; consumo de $1+2n$ uniformes por escenario; rechazo de $N(1+2n) > 2^{32}$; frecuencia de incumplimiento cercana a la PD y verificación de E[L] en casos concretos |
| VaR y ES | Definiciones en muestras pequeñas con empates y $\alpha N$ no entero; casos límite |
| Curvas de convergencia | Uso de prefijos exactos de la muestra, último punto igual a la muestra completa y ES ≥ VaR en cada punto |
| CSV | Columnas, separadores, BOM, valores no numéricos, duplicados y límites |
| API | Códigos de respuesta, mensajes de error, SSE, progreso, cancelación y rechazo de duplicadas |
| Frontend | Renderizado de páginas, estados de carga y error, gráficas, formato numérico y cliente de la API |

Las pruebas comprueban el comportamiento en los casos que cubren; **no son una demostración matemática** de que el modelo sea correcto en general. Las pruebas estadísticas del generador miden propiedades concretas (distribución marginal y autocorrelación serial) con una muestra finita.

---

## 12. Consideraciones y limitaciones

### Supuestos del modelo

- La EAD de cada crédito es determinista.
- Severidad independiente del incumplimiento y del factor sistemático (no modela la relación entre PD y LGD en crisis).
- Un único conjunto de parámetros Johnson SU para toda la cartera.
- Un solo factor sistemático gaussiano: no representa dependencia sectorial ni dependencia de cola más fuerte que la gaussiana.
- Horizonte de un periodo, sin migraciones de calificación.

### Naturaleza de los resultados

- **Resultados de simulación:** VaR, ES y pérdida esperada son **estimaciones estadísticas** con error de muestreo; varían con la semilla y el número de escenarios.
- **Reproducibilidad:** la misma cartera, configuración y semilla producen exactamente los mismos resultados. Esto es una propiedad del cálculo, no una garantía de exactitud.
- **Validación del generador:** no rechazar H0 no demuestra que los números sean independientes ni perfectamente uniformes. χ² y KS solo examinan la distribución marginal; Ljung–Box, la autocorrelación serial. Los dos KS son equivalentes cuando $\Phi^{-1}$ es exacta, así que no aportan evidencia independiente.
- **Periodo del LCG:** el periodo completo garantiza que no se repiten valores dentro de una simulación, pero no demuestra independencia estadística. Un LCG de módulo $2^{32}$ no es adecuado para aplicaciones criptográficas.
- **Verificación de E[L]:** es una comprobación con tolerancia estadística, válida solo bajo el supuesto de independencia entre incumplimiento y severidad.

### Limitaciones técnicas

- Los parámetros de severidad por defecto **no están calibrados**.
- El progreso en vivo (SSE) requiere un único proceso de Uvicorn.
- Como máximo dos simulaciones se ejecutan en paralelo; las demás esperan en cola.
- Cartera CSV: máximo 5 000 créditos y 2 MB. Cartera sintética: 10 a 1 000 créditos.
- La aplicación está pensada para uso local: no tiene autenticación ni configuración de despliegue.

### Pendiente de integrar en la interfaz

- Seguimiento en vivo por SSE (la interfaz usa consultas periódicas al estado).
- Botón de cancelación de simulaciones.
- Fórmulas con KaTeX, ayudas contextuales de los parámetros y nuevos componentes visuales.

---

## 13. Estado del proyecto y contribuciones

### Estado

Proyecto académico en desarrollo activo. La primera fase está completa: modelo, motor Monte Carlo, medidas de riesgo, validaciones, API, interfaz, historial y comparación. La ronda de modernización en curso ya incorporó en el backend el seguimiento en vivo (SSE), la cancelación y el rechazo de simulaciones duplicadas, y en el frontend varios componentes y utilidades que aún falta conectar a las páginas (ver [funcionalidades en desarrollo](#funcionalidades-en-desarrollo-no-integradas-en-la-interfaz)).

### Cómo contribuir

1. Cree una rama `feature/<descripción>` a partir de `develop`.
2. Haga commits pequeños con el formato Conventional Commits, por ejemplo `feat(simulation): ...`, `fix(api): ...`, `docs(readme): ...` o `test(frontend): ...`.
3. Antes de proponer el cambio, ejecute las pruebas del backend y, en el frontend, `npm run typecheck`, `npm test` y `npm run build`.
4. Proponga la integración en `develop`. La rama `main` recibe solo versiones estables.

Los procedimientos internos de revisión de tareas están en [`docs/revisiones/`](docs/revisiones/). Las personas que han contribuido figuran en el historial de commits del repositorio.

---

## 14. Licencia

Distribuido bajo la licencia MIT. Consulte el archivo [`LICENSE`](LICENSE).
