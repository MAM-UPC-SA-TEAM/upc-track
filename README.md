# Monitoreo de Buses UPC Aguachica

[![CI](https://github.com/MAM-UPC-SA-TEAM/upc-track/actions/workflows/ci.yml/badge.svg)](https://github.com/MAM-UPC-SA-TEAM/upc-track/actions/workflows/ci.yml)

Aplicacion para monitoreo de buses en tiempo real (web/PWA y app Android) con:
- Backend Node.js + Express + Socket.IO
- Frontend React + Vite + Leaflet (empaquetado con Capacitor para Android)
- Base de datos PostgreSQL (Neon en producción)

Tres roles: `estudiante` (ve buses, rutas y tiempos de llegada), `conductor` (transmite su posicion) y `admin` (gestiona usuarios, buses y rutas). El registro publico solo acepta correos `@unicesar.edu.co` y la cuenta queda pendiente hasta que un administrador la apruebe.

## Documentacion

- Entrega academica: [`docs/00_indice_entrega.md`](docs/00_indice_entrega.md) (manual tecnico, manual de usuario, BD, pruebas).
- Arquitectura y decisiones: [`docs/05_manual_tecnico.md`](docs/05_manual_tecnico.md) y [`docs/12_ruta_trabajo_semestre.md`](docs/12_ruta_trabajo_semestre.md).
- Pruebas y cobertura: [`docs/testing.md`](docs/testing.md). Flujo de trabajo: [`CONTRIBUTING.md`](CONTRIBUTING.md).
- Diseno: [`PRODUCT.md`](PRODUCT.md) y [`DESIGN.md`](DESIGN.md).

## Arquitectura de despliegue (nube gratuita)

| Capa | Servicio | URL |
|---|---|---|
| Frontend (SPA/PWA) | Cloudflare (Workers, assets estaticos) | https://upc-track.manuel0726tocora.workers.dev |
| Backend (API + Socket.IO) | Render, Web Service plan free | https://upc-track.onrender.com |
| Base de datos | Neon (PostgreSQL, plan free) | Cadena `DATABASE_URL` solo en variables de Render |

Limitaciones del plan gratuito que conviene conocer:

- **Render suspende el servicio tras 15 min sin trafico entrante** y tarda ~1 min en despertar (se midieron ~20 s). Los mensajes WebSocket entrantes cuentan como actividad. Mitigacion: issue D06 (estado «servidor despertando»).
- **Render free tiene sistema de archivos efimero** y puede reiniciarse en cualquier momento: el backend no guarda estado en disco y el socket debe reconectar solo.
- **Neon suspende el computo tras 5 min sin conexiones** y despierta en pocos segundos; la primera consulta tras la suspension es mas lenta.
- Render free ofrece 750 h/mes por workspace: no crear otro servicio free en el mismo workspace.

## Arranque local

1. Base de datos (PostgreSQL 16 en el puerto 5433, con esquema y datos demo de `database/`):
   ```
   docker compose up -d
   ```
   Sin el plugin compose: `docker run -d --name monitoreo-buses-pg -e POSTGRES_PASSWORD=<DB_PASSWORD> -e POSTGRES_DB=bd_monitoreo_buses -p 5433:5432 -v monitoreo_pg_data:/var/lib/postgresql/data -v $PWD/database/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql:ro -v $PWD/database/seed.sql:/docker-entrypoint-initdb.d/02-seed.sql:ro postgres:16-alpine`
   (`DB_PASSWORD` debe coincidir con `backend/.env`; por defecto `postgres`. El esquema y los datos solo se cargan la primera vez: para rehacerlos hay que borrar el volumen.)
2. `cp backend/.env.example backend/.env` y ajustar `DB_PORT=5433`, `DB_USER=postgres`, `DB_NAME=bd_monitoreo_buses`.
3. `npm run install:all` (instala la raiz, `backend/` y `frontend/`).
4. `npm run dev` (backend en :3000, frontend en :5173).

Pruebas y calidad (desde la raiz): `npm run lint`, `npm test` (backend con `node:test` y frontend con Vitest) y `npm run build`. Las pruebas de extremo a extremo (Playwright) usan su propia base desechable: la primera vez `npx playwright install chromium`, y luego `npm run e2e:db:up && npm run e2e`. Detalle en `docs/testing.md`. El CI (`.github/workflows/ci.yml`) corre lint, cobertura, build y e2e en cada PR.

Usuarios demo (clave `Admin123*`): `admin`, `conductor`, `estudiante`.

## Variables de entorno

### Backend (`backend/.env.example`)

- `PORT`
- Base de datos, una de dos formas: `DATABASE_URL` (Neon, con `sslmode=require`) **o** `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` (local). `DB_SSL=true` fuerza TLS.
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `CLIENT_URL` (uno o varios dominios separados por coma)

Si falta una variable requerida el backend termina al arrancar (`config/env.js`).

Ejemplo de `CLIENT_URL`:

`https://upc-track.manuel0726tocora.workers.dev`

### Frontend (`frontend/.env.example`)

- `VITE_API_URL` (URL publica del backend)

Ejemplo:

`VITE_API_URL=https://upc-track.onrender.com`

## Despliegue

Orden: base de datos, backend, frontend y usuarios.

### Base de datos en Neon

1. Crear un proyecto en Neon y copiar la cadena de conexion (*Connect > Connection string*, con `sslmode=require`). Es un secreto: no va en el repositorio.
2. Cargar el esquema y los datos iniciales (sin usuarios) desde `backend/`, con esa cadena en `DATABASE_URL`:

```bash
cd backend
DATABASE_URL='postgresql://...?sslmode=require' npm run db:migrate -- --seed seed.prod.sql
```

Para `db:usuario` (mas abajo) la cadena tambien debe estar en `DATABASE_URL` (en el entorno o en `backend/.env`).

### Backend en Render (Web Service)

Configurado manualmente como Web Service (no como Blueprint):

- Root Directory: `backend`
- Build command: `npm ci`
- Start command: `npm start`
- Health check path: `/api/health`
- Variables de entorno: `DATABASE_URL` (Neon, con `sslmode=require`), `JWT_SECRET` (valor propio, distinto al de desarrollo), `JWT_EXPIRES_IN`, `CLIENT_URL` (dominio del frontend en Cloudflare).

Los origenes de la app nativa (`https://localhost`, `capacitor://localhost`) ya estan permitidos en `backend/src/utils/cors.js`; no hace falta ponerlos en `CLIENT_URL`.

### Frontend en Cloudflare

- Root Directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Variable de build: `VITE_API_URL=https://upc-track.onrender.com` (se incrusta al compilar: si cambia, hay que volver a desplegar).
- Las rutas de React Router deben caer en `index.html` (fallback de SPA).

### Usuarios en produccion

`seed.prod.sql` no crea usuarios con clave publica. Para crear o restablecer uno:

```bash
cd backend
USUARIO_CLAVE='clave-de-12-o-mas-caracteres' npm run db:usuario -- --nombre "Administrador" --usuario admin --correo admin@unicesar.edu.co --tipo admin
```

## Checklist de sustentacion

Guion cronometrado, lista previa completa, plan de contingencia por escenario y ensayo general: [`docs/16_sustentacion_contingencia.md`](docs/16_sustentacion_contingencia.md). Resumen:

1. `https://upc-track.onrender.com/api/health` responde `200` (la primera vez puede tardar ~1 min por el arranque en frio: abrirlo antes de empezar).
2. El frontend carga y permite login con los tres roles.
3. `CLIENT_URL` de Render contiene el dominio de Cloudflare.
4. CORS y Socket.IO aceptan el origen del frontend.
5. Flujo conductor -> GPS -> mapa estudiante validado en el dominio publico.

## App Android (Capacitor)

El frontend se empaqueta como app Android con Capacitor 7 (`frontend/android/`).

Requisitos del entorno:

- Node >= 20
- JDK 21 exacto (p. ej. Temurin 21: `winget install EclipseAdoptium.Temurin.21.JDK`). El «jbr» de Android Studio reciente es JDK 25 y Gradle 8.11 no lo soporta; Capacitor 7 no compila con JDK 22+. Para compilar por terminal: `JAVA_HOME` = el JDK 21
- Android Studio Ladybug 2024.2.1 o superior, con Android SDK Platform 35 y un emulador (AVD) o un telefono con depuracion USB
- Variable `ANDROID_HOME` apuntando al SDK (en Windows: `%LOCALAPPDATA%\Android\Sdk`)

Pasos:

1. `cd frontend && npm ci`
2. Crear `frontend/.env.native` (no se versiona) con `VITE_API_URL=https://upc-track.onrender.com`
3. `npm run cap:sync` (compila en modo nativo y copia a `android/`)
4. `npm run cap:open` (abre Android Studio, en Settings > Build Tools > Gradle poner el JDK 21) y ejecutar en el emulador con el boton Run. Por terminal: `cd android && .\gradlew.bat assembleDebug` y `adb install -r app/build/outputs/apk/debug/app-debug.apk`

`appId`: `co.edu.unicesar.upctrack` · `minSdk` 23 · `targetSdk` 35. El backend ya acepta los origenes `https://localhost` y `capacitor://localhost` (ver `backend/src/utils/cors.js`). Tras cambiar el frontend hay que volver a ejecutar `npm run cap:sync`.

### APK firmado (release)

La keystore del equipo **no está en el repositorio** (`*.jks`, `*.keystore` y `keystore.properties` están ignorados). Se guarda fuera del repo, con copia de respaldo: si se pierde, ningún APK nuevo podrá instalarse como actualización del anterior.

- **En CI** (`.github/workflows/android.yml`): *Actions > Android APK > Run workflow* deja el APK como artefacto; un tag `vX.Y.Z` además lo adjunta a la Release de GitHub. Usa los secretos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`. `versionCode` es el número de corrida y `versionName` el tag sin la «v».
- **En local**: crear `frontend/android/keystore.properties` (o exportar las variables `UPCTRACK_KEYSTORE_FILE`, `UPCTRACK_KEYSTORE_PASSWORD`, `UPCTRACK_KEY_ALIAS`, `UPCTRACK_KEY_PASSWORD`):

  ```properties
  storeFile=C:/ruta/fuera/del/repo/upctrack-release.jks
  storePassword=...
  keyAlias=upctrack
  keyPassword=...
  ```

  y ejecutar `npm run cap:sync && cd android && .\gradlew.bat assembleRelease`. El APK queda en `app/build/outputs/apk/release/app-release.apk`. Sin keystore, Gradle genera `app-release-unsigned.apk`, que Android no instala.

## Contingencia

Si Render o Neon fallaran durante una demostracion: backend local con `npm run dev` y el PostgreSQL de `docker-compose.yml` (`docker compose up -d`), y un tunel (ngrok) solo si hace falta que otros dispositivos lo alcancen. La base de produccion se recrea con `database/schema.sql` + `database/seed.prod.sql` (`npm run db:migrate` en `backend/`). Mas en `docs/05_manual_tecnico.md`, seccion 9.
