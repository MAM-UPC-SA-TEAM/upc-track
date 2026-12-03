"""PRUEBA DE CARGA: concurrencia normal esperada.

Perfil: ramp-up gradual de 0 a UPC_VUS (20 por defecto) en 1 min, meseta de 3 min, bajada de 30 s.
Total ~4,5 min. Objetivo: p95 < 500 ms y error < 1 % (se evalúa al final; código de salida 1 si falla).

    locust -f pruebas-carga/carga.py --headless --host https://upc-track.onrender.com \
        --csv pruebas-carga/resultados/carga --html pruebas-carga/resultados/carga.html
"""
import os

from locust import LoadTestShape

from escenarios import Conductor, Estudiante  # noqa: F401  (Locust descubre las clases por import)
from umbrales import evaluar_slo

evaluar_slo("CARGA")

VUS = int(os.getenv("UPC_VUS", "20"))
RAMPA, MESETA, BAJADA = 60, 180, 30


class PerfilCarga(LoadTestShape):
    def tick(self):
        t = self.get_run_time()
        if t < RAMPA:
            return max(1, round(VUS * t / RAMPA)), 2
        if t < RAMPA + MESETA:
            return VUS, 2
        if t < RAMPA + MESETA + BAJADA:
            return max(1, round(VUS * (RAMPA + MESETA + BAJADA - t) / BAJADA)), 2
        return None
