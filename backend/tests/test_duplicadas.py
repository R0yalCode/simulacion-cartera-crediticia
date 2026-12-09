"""Solicitudes duplicadas simultáneas (ronda 3, B3; corrige la carrera V7a de la auditoría)."""

import threading

from fastapi.testclient import TestClient

import app.services.casos_uso as cu
from app.main import crear_app


def test_cuatro_post_identicos_simultaneos_crean_una_sola_simulacion(tmp_path, monkeypatch):
    # Las simulaciones se quedan en cola (no se ejecutan): si la primera terminara antes de que llegue
    # la segunda, aceptar la segunda sería correcto, porque la regla solo impide duplicar ACTIVAS.
    monkeypatch.setattr(cu._EJECUTOR, "submit", lambda *a, **k: None)
    with TestClient(crear_app(tmp_path / "datos")) as cliente:
        cid = cliente.post("/api/v1/portfolios/sintetica", json={"numero_creditos": 50, "semilla": 1}).json()["id"]
        cuerpo = {"cartera_id": cid, "escenarios": 1000, "confianza": 0.99, "semilla": 5, "aceptar_advertencia_calidad": True}
        respuestas, barrera = [], threading.Barrier(4)

        def enviar():
            barrera.wait()
            respuestas.append(cliente.post("/api/v1/simulations", json=cuerpo))

        hilos = [threading.Thread(target=enviar) for _ in range(4)]
        for h in hilos: h.start()
        for h in hilos: h.join()
        codigos = sorted(r.status_code for r in respuestas)
        assert codigos == [202, 409, 409, 409], codigos
        creada = next(r.json()["id"] for r in respuestas if r.status_code == 202)
        for r in respuestas:
            if r.status_code == 409:
                assert r.json()["codigo"] == "simulacion_duplicada"
                assert r.json()["detalles"]["simulacion_id"] == creada
        assert len(cliente.get("/api/v1/simulations").json()) == 1
