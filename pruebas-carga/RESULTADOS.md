# Resultados de las pruebas de carga y estrés (producción)

Objetivo: `https://upc-track.onrender.com` (Render free + Neon), 2 de diciembre de 2026, desde un equipo en Aguachica.
Los HTML/CSV completos quedan en `pruebas-carga/resultados/` (no versionados).

| | Carga | Estrés |
|---|---|---|
| Perfil | 20 VUs, rampa 1 min, meseta 3 min | +10 VUs cada 60 s, de 10 a 80 |
| VUs alcanzados | 20 | 80 |
| Peticiones totales | 1 207 | 5 777 |
| RPS medio / pico | 4,5 / 6,0 | 12,0 / 23,1 |
| p50 | 210 ms | 210 ms |
| p95 | 320 ms | 330 ms |
| p99 | 530 ms | 540 ms |
| Máximo | 783 ms | 1 014 ms |
| Errores | 0 % | 0 % |
| Objetivo (p95 < 500 ms, error < 1 %) | **Cumple** | n/a |

Por endpoint (estrés): lecturas del estudiante p50 210 ms y p95 ≈ 250 ms; `POST /api/ubicacion` p50 310 ms,
p95 360 ms; `POST /api/auth/login` ≈ 0,8–1 s (una sola vez por rol en la corrida).

## Hallazgos

- **No se alcanzó el punto de quiebre** con 80 VUs: sin errores y con latencia plana. El tope de la corrida fue
  deliberadamente prudente por la cuota del plan gratis. Para hallar el límite real habría que subir `UPC_VUS_MAX`.
- **El piso de ~210 ms es la latencia de red** hasta Render, no cómputo del servidor.
- **Cuello de botella detectado: el login.** Una primera corrida de estrés con un login por VU (10 nuevos/s)
  dio p95 ≈ 4,3 s en `POST /api/auth/login` y 3 errores 500: `bcrypt` es CPU-bound y Render free tiene
  poca CPU. Esos fallos, sumados a otros previos, activaron el rate limit de login (RNF11) y devolvieron 429.
  El rate limit funcionó como se diseñó. Esa corrida (`corrida1-estres-invalida`) se descartó y la suite se
  corrigió para iniciar sesión una vez por rol.
- **Mejoras propuestas:** token de sesión de larga duración o renovación para evitar logins en ráfaga; bajar el
  coste de `bcrypt` solo si la política de seguridad lo permite; caché de corta vida de `GET /api/buses/activos`
  (el endpoint más consultado); subir a un plan con CPU dedicada y mantener el servicio despierto.
