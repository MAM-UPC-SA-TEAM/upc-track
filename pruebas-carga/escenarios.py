"""Escenarios compartidos de las pruebas de carga y estrés de UpcTrack.

Dos perfiles de usuario virtual, calcados del uso real (ver PRODUCT.md):
  - Estudiante (lectura, 80 %): consulta el mapa y la información de la ruta. GET.
  - Conductor  (escritura, 20 %): transmite su GPS cada ~4 s. POST.

El login se hace UNA vez por rol y los VUs reutilizan el token (el login es raro y caro: bcrypt).

Variables de entorno:
  UPC_USUARIO_ESTUDIANTE / UPC_CLAVE_ESTUDIANTE   (por defecto: estudiante / Admin123*)
  UPC_USUARIO_CONDUCTOR  / UPC_CLAVE_CONDUCTOR    (por defecto: conductor  / Admin123*)
  UPC_THINK_MIN / UPC_THINK_MAX                   (pausa del estudiante, segundos; 2 / 5)
"""
import os
import random
from threading import Lock

from locust import HttpUser, between, constant_pacing, task

USUARIO_EST = os.getenv("UPC_USUARIO_ESTUDIANTE", "estudiante")
CLAVE_EST = os.getenv("UPC_CLAVE_ESTUDIANTE", "Admin123*")
USUARIO_COND = os.getenv("UPC_USUARIO_CONDUCTOR", "conductor")
CLAVE_COND = os.getenv("UPC_CLAVE_CONDUCTOR", "Admin123*")
THINK_MIN = float(os.getenv("UPC_THINK_MIN", "2"))
THINK_MAX = float(os.getenv("UPC_THINK_MAX", "5"))

# Centro aproximado de la UPC Seccional Aguachica; el bus «se mueve» alrededor.
LAT0, LNG0 = 8.3085, -73.6165


_TOKENS = {}
_LOCK = Lock()


class _Sesion(HttpUser):
    abstract = True
    usuario = ""
    clave = ""

    def on_start(self):
        # Una sola sesión por rol: el primer VU inicia sesión y los demás reutilizan el token.
        # Así el estrés mide el core (mapa y GPS) y no el login, que es raro en el uso real
        # y caro (bcrypt); además evita activar el rate limit de login por fallos en ráfaga.
        token = _TOKENS.get(self.usuario)
        if token is None:
            with _LOCK:
                token = _TOKENS.get(self.usuario) or self._login()
        if token is None:
            self.stop()
            return
        self.client.headers["Authorization"] = f"Bearer {token}"

    def _login(self):
        # Primera petición de la corrida: en Render free puede tardar ~1 min (arranque en frío).
        with self.client.post(
            "/api/auth/login",
            json={"nombre_usuario": self.usuario, "password": self.clave},
            name="POST /api/auth/login",
            timeout=90,
            catch_response=True,
        ) as r:
            if r.status_code != 200 or "token" not in r.text:
                r.failure(f"login {r.status_code}: {r.text[:120]}")
                return None
            r.success()
            _TOKENS[self.usuario] = r.json()["token"]
            return _TOKENS[self.usuario]

    def _get(self, ruta, nombre=None):
        """GET que valida estado 200 y cuerpo JSON (evita falsos positivos)."""
        with self.client.get(ruta, name=nombre or f"GET {ruta}", catch_response=True) as r:
            if r.status_code != 200:
                r.failure(f"{r.status_code}")
                return None
            try:
                datos = r.json()
            except ValueError:
                r.failure("respuesta no es JSON")
                return None
            r.success()
            return datos


class Estudiante(_Sesion):
    """Lectura. Abre el mapa (lo más frecuente) y de vez en cuando mira rutas/horarios."""
    weight = 4
    usuario, clave = USUARIO_EST, CLAVE_EST
    wait_time = between(THINK_MIN, THINK_MAX)  # think time realista

    @task(10)
    def ver_mapa(self):
        self._get("/api/buses/activos")

    @task(3)
    def ver_rutas(self):
        self._get("/api/rutas")

    @task(3)
    def ver_paradas(self):
        self._get("/api/paradas")

    @task(2)
    def ver_horarios(self):
        self._get("/api/horarios")

    @task(1)
    def ver_avisos(self):
        self._get("/api/notificaciones")


class Conductor(_Sesion):
    """Escritura. Reporta GPS cada ~4 s, como la app del conductor."""
    weight = 1
    usuario, clave = USUARIO_COND, CLAVE_COND
    wait_time = constant_pacing(4)

    def on_start(self):
        super().on_start()
        if "Authorization" not in self.client.headers:
            return
        self.id_bus = None
        datos = self._get("/api/buses/mi-bus")
        if isinstance(datos, dict):
            self.id_bus = datos.get("id_bus") or (datos.get("bus") or {}).get("id_bus")
        if self.id_bus is None:
            self.id_bus = int(os.getenv("UPC_ID_BUS", "1"))
        self.lat, self.lng = LAT0, LNG0

    @task
    def reportar_gps(self):
        self.lat += random.uniform(-0.0003, 0.0003)
        self.lng += random.uniform(-0.0003, 0.0003)
        with self.client.post(
            "/api/ubicacion",
            json={"id_bus": self.id_bus, "lat": round(self.lat, 6), "lng": round(self.lng, 6)},
            name="POST /api/ubicacion",
            catch_response=True,
        ) as r:
            if r.status_code == 200 and r.json().get("ok") is True:
                r.success()
            else:
                r.failure(f"{r.status_code}: {r.text[:100]}")
