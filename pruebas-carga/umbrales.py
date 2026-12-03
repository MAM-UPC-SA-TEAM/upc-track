"""Evalúa al terminar la corrida los objetivos (SLO) y define el código de salida.

Objetivos de la prueba de CARGA (guía de sustentación): p95 < 500 ms y error < 1 %.
La prueba de ESTRÉS no «aprueba» ni «reprueba»: solo informa; no cambia el código de salida.
"""
from locust import events

P95_MAX_MS = 500
ERROR_MAX = 0.01


def evaluar_slo(nombre):
    @events.quitting.add_listener
    def _(environment, **_kw):
        t = environment.stats.total
        if t.num_requests == 0:
            environment.process_exit_code = 2
            return
        p95 = t.get_response_time_percentile(0.95)
        err = t.num_failures / t.num_requests
        ok = p95 < P95_MAX_MS and err < ERROR_MAX
        print(f"\n[{nombre}] p95={p95:.0f} ms (objetivo < {P95_MAX_MS})  "
              f"error={err:.2%} (objetivo < {ERROR_MAX:.0%})  -> {'CUMPLE' if ok else 'NO CUMPLE'}")
        environment.process_exit_code = 0 if ok else 1
