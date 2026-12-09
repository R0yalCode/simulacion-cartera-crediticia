"""Registro en memoria del progreso de las simulaciones en curso (thread-safe).

El hilo de la simulación publica instantáneas y el bucle asyncio del servidor solo las lee.
- Cada publicación sustituye la entrada completa bajo un Lock y guarda la instantánea ya
  serializada en JSON (cadena inmutable): un lector nunca ve un estado intermedio.
- La versión es monótona por simulación y se incluye en el JSON publicado.
- La cancelación se solicita con un threading.Event que el hilo de la simulación consulta entre bloques.
- Al finalizar se guarda un evento `fin`; la entrada se conserva `retencion_s` segundos para que los
  clientes que lleguen tarde lo reciban, y después `limpiar()` la elimina.

Requisito de despliegue: el registro vive en la memoria de UN proceso; con varios workers de Uvicorn
cada proceso tendría su propio registro.
"""

import json
import threading
import time
from dataclasses import dataclass, field
from typing import Callable, Optional


@dataclass
class _Entrada:
    version: int = 0
    datos: Optional[str] = None          # última instantánea, JSON
    fin: Optional[str] = None            # evento de finalización, JSON
    finalizado_en: Optional[float] = None
    cancelar: threading.Event = field(default_factory=threading.Event)


@dataclass(frozen=True)
class Lectura:
    version: int
    datos: Optional[str]
    fin: Optional[str]


class RegistroProgreso:
    def __init__(self, retencion_s: float = 60.0, reloj: Callable[[], float] = time.monotonic):
        self._lock = threading.Lock()
        self._entradas: dict[str, _Entrada] = {}
        self.retencion_s = float(retencion_s)
        self._reloj = reloj

    def registrar(self, sim_id: str) -> threading.Event:
        """Crea la entrada (idempotente) y devuelve su evento de cancelación."""
        with self._lock:
            entrada = self._entradas.setdefault(sim_id, _Entrada())
            return entrada.cancelar

    def __contains__(self, sim_id: str) -> bool:
        with self._lock:
            return sim_id in self._entradas

    def publicar(self, sim_id: str, instantanea: dict) -> int:
        """Publica una instantánea; devuelve su versión. Falla si la simulación ya terminó."""
        with self._lock:
            entrada = self._entradas.get(sim_id)
            if entrada is None:
                raise KeyError(sim_id)
            if entrada.fin is not None:
                raise RuntimeError(f"La simulación {sim_id} ya finalizó.")
            version = entrada.version + 1
            datos = json.dumps({**instantanea, "version": version}, ensure_ascii=False, allow_nan=False)
            entrada.version, entrada.datos = version, datos
            return version

    def finalizar(self, sim_id: str, evento_fin: dict) -> int:
        """Registra el evento `fin` (estado final, indicadores o error). Idempotente: el primero gana."""
        with self._lock:
            entrada = self._entradas.get(sim_id)
            if entrada is None:
                raise KeyError(sim_id)
            if entrada.fin is None:
                entrada.version += 1
                entrada.fin = json.dumps({**evento_fin, "version": entrada.version}, ensure_ascii=False, allow_nan=False)
                entrada.finalizado_en = self._reloj()
            return entrada.version

    def leer(self, sim_id: str) -> Optional[Lectura]:
        with self._lock:
            entrada = self._entradas.get(sim_id)
            return None if entrada is None else Lectura(entrada.version, entrada.datos, entrada.fin)

    def solicitar_cancelacion(self, sim_id: str) -> bool:
        """Activa la bandera de cancelación. Devuelve False si no existe o ya finalizó."""
        with self._lock:
            entrada = self._entradas.get(sim_id)
            if entrada is None or entrada.fin is not None:
                return False
            entrada.cancelar.set()
            return True

    def cancelacion_solicitada(self, sim_id: str) -> bool:
        with self._lock:
            entrada = self._entradas.get(sim_id)
            return entrada is not None and entrada.cancelar.is_set()

    def limpiar(self) -> int:
        """Elimina las entradas finalizadas hace más de `retencion_s`; devuelve cuántas."""
        ahora = self._reloj()
        with self._lock:
            caducadas = [k for k, e in self._entradas.items()
                         if e.finalizado_en is not None and ahora - e.finalizado_en >= self.retencion_s]
            for k in caducadas:
                del self._entradas[k]
            return len(caducadas)
