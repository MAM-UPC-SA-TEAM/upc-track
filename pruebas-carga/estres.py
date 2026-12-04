"""PRUEBA DE ESTRÉS: escalar usuarios hasta encontrar degradación o punto de quiebre.

Escalones de +PASO VUs cada 60 s desde UPC_VUS_INICIO (10) hasta UPC_VUS_MAX (80 por defecto, ~8 min).
Se observa en qué escalón p95 se dispara, aparecen 429/500/502/503 o timeouts. No aprueba/reprueba: informa.
Ojo con la cuota del plan gratis (Render/Neon): usar un tope prudente y no repetir la corrida a menudo.

    locust -f pruebas-carga/estres.py --headless --host https://upc-track.onrender.com \
        --csv pruebas-carga/resultados/estres --html pruebas-carga/resultados/estres.html
"""
import os

from locust import LoadTestShape

from escenarios import Conductor, Estudiante  # noqa: F401

INICIO = int(os.getenv("UPC_VUS_INICIO", "10"))
MAXIMO = int(os.getenv("UPC_VUS_MAX", "80"))
PASO = int(os.getenv("UPC_VUS_PASO", "10"))
DURACION_ESCALON = int(os.getenv("UPC_ESCALON_S", "60"))


ABORTAR_ERROR = float(os.getenv("UPC_ABORTAR_ERROR", "0"))  # 0 = nunca abortar (ej. 0.05 = 5 %)


class PerfilEstres(LoadTestShape):
    def tick(self):
        if ABORTAR_ERROR:
            total = self.runner.environment.stats.total
            if total.num_requests >= 200 and total.fail_ratio > ABORTAR_ERROR:
                return None  # punto de quiebre alcanzado: se corta para no seguir castigando el servicio
        escalon = int(self.get_run_time() // DURACION_ESCALON)
        vus = INICIO + escalon * PASO
        if vus > MAXIMO:
            return None
        return vus, PASO  # spawn_rate = PASO: el escalón se alcanza casi de inmediato
