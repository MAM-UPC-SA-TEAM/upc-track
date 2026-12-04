"""DEMO EN VIVO (sustentación): prueba de carga corta, ~2,5 min, para lanzarla al empezar el bloque y
volver al final con el reporte listo.

Perfil: rampa de 20 s hasta UPC_VUS (15 por defecto), meseta de 2 min, bajada de 10 s. Total 150 s.
Mismo escenario y mismos objetivos (p95 < 500 ms, error < 1 %) que la prueba de carga completa.

Se lanza con `demo.ps1` (despierta el backend, corre y abre el reporte al terminar).
"""
import os

from locust import LoadTestShape

from escenarios import Conductor, Estudiante  # noqa: F401
from umbrales import evaluar_slo

evaluar_slo("DEMO")

VUS = int(os.getenv("UPC_VUS", "15"))
RAMPA, MESETA, BAJADA = 20, 120, 10


class PerfilDemo(LoadTestShape):
    def tick(self):
        t = self.get_run_time()
        if t < RAMPA:
            return max(1, round(VUS * t / RAMPA)), 2
        if t < RAMPA + MESETA:
            return VUS, 2
        if t < RAMPA + MESETA + BAJADA:
            return max(1, round(VUS * (RAMPA + MESETA + BAJADA - t) / BAJADA)), 2
        return None
