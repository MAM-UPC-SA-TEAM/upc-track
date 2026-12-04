# Resultados de las pruebas de carga y estrés (producción)

Objetivo: `https://upc-track.onrender.com` (Render free + Neon), 4 de diciembre de 2026, desde un equipo en Aguachica
con buena conexión. Los HTML/CSV completos quedan en `pruebas-carga/resultados/` (no versionados).

| | Carga | Estrés fuerte |
|---|---|---|
| Perfil | 20 VUs, rampa 1 min, meseta 3 min | +25 VUs cada 60 s, de 25 a 250 |
| Duración | 4,5 min | 10 min |
| VUs alcanzados | 20 | 250 |
| Peticiones totales | 1 202 | 21 955 |
| RPS medio / pico | 4,5 / 5,9 | 36,6 / 70,0 |
| p50 | 210 ms | 210 ms |
| p95 | 330 ms | 420 ms |
| p99 | 540 ms | 650 ms |
| Máximo | 6 182 ms (primera petición, arranque en frío) | 1 058 ms |
| Errores | 0 % | 0 % |
| Objetivo (p95 < 500 ms, error < 1 %) | **Cumple** | n/a |

Por endpoint (estrés): lecturas del estudiante p50 210 ms y p95 ≈ 290–310 ms; `GET /api/buses/mi-bus` p95 ≈ 1 s
(50 peticiones); `POST /api/ubicacion` p50 340 ms y p95 630 ms; `POST /api/auth/login` ≈ 0,8 s (una vez por rol).

## Hallazgos

- **No se alcanzó el punto de quiebre** con 250 VUs ni 70 RPS: 0 errores. El tope fue deliberadamente prudente por la
  cuota del plan gratis. El umbral de aborto (5 % de error) nunca se activó.
- **Primera señal de degradación:** el p95 pasa de ~330 ms con pocos usuarios a una banda de 300–500 ms con picos
  puntuales de hasta ~700 ms en los escalones altos; el p50 sigue plano en 210 ms. La cola (p95/p99) es lo primero
  que se resiente, no la mediana.
- **El escritor es el endpoint más lento bajo carga:** `POST /api/ubicacion` (p95 630 ms) escribe en Neon en cada
  llamada; las lecturas se mantienen por debajo de 310 ms.
- **El piso de ~210 ms es la latencia de red** hasta Render, no cómputo del servidor.
- **Cuello de botella detectado: el login.** Una primera corrida de estrés (2 de diciembre) con un login por VU
  (10 nuevos/s) dio p95 ≈ 4,3 s en `POST /api/auth/login` y 3 errores 500: `bcrypt` es CPU-bound y Render free tiene poca
  CPU. Esos fallos, sumados a otros previos, activaron el rate limit de login (RNF11) y devolvieron 429; el rate
  limit funcionó como se diseñó. Esa corrida se descartó y la suite inicia sesión una vez por rol.
- **Mejoras propuestas:** token de sesión de larga duración o renovación para evitar logins en ráfaga; caché de corta
  vida de `GET /api/buses/activos` (el más consultado); agrupar o espaciar las escrituras de GPS; plan con CPU
  dedicada y servicio siempre despierto. Bajar el coste de `bcrypt` solo si la política de seguridad lo permite.

## Corridas anteriores

`resultados/corrida-2-dic-80vus/`: carga (20 VUs, p95 320 ms) y estrés hasta 80 VUs (p95 330 ms), ambos con 0 % de
error. `resultados/corrida1-estres-invalida/`: estrés descartado por el login en ráfaga descrito arriba.
