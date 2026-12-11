"""Persistencia local: SQLite para carteras, simulaciones y validaciones; NumPy para pérdidas."""

import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

ESTADOS_ACTIVOS = ("en_cola", "ejecutando")


class ColaLlena(RuntimeError):
    """Se alcanzó el máximo de simulaciones en cola o ejecutándose."""

    def __init__(self, activas: int):
        super().__init__(activas)
        self.activas = activas


def _ahora() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Almacen:
    def __init__(self, directorio: Path):
        self.directorio = Path(directorio)
        self.ruta_db = self.directorio / "app.db"
        self.directorio_perdidas = self.directorio / "perdidas"
        self.directorio_perdidas.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._crear_tablas()

    @contextmanager
    def _conexion(self):
        with self._lock:
            conn = sqlite3.connect(self.ruta_db, timeout=10)
            conn.row_factory = sqlite3.Row
            try:
                yield conn
                conn.commit()
            finally:
                conn.close()

    def _crear_tablas(self) -> None:
        with self._conexion() as c:
            c.executescript(
                """
                CREATE TABLE IF NOT EXISTS carteras (
                    id TEXT PRIMARY KEY,
                    nombre TEXT NOT NULL,
                    origen TEXT NOT NULL,
                    creditos_json TEXT NOT NULL,
                    creado TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS simulaciones (
                    id TEXT PRIMARY KEY,
                    clave TEXT NOT NULL,
                    cartera_id TEXT NOT NULL,
                    configuracion_json TEXT NOT NULL,
                    estado TEXT NOT NULL,
                    progreso REAL NOT NULL DEFAULT 0,
                    error TEXT,
                    advertencia_calidad_json TEXT,
                    resultado_json TEXT,
                    creado TEXT NOT NULL,
                    actualizado TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS escenarios_personalizados (
                    id TEXT PRIMARY KEY,
                    nombre TEXT NOT NULL,
                    descripcion TEXT NOT NULL,
                    configuracion_json TEXT NOT NULL,
                    creado TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS validaciones (
                    id TEXT PRIMARY KEY,
                    semilla INTEGER NOT NULL,
                    muestra INTEGER NOT NULL,
                    resultado_json TEXT NOT NULL,
                    creado TEXT NOT NULL
                );
                """
            )

    # Carteras -----------------------------------------------------------------
    def guardar_cartera(self, cartera_id: str, nombre: str, origen: str, creditos: list[dict]) -> None:
        with self._conexion() as c:
            c.execute(
                "INSERT INTO carteras (id, nombre, origen, creditos_json, creado) VALUES (?, ?, ?, ?, ?)",
                (cartera_id, nombre, origen, json.dumps(creditos), _ahora()),
            )

    def guardar_cartera_si_no_existe(self, cartera_id: str, nombre: str, origen: str, creditos: list[dict]) -> bool:
        """Inserta la cartera solo si su id no existe (atómico). Devuelve si la insertó.

        Lo usan los escenarios base, cuyo id es determinista (escenario + huella del contenido): preparar
        el mismo escenario varias veces reutiliza la cartera y nunca modifica una existente.
        """
        with self._conexion() as c:
            cur = c.execute(
                "INSERT OR IGNORE INTO carteras (id, nombre, origen, creditos_json, creado) VALUES (?, ?, ?, ?, ?)",
                (cartera_id, nombre, origen, json.dumps(creditos), _ahora()),
            )
            return cur.rowcount == 1

    def obtener_cartera(self, cartera_id: str) -> dict | None:
        with self._conexion() as c:
            fila = c.execute("SELECT * FROM carteras WHERE id = ?", (cartera_id,)).fetchone()
        return _cartera_dict(fila) if fila else None

    def listar_carteras(self) -> list[dict]:
        with self._conexion() as c:
            filas = c.execute("SELECT * FROM carteras ORDER BY creado DESC").fetchall()
        return [_cartera_dict(f) for f in filas]

    # Simulaciones -------------------------------------------------------------
    def insertar_simulacion(self, sim: dict) -> None:
        with self._conexion() as c:
            c.execute(
                """INSERT INTO simulaciones
                   (id, clave, cartera_id, configuracion_json, estado, progreso,
                    advertencia_calidad_json, creado, actualizado)
                   VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)""",
                (
                    sim["id"], sim["clave"], sim["cartera_id"], json.dumps(sim["configuracion"]),
                    sim["estado"],
                    json.dumps(sim["advertencia_calidad"]) if sim.get("advertencia_calidad") else None,
                    _ahora(), _ahora(),
                ),
            )

    def insertar_simulacion_si_no_activa(self, sim: dict, max_activas: int | None = None) -> dict | None:
        """Inserta la simulación solo si no hay otra activa con la misma clave, de forma atómica.

        Devuelve None si la insertó, o la simulación activa existente si no. La comprobación y la
        inserción se hacen bajo el mismo Lock y la misma transacción (ronda 3, B3): dos peticiones
        idénticas simultáneas no pueden crear dos simulaciones.
        Con max_activas, lanza ColaLlena si ya hay esa cantidad de simulaciones en cola o ejecutándose
        (comprobado bajo el mismo Lock, así que peticiones simultáneas no pueden superar el límite).
        """
        with self._conexion() as c:
            fila = c.execute(
                "SELECT * FROM simulaciones WHERE clave = ? AND estado IN (?, ?) LIMIT 1",
                (sim["clave"], *ESTADOS_ACTIVOS),
            ).fetchone()
            if fila is not None:
                return _simulacion_dict(fila)
            if max_activas is not None:
                activas = c.execute(
                    "SELECT COUNT(*) FROM simulaciones WHERE estado IN (?, ?)", ESTADOS_ACTIVOS).fetchone()[0]
                if activas >= max_activas:
                    raise ColaLlena(activas)
            c.execute(
                """INSERT INTO simulaciones
                   (id, clave, cartera_id, configuracion_json, estado, progreso,
                    advertencia_calidad_json, creado, actualizado)
                   VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)""",
                (
                    sim["id"], sim["clave"], sim["cartera_id"], json.dumps(sim["configuracion"]),
                    sim["estado"],
                    json.dumps(sim["advertencia_calidad"]) if sim.get("advertencia_calidad") else None,
                    _ahora(), _ahora(),
                ),
            )
            return None

    def transicion_estado(self, sim_id: str, desde: tuple[str, ...], hacia: str, **campos) -> bool:
        """Cambia el estado solo si el actual está en `desde` (UPDATE condicional). Devuelve si cambió.

        Evita que, por ejemplo, una cancelación tardía sobrescriba una simulación ya completada.
        """
        columnas, valores = ["estado = ?", "actualizado = ?"], [hacia, _ahora()]
        for nombre, valor in campos.items():
            if nombre in ("resultado", "resultado_json"):
                nombre, valor = "resultado_json", json.dumps(valor)
            columnas.append(f"{nombre} = ?")
            valores.append(valor)
        marcadores = ", ".join("?" for _ in desde)
        with self._conexion() as c:
            cur = c.execute(
                f"UPDATE simulaciones SET {', '.join(columnas)} WHERE id = ? AND estado IN ({marcadores})",
                (*valores, sim_id, *desde),
            )
            return cur.rowcount == 1

    def actualizar_simulacion(self, sim_id: str, **campos) -> None:
        if not campos:
            return
        columnas = []
        valores = []
        for nombre, valor in campos.items():
            if nombre in ("resultado", "resultado_json"):
                nombre, valor = "resultado_json", json.dumps(valor)
            columnas.append(f"{nombre} = ?")
            valores.append(valor)
        columnas.append("actualizado = ?")
        valores.append(_ahora())
        valores.append(sim_id)
        with self._conexion() as c:
            c.execute(f"UPDATE simulaciones SET {', '.join(columnas)} WHERE id = ?", valores)

    def obtener_simulacion(self, sim_id: str) -> dict | None:
        with self._conexion() as c:
            fila = c.execute("SELECT * FROM simulaciones WHERE id = ?", (sim_id,)).fetchone()
        return _simulacion_dict(fila) if fila else None

    def listar_simulaciones(self) -> list[dict]:
        with self._conexion() as c:
            filas = c.execute("SELECT * FROM simulaciones ORDER BY creado DESC").fetchall()
        return [_simulacion_dict(f) for f in filas]

    def simulacion_activa_con_clave(self, clave: str) -> dict | None:
        with self._conexion() as c:
            fila = c.execute(
                "SELECT * FROM simulaciones WHERE clave = ? AND estado IN (?, ?) LIMIT 1",
                (clave, *ESTADOS_ACTIVOS),
            ).fetchone()
        return _simulacion_dict(fila) if fila else None

    def marcar_huerfanas_como_fallidas(self) -> int:
        """Al arrancar, las simulaciones que quedaron en curso no pueden continuar."""
        with self._conexion() as c:
            cur = c.execute(
                "UPDATE simulaciones SET estado = 'fallida', error = ?, actualizado = ? "
                "WHERE estado IN (?, ?)",
                ("Interrumpida por reinicio del servidor.", _ahora(), *ESTADOS_ACTIVOS),
            )
            return cur.rowcount

    # Pérdidas simuladas (archivo NumPy) ---------------------------------------
    def ruta_perdidas(self, sim_id: str) -> Path:
        return self.directorio_perdidas / f"{sim_id}.npy"

    def guardar_perdidas(self, sim_id: str, perdidas: np.ndarray) -> None:
        np.save(self.ruta_perdidas(sim_id), perdidas)

    def cargar_perdidas(self, sim_id: str) -> np.ndarray | None:
        ruta = self.ruta_perdidas(sim_id)
        return np.load(ruta) if ruta.exists() else None

    # Escenarios personalizados -----------------------------------------------------
    def guardar_escenario_personalizado(self, esc: dict, maximo: int) -> bool:
        """Inserta el escenario si no se ha alcanzado `maximo` (atómico). Devuelve si lo insertó."""
        with self._conexion() as c:
            if c.execute("SELECT COUNT(*) FROM escenarios_personalizados").fetchone()[0] >= maximo:
                return False
            c.execute(
                "INSERT INTO escenarios_personalizados (id, nombre, descripcion, configuracion_json, creado) "
                "VALUES (?, ?, ?, ?, ?)",
                (esc["id"], esc["nombre"], esc["descripcion"], json.dumps(esc["configuracion"]), _ahora()),
            )
            return True

    def listar_escenarios_personalizados(self) -> list[dict]:
        with self._conexion() as c:
            filas = c.execute("SELECT * FROM escenarios_personalizados ORDER BY creado DESC, nombre").fetchall()
        return [_escenario_dict(f) for f in filas]

    def eliminar_escenario_personalizado(self, esc_id: str) -> bool:
        with self._conexion() as c:
            return c.execute("DELETE FROM escenarios_personalizados WHERE id = ?", (esc_id,)).rowcount == 1

    # Validaciones --------------------------------------------------------------
    def guardar_validacion(self, val_id: str, semilla: int, muestra: int, resultado: dict) -> None:
        with self._conexion() as c:
            c.execute(
                "INSERT INTO validaciones (id, semilla, muestra, resultado_json, creado) VALUES (?, ?, ?, ?, ?)",
                (val_id, semilla, muestra, json.dumps(resultado), _ahora()),
            )


def _escenario_dict(fila: sqlite3.Row) -> dict:
    return {
        "id": fila["id"],
        "nombre": fila["nombre"],
        "descripcion": fila["descripcion"],
        "configuracion": json.loads(fila["configuracion_json"]),
        "creado": fila["creado"],
    }


def _cartera_dict(fila: sqlite3.Row) -> dict:
    return {
        "id": fila["id"],
        "nombre": fila["nombre"],
        "origen": fila["origen"],
        "creditos": json.loads(fila["creditos_json"]),
        "creado": fila["creado"],
    }


def _simulacion_dict(fila: sqlite3.Row) -> dict:
    return {
        "id": fila["id"],
        "clave": fila["clave"],
        "cartera_id": fila["cartera_id"],
        "configuracion": json.loads(fila["configuracion_json"]),
        "estado": fila["estado"],
        "progreso": fila["progreso"],
        "error": fila["error"],
        "advertencia_calidad": json.loads(fila["advertencia_calidad_json"]) if fila["advertencia_calidad_json"] else None,
        "resultado": json.loads(fila["resultado_json"]) if fila["resultado_json"] else None,
        "creado": fila["creado"],
        "actualizado": fila["actualizado"],
    }
