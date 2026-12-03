# Pruebas de carga y estrés (Locust)

Suite pedida por la guía de sustentación final (ISW II): escenario realista, dos corridas (carga y estrés),
think time, rampa gradual, validación de respuestas y reporte de VUs, RPS, p50/p95/p99 y % de error.

## Escenario

| Perfil | Peso | Qué hace | Tipo |
|---|---|---|---|
| Estudiante | 4 | `GET /api/buses/activos` (mapa, el más frecuente), `/api/rutas`, `/api/paradas`, `/api/horarios`, `/api/notificaciones`; pausa 2–5 s | lectura |
| Conductor | 1 | `GET /api/buses/mi-bus` y luego `POST /api/ubicacion` cada 4 s (GPS) | escritura |

Cada VU inicia sesión una vez. Se valida el código `200` y el cuerpo (`JSON` / `{ ok: true }`); cualquier otra
respuesta cuenta como fallo.

## Preparación

```powershell
python -m venv pruebas-carga/.venv
pruebas-carga/.venv/Scripts/pip install -r pruebas-carga/requirements.txt
```

**Antes de correr:**

1. Despertar el backend de Render (`https://upc-track.onrender.com/api/health`) 5 min antes.
2. Tener usuarios válidos en producción (el `seed.sql` público no se aplica allí). Definirlos con
   `UPC_USUARIO_ESTUDIANTE`, `UPC_CLAVE_ESTUDIANTE`, `UPC_USUARIO_CONDUCTOR`, `UPC_CLAVE_CONDUCTOR`
   (y `UPC_ID_BUS` si `mi-bus` no devuelve el id). **Con credenciales erróneas el login falla y el rate limit
   (5 fallos / 15 min por IP) te bloquea**: probar un login a mano primero.
3. Ejecutar solo contra tu propia URL y con los topes de abajo, para no agotar Render/Neon antes de exponer.

## Corridas

Desde la raíz del repo, con el venv activo (o llamando a `pruebas-carga/.venv/Scripts/locust.exe`):

```powershell
# Carga: 20 VUs, rampa 1 min + meseta 3 min + bajada 30 s (~4,5 min). Objetivo p95 < 500 ms y error < 1 %
$env:UPC_USUARIO_ESTUDIANTE="..."; $env:UPC_CLAVE_ESTUDIANTE="..."; $env:UPC_USUARIO_CONDUCTOR="..."; $env:UPC_CLAVE_CONDUCTOR="..."
cd pruebas-carga
locust -f carga.py --headless --host https://upc-track.onrender.com --csv resultados/carga --html resultados/carga.html

# Estrés: escalones de +10 VUs cada 60 s, de 10 a 80 (~8 min)
locust -f estres.py --headless --host https://upc-track.onrender.com --csv resultados/estres --html resultados/estres.html
```

Sin `--headless` se abre la interfaz web en <http://localhost:8089> (gráficas en vivo, útil para proyectar).
La duración la fija la forma de la carga (`LoadTestShape`); `--run-time` no aplica.

Variables de ajuste: `UPC_VUS` (carga), `UPC_VUS_INICIO`, `UPC_VUS_MAX`, `UPC_VUS_PASO`, `UPC_ESCALON_S` (estrés),
`UPC_THINK_MIN`/`UPC_THINK_MAX`.

La corrida de carga termina con código de salida `0` si cumple los objetivos y `1` si no (`umbrales.py`).

## Cómo leer el reporte

- `resultados/*.html`: gráficas de VUs, RPS, tiempos de respuesta (p50/p95) y fallos en el tiempo; pestaña
  *Statistics* con p50/p95/p99 por endpoint y *Failures* con el tipo de error (500, 502, 503, 429, timeouts).
- `resultados/*_stats.csv`: tabla para el folleto (columnas `50%`, `95%`, `99%`, `Requests/s`, `Failure Count`).
- En el estrés, buscar el escalón en que p95 se dispara o aparecen errores: ese es el punto de degradación.
  Candidatos a cuello de botella en este despliegue: arranque en frío de Render, 1 CPU compartida, el pool de
  conexiones a Neon, `bcrypt` en el login y el `INSERT` de cada `POST /api/ubicacion`.

`resultados/` no se versiona (solo `.gitkeep`): guardar las corridas buenas como respaldo para proyectar.
