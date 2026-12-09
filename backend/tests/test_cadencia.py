"""Limitador de cadencia de las instantáneas (ronda 3, B5)."""

import pytest

from app.simulation.cadencia import FACTOR_COSTE, INTERVALO_MINIMO_S, LimitadorCadencia


class Reloj:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def publicar(lim, reloj, coste):
    inicio = reloj.t
    reloj.t += coste
    lim.registrar_publicacion(inicio, reloj.t)


def test_valores_por_defecto_del_plan():
    assert INTERVALO_MINIMO_S == 0.1 and FACTOR_COSTE == 10.0


def test_la_primera_siempre_se_publica():
    assert LimitadorCadencia(reloj=Reloj()).debe_publicar(1, 100)


def test_respeta_el_intervalo_minimo():
    r = Reloj(); lim = LimitadorCadencia(reloj=r)
    publicar(lim, r, 0.001)
    r.t += 0.05
    assert not lim.debe_publicar(10, 100)
    r.t += 0.05
    assert lim.debe_publicar(20, 100)


def test_intervalo_proporcional_al_coste():
    r = Reloj(); lim = LimitadorCadencia(reloj=r)
    publicar(lim, r, 0.05)                      # coste 50 ms → intervalo 0,5 s
    assert lim.intervalo_actual == pytest.approx(0.5)
    r.t += 0.49
    assert not lim.debe_publicar(10, 100)
    r.t += 0.02
    assert lim.debe_publicar(20, 100)


def test_la_final_nunca_se_descarta():
    r = Reloj(); lim = LimitadorCadencia(reloj=r)
    publicar(lim, r, 1.0)                        # intervalo de 10 s
    assert not lim.debe_publicar(99, 100)
    assert lim.debe_publicar(100, 100)           # inmediatamente después: la final se publica igual
    assert lim.debe_publicar(100, 100)


def test_sobrecoste_acotado_al_10_por_ciento():
    # Simulación de una ejecución: bloques de 20 ms de cálculo y publicaciones de 30 ms.
    r = Reloj(); lim = LimitadorCadencia(reloj=r)
    tiempo_publicando, total = 0.0, 5000
    for hechos in range(1, total + 1):
        r.t += 0.02
        if lim.debe_publicar(hechos, total):
            publicar(lim, r, 0.03); tiempo_publicando += 0.03
    assert tiempo_publicando / r.t <= 0.10
    assert lim.publicaciones >= 2 and lim.descartadas > 0


def test_contadores_y_validaciones():
    r = Reloj(); lim = LimitadorCadencia(reloj=r)
    assert lim.debe_publicar(1, 10); publicar(lim, r, 0.0)
    assert not lim.debe_publicar(2, 10)
    assert (lim.publicaciones, lim.descartadas) == (1, 1)
    with pytest.raises(ValueError):
        lim.registrar_publicacion(2.0, 1.0)
    with pytest.raises(ValueError):
        LimitadorCadencia(intervalo_minimo_s=-1)
    assert LimitadorCadencia(reloj=r).ahora() == r.t
