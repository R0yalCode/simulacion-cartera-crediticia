import numpy as np
import pytest

from app.config import LCG_A, LCG_C, LCG_M, SEMILLA_DEFECTO
from app.generators.lcg import LCG, secuencia_referencia


def test_coincide_con_recurrencia_secuencial():
    ref = secuencia_referencia(SEMILLA_DEFECTO, 5000)
    assert LCG(SEMILLA_DEFECTO).enteros(5000).tolist() == ref


def test_formula_primer_valor():
    x1 = (LCG_A * SEMILLA_DEFECTO + LCG_C) % LCG_M
    assert int(LCG(SEMILLA_DEFECTO).enteros(1)[0]) == x1


def test_reproducible_con_la_misma_semilla():
    assert np.array_equal(LCG(42).uniformes(1000), LCG(42).uniformes(1000))


def test_semillas_distintas_producen_secuencias_distintas():
    assert not np.array_equal(LCG(1).uniformes(100), LCG(2).uniformes(100))


def test_uniformes_estrictamente_dentro_de_0_1():
    u = LCG(SEMILLA_DEFECTO).uniformes(200_000)
    assert u.min() > 0.0 and u.max() < 1.0


def test_tamano_de_bloque_no_altera_la_secuencia():
    a = LCG(7, tamano_bloque=3).enteros(1000)
    b = LCG(7, tamano_bloque=65_536).enteros(1000)
    assert np.array_equal(a, b)


def test_llamadas_fraccionadas_equivalen_a_una_sola():
    g1 = LCG(99)
    partes = np.concatenate([g1.enteros(10), g1.enteros(0), g1.enteros(990)])
    assert np.array_equal(partes, LCG(99).enteros(1000))


def test_parametros_invalidos_se_rechazan():
    with pytest.raises(ValueError):
        LCG(-1)
    with pytest.raises(ValueError):
        LCG(2**32)
    with pytest.raises(ValueError):
        LCG(1, m=2**33)
