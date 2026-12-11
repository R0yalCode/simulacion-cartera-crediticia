"""Escenarios base de simulación: NORMAL, BAJO y BANCA ROTA.

Son la única definición de los tres escenarios (el frontend los lee de GET /api/v1/scenarios). Son
inmutables: no hay ninguna operación que los modifique; el usuario puede editar los valores cargados en
el formulario, pero eso no altera estas definiciones.

La cartera de cada escenario se construye con los mecanismos reales del backend:
- NORMAL: generador sintético (domain/sintetica.py) con 200 créditos y semilla 123456789.
- BAJO y BANCA ROTA: los CSV de docs/escenarios, leídos con el mismo lector que la carga de CSV.
Los valores de «referencia» (EAD total, PD ponderada, ρ medio) son los del informe
docs/informes/INFORME_INTERACCION_Y_ESCENARIOS.md; se muestran como referencia y las pruebas comprueban
que la cartera generada o leída coincide con ellos. No se usan para construir nada.
"""

from dataclasses import asdict, dataclass, field
from types import MappingProxyType

from app.config import CONFIANZA_DEFECTO, ESCENARIOS_DEFECTO, SEMILLA_DEFECTO


@dataclass(frozen=True)
class CarteraEscenario:
    tipo: str                    # "sintetica" | "csv"
    nombre: str
    numero_creditos: int
    semilla: int | None = None   # solo sintética
    archivo: str | None = None   # solo csv (dentro de config.DIR_ESCENARIOS)


@dataclass(frozen=True)
class ReferenciaCartera:
    ead_total: float
    pd_ponderada: float
    rho_media: float


@dataclass(frozen=True)
class EscenarioBase:
    id: str
    nombre: str
    descripcion: str
    nivel_riesgo: str            # "bajo" | "moderado" | "alto"
    cartera: CarteraEscenario
    referencia: ReferenciaCartera
    escenarios: int = ESCENARIOS_DEFECTO
    confianza: float = CONFIANZA_DEFECTO
    semilla: int = SEMILLA_DEFECTO
    severidad: MappingProxyType = field(default_factory=lambda: MappingProxyType({"xi": 0.0, "lam": 1.0, "gamma": 0.0, "delta": 1.0}))

    def configuracion(self) -> dict:
        """Parámetros de simulación (sin la cartera, que se resuelve al preparar el escenario)."""
        return {
            "escenarios": self.escenarios,
            "confianza": self.confianza,
            "semilla": self.semilla,
            "severidad": dict(self.severidad),
        }

    def a_dict(self) -> dict:
        return {
            "id": self.id,
            "nombre": self.nombre,
            "descripcion": self.descripcion,
            "nivel_riesgo": self.nivel_riesgo,
            "cartera": asdict(self.cartera),
            "referencia": asdict(self.referencia),
            "configuracion": self.configuracion(),
        }


def _severidad(xi: float) -> MappingProxyType:
    return MappingProxyType({"xi": xi, "lam": 1.0, "gamma": 0.0, "delta": 1.0})


ESCENARIOS_BASE: tuple[EscenarioBase, ...] = (
    EscenarioBase(
        id="normal",
        nombre="NORMAL - Cartera de referencia",
        descripcion="Cartera crediticia en condiciones habituales: probabilidad de incumplimiento "
                    "moderada y correlación relativamente baja.",
        nivel_riesgo="moderado",
        cartera=CarteraEscenario(tipo="sintetica", nombre="NORMAL - Cartera de referencia",
                                 numero_creditos=200, semilla=123456789),
        referencia=ReferenciaCartera(ead_total=5_009_887.98, pd_ponderada=0.0263, rho_media=0.145),
        severidad=_severidad(0.0),
    ),
    EscenarioBase(
        id="bajo",
        nombre="BAJO - Cartera saludable",
        descripcion="Cartera de buena calidad crediticia: baja probabilidad de incumplimiento, poca "
                    "correlación entre créditos y severidad de pérdida reducida.",
        nivel_riesgo="bajo",
        cartera=CarteraEscenario(tipo="csv", nombre="BAJO - Cartera saludable",
                                 numero_creditos=200, archivo="escenario_bajo.csv"),
        referencia=ReferenciaCartera(ead_total=5_020_061.58, pd_ponderada=0.0080, rho_media=0.056),
        severidad=_severidad(-2.0),
    ),
    EscenarioBase(
        id="banca_rota",
        nombre="BANCA ROTA - Cartera deteriorada",
        descripcion="Cartera deteriorada: probabilidad de incumplimiento elevada, alta correlación y "
                    "severidad de pérdida elevada.",
        nivel_riesgo="alto",
        cartera=CarteraEscenario(tipo="csv", nombre="BANCA ROTA - Cartera deteriorada",
                                 numero_creditos=200, archivo="escenario_banca_rota.csv"),
        referencia=ReferenciaCartera(ead_total=4_797_527.63, pd_ponderada=0.1139, rho_media=0.600),
        severidad=_severidad(2.5),
    ),
)

_POR_ID = {e.id: e for e in ESCENARIOS_BASE}


def escenario_base(escenario_id: str) -> EscenarioBase | None:
    return _POR_ID.get(escenario_id)
