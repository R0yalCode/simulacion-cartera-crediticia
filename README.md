# Simulación de riesgo de una cartera crediticia (Monte Carlo)

Aplicación web para calcular pérdidas agregadas de una cartera de créditos mediante simulación Monte Carlo, con VaR y Expected Shortfall al nivel de confianza configurado.

- **Backend** (`backend/`): FastAPI, NumPy, SciPy, Pydantic. Todo el cálculo de riesgo se ejecuta aquí.
- **Frontend** (`frontend/`): React, TypeScript, Tailwind CSS, Recharts. Solo presenta resultados.
- **Documentación** (`docs/`): metodología, supuestos y limitaciones.

> Los parámetros de severidad Johnson SU son valores de arranque **no calibrados**. Las carteras sintéticas son para pruebas y se identifican como tales en toda la interfaz.

## Requisitos

- Python 3.12 o superior con `venv`.
- Node.js 20 o superior y npm.

En Debian o Ubuntu, `python3 -m venv` requiere el paquete del sistema. Sin él falla con `ensurepip is not available`:

```bash
sudo apt install python3-venv
```

## Backend

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements-dev.txt
cd backend
../.venv/bin/python -m uvicorn app.main:app --port 8000
```

Pruebas del backend (desde `backend/`):

```bash
../.venv/bin/python -m pytest
```

Los datos locales (SQLite y pérdidas simuladas) se guardan en `backend/data/`, ignorado por Git. Se puede cambiar con la variable `CARTERA_DATA_DIR`.

## Frontend

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173, con proxy /api hacia el backend
```

Para usar otro puerto del backend: `API_PROXY=http://127.0.0.1:8100 npm run dev`.

Pruebas y compilación:

```bash
npm run typecheck
npm test
npm run build
```

## Flujo de uso

1. **Cartera**: cargue un CSV (`identificador,EAD,PD,rho`) o cree una cartera sintética etiquetada.
2. **Validación del generador**: ejecute las pruebas χ², KS y Ljung–Box sobre el LCG.
3. **Simulación**: configure escenarios, confianza, semilla y severidad, y ejecute. Si el generador rechaza H0, la ejecución requiere confirmación explícita.
4. **Resultados**: histograma, VaR y ES sobre la distribución, curva acumulada, convergencia, frecuencia de incumplimiento y verificación de E[L].
5. **Historial y comparación**: compare hasta cuatro ejecuciones completadas.

## Alcance de la primera fase

Incluye modelo, Monte Carlo, validaciones, API, interfaz y comparación. No incluye exportación a PDF, informes ni impresión.

Consulte `docs/metodologia/modelo.md` para fórmulas, supuestos y limitaciones.
