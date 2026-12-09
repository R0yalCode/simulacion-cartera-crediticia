"""Instantáneas parciales (ronda 3, A14): contrato y coherencia con el resultado final."""

import json
import math
from pathlib import Path

import numpy as np
import pytest

from app.domain.modelo import ParametrosSeveridad
from app.domain.sintetica import generar_cartera_sintetica
from app.risk import metricas
from app.services.casos_uso import _calcular_resultados
from app.simulation.instantaneas import (CLAVES, PUNTOS_SERIE, ConstructorInstantaneas, cota_redonda, ic95_var)
from app.simulation.montecarlo import simular

SEV = ParametrosSeveridad(xi=0.0, lam=1.0, gamma=0.0, delta=1.0)
FIXTURE = Path(__file__).parent / "fixtures" / "instantanea.json"


def _ejecucion(n=20, N=3000, semilla=3, alfa=0.99):
    cartera = generar_cartera_sintetica("inst", n, 5)
    v = cartera.vectores()
    r = simular(v["ead"], v["pd"], v["rho"], N, semilla, SEV)
    c = ConstructorInstantaneas("sim-prueba", N, alfa, n, float(v["pd"].mean()))
    return cartera, r, c


def _pasos(N, b):
    return list(range(b, N, b)) + [N]


def _estructura(x):
    if isinstance(x, dict):
        return {k: _estructura(v) for k, v in x.items()}
    if isinstance(x, list):
        return "lista"
    return type(x).__name__ if x is not None else "nulo"


def test_contrato_claves_y_json_sin_nan():
    _, r, c = _ejecucion()
    inst = c.construir(1000, r.perdidas[:1000], r.n_incumplimientos[:1000], transcurrido_s=0.5)
    assert tuple(inst) == CLAVES
    json.dumps(inst, allow_nan=False)
    assert inst["progreso"] == 1000 / 3000 and inst["escenarios_por_s"] == 2000.0 and inst["eta_s"] == 1.0


def test_estructura_coincide_con_el_fixture_del_contrato():
    fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
    _, r, c = _ejecucion()
    for h in _pasos(3000, 500):
        inst = c.construir(h, r.perdidas[:h], r.n_incumplimientos[:h], transcurrido_s=1.0)
    assert _estructura(inst) == _estructura(fixture)


@pytest.mark.parametrize("alfa", [0.95, 0.99, 0.995])
def test_ultima_instantanea_coincide_exactamente_con_el_resultado_final(alfa):
    cartera, r, c = _ejecucion(alfa=alfa)
    for h in _pasos(3000, 700):
        inst = c.construir(h, r.perdidas[:h], r.n_incumplimientos[:h])
    final = _calcular_resultados(r, cartera, alfa)["indicadores"]
    est = metricas.estadisticas(r.perdidas, alfa)
    for k in est:
        assert inst["indicadores"][k] == final[k], k
    assert inst["indicadores"]["frecuencia_incumplimiento_media"] == final["frecuencia_incumplimiento_media"]
    assert inst["hechos"] == inst["total"] and inst["progreso"] == 1.0


def test_en_cada_instantanea_es_mayor_o_igual_que_var_y_el_ic_contiene_al_var():
    _, r, c = _ejecucion(n=50, N=5000, semilla=11)
    for h in _pasos(5000, 250):
        ind = c.construir(h, r.perdidas[:h], r.n_incumplimientos[:h])["indicadores"]
        assert ind["expected_shortfall"] >= ind["var"]
        assert ind["var_ic95"][0] <= ind["var"] <= ind["var_ic95"][1]


def test_indicadores_parciales_usan_la_misma_definicion_que_convergencia():
    _, r, c = _ejecucion()
    conv = metricas.convergencia(r.perdidas, 0.99)
    for i, h in enumerate(conv["escenarios"][:5]):
        ind = c.construir(h, r.perdidas[:h], r.n_incumplimientos[:h])["indicadores"]
        assert ind["var"] == conv["var"][i] and ind["expected_shortfall"] == conv["expected_shortfall"][i]


def test_histograma_estable_y_completo():
    _, r, c = _ejecucion()
    cotas = []
    for h in _pasos(3000, 300):
        inst = c.construir(h, r.perdidas[:h], r.n_incumplimientos[:h])
        hist = inst["histograma"]
        assert sum(hist["cuentas"]) == h and len(hist["aristas"]) == len(hist["cuentas"]) + 1
        assert hist["aristas"][0] == 0.0 and hist["aristas"][-1] >= float(r.perdidas[:h].max())
        cotas.append(hist["aristas"][-1])
    assert cotas == sorted(cotas)                       # la cota nunca disminuye
    assert len(set(cotas)) <= 3                         # y apenas cambia


def test_cola_e_incumplimientos():
    _, r, c = _ejecucion()
    inst = c.construir(3000, r.perdidas, r.n_incumplimientos)
    var = inst["indicadores"]["var"]
    assert inst["cola"]["umbral"] == var
    assert inst["cola"]["escenarios"] == int((r.perdidas > var).sum()) == sum(inst["cola"]["cuentas"])
    assert sum(inst["incumplimientos"]["escenarios"]) == 3000
    assert len(inst["incumplimientos"]["numero_incumplimientos"]) == int(r.n_incumplimientos.max()) + 1


def test_serie_diezmada_conserva_primero_y_ultimo():
    _, r, c = _ejecucion(N=3000)
    for h in range(10, 3001, 10):                       # 300 instantáneas
        inst = c.construir(h, r.perdidas[:h], r.n_incumplimientos[:h])
    serie = inst["serie"]
    assert len(serie["escenarios"]) <= PUNTOS_SERIE
    assert serie["escenarios"][0] == 10 and serie["escenarios"][-1] == 3000
    assert all(len(v) == len(serie["escenarios"]) for v in serie.values())


def test_sin_perdidas_no_hay_divisiones_por_cero():
    c = ConstructorInstantaneas("cero", 100, 0.99, 2, 1e-9)
    inst = c.construir(100, np.zeros(100), np.zeros(100, dtype=np.int64))
    json.dumps(inst, allow_nan=False)
    assert inst["indicadores"]["var"] == 0.0 and inst["serie"]["var_ic_rel"] == [None]
    assert inst["cola"]["escenarios"] == 0 and inst["cola"]["cuentas"] == []


def test_ic95_y_cota_redonda():
    x = np.arange(1, 10_001, dtype=float)
    bajo, alto = ic95_var(x, 0.99)
    k = 9900
    d = 1.959963984540054 * math.sqrt(10_000 * 0.99 * 0.01)
    assert bajo == math.floor(k - d) and alto == math.ceil(k + d)
    assert [cota_redonda(v) for v in (0, 0.7, 1.0, 1.3, 2.2, 3, 7, 12_345)] == [1.0, 1.0, 1.0, 2.0, 2.5, 5.0, 10.0, 20_000.0]


def test_prefijo_inconsistente_se_rechaza():
    c = ConstructorInstantaneas("x", 10, 0.99, 1, 0.1)
    with pytest.raises(ValueError):
        c.construir(5, np.zeros(4), np.zeros(5, dtype=np.int64))
