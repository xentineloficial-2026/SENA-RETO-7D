# RETO D · Sistema de Consolidación e Informes Trimestrales de Bienestar al Aprendiz

[![CI](https://github.com/xentineloficial-2026/SENA-RETO-7D/actions/workflows/ci.yml/badge.svg)](https://github.com/xentineloficial-2026/SENA-RETO-7D/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%C2%B7%20RLS%20%C2%B7%20Realtime-3ECF8E?logo=supabase&logoColor=white)
![Playwright](https://img.shields.io/badge/E2E-Playwright-2EAD33?logo=playwright&logoColor=white)

> **Versión publicada:** https://bienestar-aprendiz-gn6a.onrender.com · usuarios de prueba en la
> [sección 2](#2-roles-y-credenciales-de-prueba) · API en `/docs`. Guía de arquitectura, metodología y tecnologías:
> [`docs/GUIA.md`](docs/GUIA.md).

**Bienestar al Aprendiz · SENA · Grupo 7.** Aplicación web para que el equipo de Bienestar registre sus
actividades y la población impactada, y para que coordinación y directivos sigan los indicadores trimestrales
**en tiempo real**, sin consolidar hojas de cálculo a mano.

- **Acceso por rol.** Inicio de sesión con Supabase Auth y tres roles: profesional, coordinador y directivo.
  La autorización se aplica en tres capas: interfaz, API y Row Level Security.
- **Cifras únicas.** Dashboard, indicadores e informe salen del mismo motor de consolidación. Lo que se ve en
  pantalla coincide con el PDF y el Excel exportados.
- **En vivo.** Cuando un profesional registra una actividad, los KPIs, gráficos, ranking y listados de los
  demás usuarios se actualizan solos (Supabase Realtime).
- **Verificable.** 113 pruebas de API, 57 de interfaz, 14 de extremo a extremo en navegador real, pruebas
  de RLS por rol e integración continua en cada cambio.

| Historia | Módulo | Rol | Dónde |
|---|---|---|---|
| HU-01 Registrar actividad | Actividades → *Registrar actividad* | profesional, coordinador | `features/actividades` · `POST /api/actividades` |
| HU-02 Registrar población impactada | Formulario de actividad (sección 2) o botón *Cobertura* | profesional, coordinador | `PUT /api/actividades/{id}/coberturas` |
| HU-03 Generar informe trimestral | Informes trimestrales + exportar PDF / Excel | coordinador, directivo | `GET /api/informes/trimestral` · `features/informes` |
| HU-04 Consultar indicadores | Indicadores por trimestre, dimensión y coordinación | coordinador, directivo | `GET /api/estadisticas` · `features/indicadores` |
| HU-05 Visualizar dashboard | Dashboard: gráficos, ranking y filtros dinámicos | coordinador, directivo | `GET /api/estadisticas` · `features/dashboard` |

| Inicio de sesión | Dashboard (coordinador) |
|---|---|
| ![Login con acceso rápido por rol](docs/capturas/login.png) | ![Dashboard](docs/capturas/dashboard.png) |

---

## Contenido

1. [Arquitectura](#1-arquitectura)
2. [Roles y credenciales de prueba](#2-roles-y-credenciales-de-prueba)
3. [Estructura del repositorio](#3-estructura-del-repositorio)
4. [Instalación y ejecución local](#4-instalación-y-ejecución-local)
5. [Despliegue en Render (versión publicada)](#5-despliegue-en-render-versión-publicada)
6. [Supabase (organización Apex): configuración y despliegue](#6-supabase-organización-apex-configuración-y-despliegue)
7. [Pruebas](#7-pruebas)
8. [Integración continua](#8-integración-continua)
9. [Modelo de datos](#9-modelo-de-datos)
10. [Reglas de negocio](#10-reglas-de-negocio)
11. [API](#11-api)
12. [Datos semilla y ejemplos de salida](#12-datos-semilla-y-ejemplos-de-salida)
13. [Metodología SDD con Kiro y especificaciones](#13-metodología-sdd-con-kiro-y-especificaciones)

---

## 1. Arquitectura

```mermaid
flowchart LR
    subgraph NAV["Navegador · React 19 + TypeScript + Vite"]
        LOGIN["LoginPage<br/>acceso rápido por rol"]
        UA["useAuth<br/>sesión, rol y permisos"]
        TQ["TanStack Query<br/>caché de consultas"]
        UQM["useQuarterlyMetrics<br/>KPIs, ranking y cumplimiento"]
        URA["useRealtimeActivities<br/>invalida lo que cambió"]
    end

    subgraph APEX["Supabase · organización Apex"]
        AUTH["Supabase Auth<br/>JWT · rol en app_metadata"]
        PG[("Postgres<br/>RLS por rol<br/>sql/001 a 003")]
        RT["Supabase Realtime<br/>publicación supabase_realtime"]
    end

    subgraph API["API FastAPI"]
        SEG["auth.py · requiere(permiso)<br/>rol leído de profiles"]
        CONS["consolidacion.py<br/>motor único de cálculo"]
    end

    LOGIN --> UA
    UA -- "signInWithPassword" --> AUTH
    AUTH -- "access token" --> UA
    TQ -- "/api/* con Bearer JWT" --> SEG
    SEG -- "verifica firma (JWKS)" --> AUTH
    SEG --> CONS
    CONS -- "SQLAlchemy" --> PG
    PG -- "WAL" --> RT
    RT -- "postgres_changes por WebSocket, filtrado por RLS" --> URA
    URA -- "invalidateQueries" --> TQ
    TQ --> UQM
```

**Cómo fluye un cambio.**

1. Un profesional registra una actividad.
2. La API valida el token y el permiso, y guarda en Postgres.
3. Supabase Realtime emite el cambio a los navegadores conectados.
4. `useRealtimeActivities` invalida solo las consultas afectadas.
5. TanStack Query vuelve a pedir `/api/estadisticas`, y Dashboard, Indicadores e Informes se redibujan con
   las cifras nuevas.

El diagrama de secuencia completo está en
[`specs/realtime-sync.spec.md`](specs/realtime-sync.spec.md).

**Decisiones clave.**

- **Un único motor de cálculo.** La API FastAPI (`backend/app/services/consolidacion.py`) calcula todo.
  Supabase aporta identidad, almacenamiento con RLS y la difusión de cambios; nadie recalcula indicadores en el
  navegador, así que las cifras nunca divergen.
- **El rol es un dato del servidor.** Vive en `public.profiles.role`. Lo rellena un trigger desde
  `auth.users.raw_app_meta_data`, que solo pueden escribir los administradores. Nunca se toma del token ni de
  `user_metadata`.
- **Dos modos de operación con el mismo código.**

| | Modo **Supabase** (producción) | Modo **local** (desarrollo, pruebas, CI) |
|---|---|---|
| Se activa con | `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` en el frontend y `AUTH_MODE=supabase` en la API | Variables de Supabase vacías y `AUTH_MODE=local` (valor por defecto) |
| Inicio de sesión | Supabase Auth (`supabase.auth.signInWithPassword`) | `POST /api/auth/login`: JWT HS256 firmado por la API, contraseñas con scrypt |
| Tiempo real | Supabase Realtime (`supabase.channel(...).on('postgres_changes', …)`) | Server-Sent Events de `GET /api/eventos` |
| Base de datos | Postgres de Supabase con `sql/001…003` | SQLite (sin instalar nada) o PostgreSQL |
| Usuarios demo | Los crea `ci/deploy-supabase.sh` | Los crea la API al iniciar |

## 2. Roles y credenciales de prueba

| Rol | Usuario demo | Contraseña | Entra a | Puede |
|---|---|---|---|---|
| **Profesional de Bienestar** (`profesional`) | `profesional.demo@example.com` | `Bienestar2026!` | Actividades | Registrar actividades (HU-01) y población impactada (HU-02); consultar el historial. Edita y elimina **solo lo que registró**; no cambia metas ni catálogos. |
| **Coordinador de Bienestar** (`coordinador`) | `coordinador.demo@example.com` | `Bienestar2026!` | Dashboard | Dashboard (HU-05), indicadores (HU-04), informes y exportación (HU-03). Supervisa y corrige cualquier actividad; administra metas y catálogos. |
| **Directivo** (`directivo`) | `directivo.demo@example.com` | `Bienestar2026!` | Indicadores | Vista ejecutiva de solo lectura: indicadores, dashboard e informes consolidados, con descarga en PDF y Excel. |

La pantalla de inicio de sesión muestra un bloque **Acceso rápido de demostración** con un botón por rol y sus
credenciales visibles.

- **Contraseña.** Se cambia con `DEMO_PASSWORD`. Use el mismo valor en `backend/.env` y en `ci/.env`.
- **Despliegue real.** Desactive el bloque con `DEMO_USUARIOS=false` y despliegue con `--sin-usuarios-demo`.

**Matriz de permisos.** Su única fuente de verdad es [`backend/app/permisos.py`](backend/app/permisos.py).
El frontend la replica en `frontend/src/lib/permisos.ts` y una prueba exige que ambas sean idénticas.

| Permiso | profesional | coordinador | directivo |
|---|:-:|:-:|:-:|
| `actividades.ver` · historial y detalle | ✔ | ✔ | — |
| `actividades.crear` · HU-01, HU-02 | ✔ | ✔ | — |
| `actividades.editar_propias` | ✔ | ✔ | — |
| `actividades.editar_todas` · supervisión | — | ✔ | — |
| `dashboard.ver` · HU-05 | — | ✔ | ✔ |
| `indicadores.ver` · HU-04 | — | ✔ | ✔ |
| `informes.ver` · HU-03 | — | ✔ | ✔ |
| `informes.exportar` · PDF / Excel | — | ✔ | ✔ |
| `configuracion.editar` · metas y catálogos | — | ✔ | — |

La misma matriz se aplica en tres capas independientes:

| Capa | Qué hace |
|---|---|
| Interfaz | Menú, rutas protegidas y botones según el permiso |
| API | Cada endpoint responde **401** sin sesión y **403** si el rol no tiene el permiso |
| Supabase | Las políticas RLS de `sql/002_rls.sql` aplican la matriz al acceso directo; `anon` no lee nada |

Requisitos completos AR-1…AR-14: [`specs/auth-roles.spec.md`](specs/auth-roles.spec.md).

## 3. Estructura del repositorio

```
.github/workflows/ci.yml     # Integración continua: 7 jobs (sección 8)
.kiro/                       # Metodología SDD con Kiro: steering, spec del producto y hooks (sección 13)
specs/                       # Especificaciones transversales y pruebas de aceptación de punta a punta
  auth-roles.spec.md         #   Autenticación y RBAC: roles, matriz, requisitos AR-1…AR-14
  realtime-sync.spec.md      #   Tiempo real: requisitos RT-1…RT-7, diagrama de secuencia, formato de eventos
  acceptance-tests.spec.ts   #   Playwright: login, roles, PA-01…PA-06 y sincronización entre dos usuarios
sql/                         # Base de datos de Supabase (se ejecuta en este orden)
  001_esquema.sql            #   Tablas, restricciones, índices y triggers (perfil automático desde auth.users)
  002_rls.sql                #   Row Level Security por rol
  003_realtime.sql           #   Tablas publicadas en Supabase Realtime
  seed.sql                   #   Catálogos, 44 actividades históricas y metas (GENERADO, idempotente)
ci/                          # Despliegue y verificación de Supabase
  deploy-supabase.sh         #   Aplica sql/, crea los usuarios demo y ejecuta el healthcheck (idempotente)
  healthcheck.js             #   Verifica Auth, RLS, Realtime, la API y que el proyecto esté en la organización Apex
  .env.example               #   Variables del despliegue (copiar como ci/.env, nunca se sube)
  *.test.mjs                 #   Pruebas de los dos scripts con Supabase simulado
  supabase-shim.sql          #   Solo CI: imita roles y auth.users de Supabase sobre PostgreSQL
  test-rls.sql               #   Solo CI: pruebas de las políticas RLS por rol
Dockerfile                   # Imagen de producción: compila la interfaz y la sirve junto con la API
render.yaml                  # Blueprint de Render: PostgreSQL + servicio web (sección 5)
docs/GUIA.md                 # Guía breve: arquitectura, metodología y tecnologías
package.json                 # Pruebas E2E (Playwright) y de scripts de CI
playwright.config.ts         # Levanta API + frontend en modo local para las pruebas E2E
scripts/verificar.mjs        # Verificaciones locales (las usan los hooks de Kiro)
backend/
  app/
    main.py                  # FastAPI: CORS, rutas, tablas, semilla y usuarios demo al iniciar
    config.py                # Variables de entorno (.env)
    auth.py                  # Tokens (local HS256 / Supabase JWKS), usuario_actual, requiere(permiso)
    permisos.py              # Matriz de permisos por rol (fuente de verdad)
    eventos.py               # Difusor de cambios para /api/eventos (modo local)
    database.py              # Motor SQLAlchemy (SQLite o PostgreSQL/Supabase) + RLS en Postgres
    models.py                # profiles, catálogos, actividades (creado_por), coberturas, metas
    schemas.py · errores.py · periodos.py
    seed.py                  # Datos semilla (python -m app.seed [--reset | --sql])
    routers/                 # auth, catalogos, actividades, estadisticas (+ informe), metas
    services/                # actividades (reglas y propiedad), consolidacion (indicadores)
  tests/                     # pytest: PA-01…PA-06, auth y roles, esquema SQL, periodos, listado
frontend/
  src/
    hooks/                   # Hooks transversales de la aplicación
      useAuth.ts             #   Sesión (Supabase Auth o local), rol, permisos, cierre de sesión
      useRealtimeActivities.ts  # Suscripción en tiempo real e invalidación de consultas
      useQuarterlyMetrics.ts #   Métricas trimestrales para Dashboard e Indicadores
    features/
      auth/                  # LoginPage, validación, rutas protegidas
      dashboard/ · indicadores/ · actividades/ · informes/ · configuracion/
    api/                     # Cliente HTTP con token, tipos y hooks de datos (TanStack Query)
    lib/                     # permisos.ts, supabase.ts, formato, periodos
    components/ · context/   # Layout (menú por rol, indicador «En vivo»), UI base, gráficos, filtros
```

### Qué hay en cada carpeta nueva

| Carpeta | Qué hay y por qué |
|---|---|
| `specs/` | Las especificaciones que cruzan todo el sistema: autenticación y tiempo real. También la prueba de aceptación ejecutable: cada escenario PA-01…PA-06 y de login es un test de Playwright que corre en un navegador real. La spec del producto (HU-01…HU-05) sigue en `.kiro/specs/`. |
| `frontend/src/hooks/` | Los tres hooks transversales. Viven dentro de `frontend/` porque son código de la aplicación React y Vite solo compila lo que está en `frontend/src`; cada uno tiene su prueba al lado (`*.test.ts[x]`). |
| `ci/` | Lo que se necesita para poner el sistema en un proyecto de Supabase y comprobar que funciona: despliegue idempotente, healthcheck y sus pruebas. `ci.yml` los ejecuta en cada cambio contra un PostgreSQL que imita Supabase. |
| `sql/` | El esquema de Supabase en scripts legibles para el SQL Editor. Una prueba (`backend/tests/test_esquema_sql.py`) falla si dejan de coincidir con los modelos de la API. `seed.sql` se genera desde `backend/app/seed.py`. |

## 4. Instalación y ejecución local

**Requisitos:** Python 3.10 o superior y Node.js 22.12 o superior. No hace falta una base de datos ni una
cuenta de Supabase: por defecto se usa SQLite y el modo local de autenticación.

### 4.1 Backend (terminal 1)

Linux / macOS:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

Windows (PowerShell):

```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

La primera vez se crean:

- la base `bienestar.db` con los datos semilla;
- los tres usuarios demo;
- un secreto de firma aleatorio en `backend/.secreto_jwt_local`, que git ignora.

Para fijar su propio secreto, copie `backend/.env.example` como `backend/.env` y defina `JWT_SECRET`
(mínimo 32 caracteres). Swagger queda en http://127.0.0.1:8000/docs.

### 4.2 Frontend (terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Abra **http://localhost:5173** y use un botón de *Acceso rápido de demostración*. Vite redirige `/api` al
backend del puerto 8000.

### 4.3 Dependencias de las pruebas de punta a punta (opcional)

Desde la raíz del repositorio:

```bash
npm install
npx playwright install chromium
```

## 5. Despliegue en Render (versión publicada)

La aplicación está publicada en **https://bienestar-aprendiz-gn6a.onrender.com**. Una sola dirección sirve:

- la interfaz;
- la API, en `/api`;
- la documentación interactiva de la API, en `/docs`.

La infraestructura está descrita como código en [`render.yaml`](render.yaml), un Blueprint de Render:

| Recurso (workspace «Proyectos») | Configuración |
|---|---|
| Servicio web `bienestar-aprendiz-gn6a` | Imagen de [`Dockerfile`](Dockerfile), plan gratuito, región Virginia, comprobación de salud en `/api/health` |
| Base de datos `bienestar-db-gn6a` | PostgreSQL 16, plan gratuito, sin acceso desde internet (`ipAllowList: []`) |
| Variables | `DATABASE_URL` viene de la base; `JWT_SECRET` lo genera Render; `AUTH_MODE=local`; semilla y usuarios demo activos |

**Cómo funciona la imagen.** El `Dockerfile` tiene dos etapas:

1. Node compila la interfaz.
2. Python instala la API, copia la interfaz compilada y la sirve con `FRONTEND_DIST`. Las rutas de React Router
   reciben `index.html`. La API corre con un usuario sin privilegios.

El token del canal en vivo se oculta en el registro de accesos.

**Cómo se publica un cambio.**

1. Se sube a `main`, directamente o con un pull request.
2. GitHub Actions ejecuta los 7 jobs del CI.
3. Con todo en verde (`autoDeployTrigger: checksPass`), Render construye la imagen y la publica.

Si la nueva versión no responde en `/api/health`, Render mantiene la anterior. Los cambios en `render.yaml` se
aplican solos (Blueprint con sincronización automática).

**Probar la imagen en local:**

```bash
docker build -t bienestar-aprendiz .
```

```bash
docker run --rm -p 10000:10000 -e DATABASE_URL=sqlite:////tmp/demo.db -e JWT_SECRET=un-secreto-de-al-menos-32-caracteres bienestar-aprendiz
```

Luego abra http://localhost:10000.

**Límites del plan gratuito.**

- El servicio se apaga tras 15 minutos sin visitas. La primera visita después tarda cerca de un minuto.
- La base de datos gratuita vence el **10 de enero de 2027** (30 días). Antes de esa fecha, cámbiela a un plan de
  pago en el panel de Render (*bienestar-db-gn6a → Upgrade*); si no, se pierden los datos registrados.

**Modo Supabase.** Para pasar al modo Supabase (organización Apex), siga la sección 6.

1. Cambie `AUTH_MODE` y `DATABASE_URL` del servicio.
2. Defina `SUPABASE_URL`.
3. Compile la interfaz con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.

## 6. Supabase (organización Apex): configuración y despliegue

En producción el sistema usa un proyecto de Supabase de la organización **Apex**:

| Servicio de Supabase | Para qué |
|---|---|
| Auth | Inicio de sesión |
| Postgres con RLS | Datos |
| Realtime | Actualización en vivo |

La API FastAPI se conecta a ese mismo Postgres. Todo el despliegue de la base es un solo comando idempotente:
`ci/deploy-supabase.sh`.

### 6.1 Crear el proyecto dentro de la organización Apex

1. Entre a https://supabase.com/dashboard. En el selector de organización de la parte superior elija
   **Apex**. Si no existe, créela con *New organization* y nómbrela `Apex`.
2. Dentro de Apex pulse **New project**. Elija nombre (por ejemplo `bienestar-aprendiz`), una contraseña de
   base de datos segura (guárdela) y la región más cercana (por ejemplo *South America (São Paulo)*).
3. ¿El proyecto ya existe en otra organización? Muévalo: *Project Settings → General → Transfer project* y
   elija **Apex**. Si prefiere la CLI de Supabase:

   ```bash
   supabase login
   ```

   ```bash
   supabase orgs list
   ```

   ```bash
   supabase projects create bienestar-aprendiz --org-id <id-de-Apex> --db-password '<contraseña>' --region sa-east-1
   ```

   ```bash
   supabase link --project-ref <ref>
   ```

### 6.2 Reunir los datos del proyecto

| Dato | Dónde está en el panel | Variable |
|---|---|---|
| URL del proyecto | *Project Settings → Data API* (`https://<ref>.supabase.co`) | `SUPABASE_URL`, `VITE_SUPABASE_URL` |
| Clave pública | *Project Settings → API Keys*: `sb_publishable_…` (o `anon` heredada) | `SUPABASE_ANON_KEY`, `VITE_SUPABASE_ANON_KEY` |
| Clave secreta | *Project Settings → API Keys*: `sb_secret_…` (o `service_role` heredada) | `SUPABASE_SERVICE_ROLE_KEY` (solo `ci/.env`) |
| Cadena de conexión | Botón **Connect → Session pooler** (funciona con IPv4) | `SUPABASE_DB_URL`, `DATABASE_URL` |
| Token personal (opcional) | *Account → Access Tokens* | `SUPABASE_ACCESS_TOKEN`: el healthcheck confirma que el proyecto está en Apex |

> La clave secreta salta todas las políticas RLS. Va solo en `ci/.env` (ignorado por git) o en los secretos
> del CI, nunca en el frontend ni en el repositorio.

### 6.3 Desplegar la base de datos

El despliegue necesita el cliente `psql` (paquete `postgresql-client`), `curl` y Node.js.

```bash
cp ci/.env.example ci/.env        # complete los valores de la tabla anterior
```

```bash
ci/deploy-supabase.sh --solo-validar
```

```bash
ci/deploy-supabase.sh
```

`--solo-validar` ejecuta el esquema dentro de una transacción que luego revierte: comprueba que aplica sin
cambiar nada. El despliegue completo hace, en orden:

1. Ejecuta `sql/001_esquema.sql`, `sql/002_rls.sql` y `sql/003_realtime.sql` en una transacción.
2. Carga `sql/seed.sql`.
3. Crea o actualiza los tres usuarios demo con la API de administración de Auth. El rol va en `app_metadata`
   y el trigger crea su fila en `profiles`.
4. Comprueba los tres perfiles.
5. Ejecuta `ci/healthcheck.js`.

Puede repetirse sin duplicar datos. Opciones: `--sin-semilla`, `--sin-usuarios-demo`, `--sin-healthcheck`,
`--ayuda`.

**Alternativa sin terminal.**

1. En el *SQL Editor* de Supabase, ejecute en orden `sql/001_esquema.sql`, `sql/002_rls.sql`,
   `sql/003_realtime.sql` y `sql/seed.sql`.
2. En *Authentication → Users → Add user*, cree cada usuario con *Auto Confirm*.
3. Asigne a cada uno su rol en el SQL Editor:

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"role":"coordinador"}'
where email = 'coordinador.demo@example.com';
```

Al actualizar `raw_app_meta_data`, el trigger `al_actualizar_usuario` crea o actualiza el perfil.

### 6.4 Configurar y desplegar la API

`backend/.env` (o las variables del servicio donde se despliegue, por ejemplo Render o Railway):

```dotenv
DATABASE_URL=postgresql+psycopg://postgres.<ref>:<contraseña>@<host-del-pooler>:5432/postgres?sslmode=require
AUTH_MODE=supabase
SUPABASE_URL=https://<ref>.supabase.co
SEED_ON_STARTUP=false
DEMO_USUARIOS=true
DEMO_PASSWORD=Bienestar2026!
CORS_ORIGINS=https://<dominio-del-frontend>
```

- La API valida los tokens con las claves públicas del proyecto (JWKS).
- Si el proyecto aún firma con el secreto JWT heredado (HS256), agregue `SUPABASE_JWT_SECRET`
  (*Project Settings → JWT Keys*).
- Comando de arranque: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` desde `backend/`.

### 6.5 Configurar y publicar el frontend

`frontend/.env.local` (o las variables del hosting, por ejemplo Vercel o Netlify):

```dotenv
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
VITE_API_URL=https://<dominio-de-la-api>
```

```bash
cd frontend && npm run build      # publica la carpeta frontend/dist
```

Con esas dos variables el login usa Supabase Auth y los gráficos se actualizan con Supabase Realtime. El panel
de usuario muestra **En vivo** cuando la suscripción está activa.

### 6.6 Verificar el proyecto

```bash
set -a && . ci/.env && set +a && node ci/healthcheck.js
```

Salida esperada: una línea `✔` por verificación.

| Verificación | Qué confirma |
|---|---|
| Auth | Supabase Auth responde |
| RLS anónimo | `anon` no puede leer actividades |
| Login demo | El usuario demo inicia sesión |
| Perfil y rol | El perfil existe con su rol |
| Lectura con RLS | La lectura con RLS funciona |
| Realtime | Acepta la suscripción a `actividades` |
| API (con `API_URL`) | La API reconoce el token |
| Organización (con `SUPABASE_ACCESS_TOKEN`) | El proyecto pertenece a la organización **Apex** |

Códigos de salida: `0` todo bien, `1` alguna verificación falló, `2` falta configuración.

## 7. Pruebas

Todas las suites deben terminar en verde (100 % aprobadas). Los comandos se ejecutan desde la raíz del
repositorio, con las dependencias instaladas (sección 4).

| Suite | Qué verifica | Comando | Resultado esperado |
|---|---|---|---|
| **API** (pytest) | PA-01…PA-06; autenticación y roles; periodos; listado; despliegue | `cd backend && pytest` | 108 aprobadas, 5 omitidas (requieren PostgreSQL, ver abajo) |
| **Interfaz** (Vitest + Testing Library) | `useAuth`, `useRealtimeActivities`, `useQuarterlyMetrics`, validación del login y de actividades, PDF y Excel reales | `cd frontend && npm test` | 57 aprobadas |
| **Tipos** | TypeScript estricto | `cd frontend && npm run typecheck` | sin errores |
| **Extremo a extremo** (Playwright) | En un navegador real: login, roles, PA-01…PA-06, descargas, tiempo real con dos usuarios | `npm run test:e2e` | 14 aprobadas |
| **Scripts de CI** (node:test) | `ci/healthcheck.js` contra un Supabase simulado | `npm run test:ci` | 7 aprobadas (+5 con PostgreSQL) |

Detalle de la suite de autenticación y roles (`test_auth_roles.py`):

- matriz endpoint × rol (401 y 403);
- propiedad de actividades;
- tokens vencidos o alterados;
- bloqueo por intentos fallidos;
- eventos en tiempo real.

`npm run test:e2e` levanta la API y Vite en puertos propios (8001 y 5174) con una base SQLite temporal y los
apaga al terminar. Para verlo en pantalla: `npm run test:e2e:headed`.

**Todo de una vez:**

```bash
node scripts/verificar.mjs completo
```

Equivale a: pytest, verificación de tipos, Vitest, compilación de producción, pruebas de scripts y Playwright.

**Pruebas que necesitan PostgreSQL** (en CI se ejecutan siempre). Con un PostgreSQL local (`postgres` /
`postgres`):

```bash
createdb -h localhost -U postgres supabase_local
```

```bash
SUPABASE_DB_URL=postgresql://postgres:postgres@localhost:5432/supabase_local DEPLOY_ENV_FILE=/dev/null ci/deploy-supabase.sh --con-shim --sin-usuarios-demo --sin-healthcheck
```

```bash
psql postgresql://postgres:postgres@localhost:5432/supabase_local -v ON_ERROR_STOP=1 -X -f ci/test-rls.sql
```

```bash
cd backend && SQL_SCHEMA_DB_URL=postgresql+psycopg://postgres:postgres@localhost:5432/supabase_local pytest tests/test_esquema_sql.py
```

```bash
cd backend && TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/bienestar_test pytest
```

```bash
DEPLOY_TEST_DB_URL=postgresql://postgres:postgres@localhost:5432/deploy_test npm run test:ci
```

Qué hace cada comando:

1. **Crear la base.** Crea `supabase_local`.
2. **Desplegar.** `--con-shim` imita los roles y `auth.users` de Supabase. Es solo para PostgreSQL local:
   nunca lo use contra Supabase.
3. **Probar RLS.** Comprueba las políticas de cada rol, `anon` y usuarios sin rol, y termina con
   «RLS: todas las verificaciones por rol pasaron.»
4. **Esquema SQL.** Ejecuta las 5 pruebas de `test_esquema_sql.py`:
   - `sql/` coincide con `models.py`;
   - `seed.sql` coincide con la semilla de la API;
   - la API funciona en modo Supabase con el trigger de perfiles.
5. **Suite completa sobre PostgreSQL.** Usa la base `bienestar_test` (créela antes con `createdb`).
6. **Script de despliegue.** Ejecuta las 5 pruebas extra de `deploy-supabase.sh`.

> **Use bases desechables.** Las pruebas borran el contenido de `deploy_test` (esquemas `public` y `auth`) y
> las tablas de `bienestar_test` en cada ejecución.

### Matriz de pruebas de aceptación

| ID | Escenario | API (pytest) | Navegador (Playwright, `specs/acceptance-tests.spec.ts`) |
|---|---|---|---|
| PA-01 | Registrar actividad | `test_pa01_registrar_actividad.py`: dimensión, fecha, tipo y trimestre derivado; obligatorios; longitudes; fecha futura; catálogos inexistentes; duplicados; edición; eliminación | El profesional llena el formulario con su cobertura y la actividad aparece en el historial con su autor |
| PA-02 | Registrar aprendices impactados | `test_pa02_cobertura.py`: actualiza totales, paso complementario, rechaza negativos, decimales, texto, fichas > aprendices y programas de otra coordinación | El coordinador completa la cobertura de una actividad pendiente y cambian los totales |
| PA-03 | Generar informe del trimestre | `test_pa03_informe_trimestral.py`: totales contra la semilla, cuadre por dimensión, coordinación y programa, trimestre vacío | El informe en pantalla muestra los totales de la API |
| PA-04 | Exportar reporte | `frontend/src/features/informes/exportar.test.ts`: `.xlsx` de 7 hojas y PDF paginado | El directivo descarga el PDF (`%PDF-`) y el Excel (`PK`) |
| PA-05 | Filtrar por coordinación | `test_pa05_filtro_coordinacion.py`: KPIs, gráficos, listado e informe filtrados y coherentes | Al filtrar, los KPIs coinciden con la API para esa coordinación |
| PA-06 | Consultar dashboard | `test_pa06_dashboard.py`: secciones, serie continua, ranking ordenado, metas | El dashboard muestra KPIs, gráficos y ranking; los menús respetan el rol |
| Login | Acceso por rol | `test_auth_roles.py`, `useAuth.test.tsx`, `validacion.test.ts`, `ci/test-rls.sql` | Validación, credenciales erróneas, retorno a la ruta pedida, menú por rol, sesión persistente y cierre |
| Tiempo real | Sincronización | `test_auth_roles.py` (eventos), `useRealtimeActivities.test.tsx` | Dos navegadores: uno registra y el otro ve subir los KPIs y la fila nueva sin recargar; la eliminación también se propaga |

## 8. Integración continua

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) se ejecuta en cada push a `main` y en cada pull
request. Render publica `main` solo cuando los 7 jobs terminan en verde.

| Job | Qué hace |
|---|---|
| Backend · pytest (SQLite) | Suite completa de la API |
| Backend · pytest (PostgreSQL 16) | La misma suite contra PostgreSQL |
| Supabase · esquema, RLS por rol y despliegue | Ver detalle abajo |
| Scripts de CI | `shellcheck` y pruebas de `ci/healthcheck.js` |
| Frontend | Verificación de tipos, Vitest y compilación de producción |
| E2E (Playwright) | Login, roles, PA-01…PA-06 y tiempo real en Chromium; si falla, publica el reporte como artefacto |
| Imagen de producción (Docker) | Construye la imagen que despliega Render y comprueba que sirve la API, la interfaz y el login |

El job **Supabase · esquema, RLS por rol y despliegue**:

1. comprueba que `sql/seed.sql` está al día;
2. despliega dos veces con `ci/deploy-supabase.sh` para probar que es idempotente;
3. ejecuta `ci/test-rls.sql` y `test_esquema_sql.py`;
4. ejecuta la prueba de punta a punta del script de despliegue.

## 9. Modelo de datos

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "trigger al crear o actualizar"
    PROFILES ||--o{ ACTIVIDADES : registra
    DIMENSIONES ||--o{ ACTIVIDADES : clasifica
    TIPOS_ACTIVIDAD ||--o{ ACTIVIDADES : tipifica
    ACTIVIDADES ||--o{ COBERTURAS : "población impactada"
    COORDINACIONES ||--o{ PROGRAMAS_FORMACION : agrupa
    COORDINACIONES ||--o{ COBERTURAS : ""
    PROGRAMAS_FORMACION ||--o{ COBERTURAS : ""
    DIMENSIONES ||--o{ METAS : ""

    PROFILES {
        uuid id PK "= auth.users.id"
        string email
        string nombre
        string role "profesional, coordinador o directivo"
        bool activo
    }
    ACTIVIDADES {
        int id PK
        string nombre "5-150"
        text objetivo "10-1000"
        int dimension_id FK
        int tipo_actividad_id FK
        date fecha "no futura"
        int anio "derivado de fecha"
        int trimestre "derivado: 1-4"
        uuid creado_por FK "autor; null en carga histórica"
    }
    COBERTURAS {
        int id PK
        int actividad_id FK
        int coordinacion_id FK
        int programa_id FK
        int aprendices ">= 1"
        int fichas ">= 1 y <= aprendices"
    }
    METAS {
        int anio
        int trimestre
        int dimension_id FK
        int meta_actividades
        int meta_aprendices
    }
```

- **Perfiles.** Una fila por usuario de Supabase Auth, creada por el trigger `sincronizar_perfil_de_usuario`
  solo si `app_metadata.role` es uno de los tres roles. En modo local la API guarda además el hash scrypt en
  `credenciales_locales`, una tabla sin acceso desde PostgREST.
- **Actividad (HU-01).**
  - El año y el trimestre se calculan en el servidor a partir de la fecha (en Supabase, también con un
    trigger).
  - `creado_por` registra el autor; sobre él se aplica la regla de propiedad del profesional.
- **Cobertura (HU-02).** Una fila por programa impactado, con restricción única `(actividad, programa)`.
- **Meta.** Meta trimestral de actividades y aprendices por dimensión; es el insumo del cumplimiento.

## 10. Reglas de negocio

| Tema | Decisión implementada |
|---|---|
| Periodos | Trimestres calendario: Q1 ene–mar, Q2 abr–jun, Q3 jul–sep, Q4 oct–dic. |
| Dimensión | Una sola por actividad. Catálogo inicial: Salud, Cultura, Deporte y Recreación, Liderazgo y Responsabilidad Social, Permanencia y Apoyo Socioeconómico. |
| Fecha | Obligatoria. No se aceptan fechas futuras (se registran actividades **realizadas**) ni anteriores al año 2000. |
| Duplicados | No se permiten dos actividades con el mismo nombre (sin distinguir mayúsculas) en la misma fecha (HTTP 409). |
| Cobertura | Se registran **cantidades**, no datos personales. Es opcional al crear la actividad y queda marcada como *Pendiente*. |
| Cantidades | Enteros. Aprendices de 1 a 100.000 y fichas de 1 a 5.000; las fichas no superan a los aprendices. El programa debe pertenecer a la coordinación elegida. |
| Aprendices | Se cuentan **participaciones** (suma de coberturas), no personas únicas. |
| Filtro por coordinación | Cuenta las actividades con cobertura en esa coordinación y suma solo sus filas. |
| Indicadores | Ver fórmulas abajo. |
| Cumplimiento | Las metas son institucionales por dimensión. Con filtro de coordinación se indica que el cumplimiento no aplica. |
| Comparativo | Con año y trimestre seleccionados se muestra la variación frente al trimestre anterior. |
| Propiedad | El profesional edita y elimina solo lo que registró. Las actividades históricas (sin autor) y las de otros son de solo lectura para él; el coordinador puede corregirlas todas. |
| Seguridad | Tres capas (interfaz, API y RLS); el rol no sale del token. Toda ruta salvo `/api/health`, `/api/auth/config` y `/api/auth/login` exige sesión. |
| Fuera del alcance | Historial de modificaciones por usuario, evidencias adjuntas y cierre de trimestres (ver `.kiro/specs/reto-d-bienestar/tasks.md`). |

**Fórmulas de los indicadores:**

- Promedio de aprendices por actividad = aprendices ÷ actividades.
- Promedio por ficha = aprendices ÷ fichas.
- Participación % = aprendices del grupo ÷ total × 100.
- Cumplimiento % = aprendices logrados ÷ meta × 100.

## 11. API

Documentación interactiva en `/docs` (Swagger). Todas las rutas, salvo las tres públicas, requieren
`Authorization: Bearer <token>`.

| Método | Ruta | Permiso | Uso |
|---|---|---|---|
| GET | `/api/health` | público | Estado de la API |
| GET | `/api/auth/config` | público | Modo de autenticación y usuarios demo |
| POST | `/api/auth/login` | público | Iniciar sesión (modo local) |
| GET | `/api/auth/me` | sesión | Usuario, rol y permisos |
| GET | `/api/eventos?token=` | sesión | Cambios en tiempo real (SSE, modo local) |
| GET | `/api/catalogos` · `/api/periodos` | sesión | Catálogos, años y trimestre actual |
| POST | `/api/catalogos/coordinaciones` · `/api/catalogos/programas` | `configuracion.editar` | Agregar al catálogo |
| GET | `/api/actividades?q&anio&trimestre&dimension_id&coordinacion_id&tipo_actividad_id&orden&direccion&page&page_size` | `actividades.ver` | Historial con buscador, filtros, orden y paginación |
| GET | `/api/actividades/{id}` | `actividades.ver` | Detalle |
| POST | `/api/actividades` | `actividades.crear` | Registrar (HU-01) |
| PUT · DELETE | `/api/actividades/{id}` | propias o `editar_todas` | Editar y eliminar |
| PUT | `/api/actividades/{id}/coberturas` | propias o `editar_todas` | Población impactada (HU-02) |
| GET | `/api/estadisticas?anio&trimestre&dimension_id&coordinacion_id&ranking_por&top` | `indicadores.ver` | KPIs, series, ranking y cumplimiento (HU-04, HU-05) |
| GET | `/api/informes/trimestral?anio&trimestre[&dimension_id&coordinacion_id]` | `informes.ver` | Informe consolidado (HU-03) |
| GET | `/api/metas/{anio}` | `indicadores.ver` | Metas trimestrales por dimensión |
| PUT | `/api/metas/{anio}` | `configuracion.editar` | Actualizar metas |

Formato de errores:

| Código | Cuándo | Cuerpo |
|---|---|---|
| `422` | Datos no válidos | `{"detail": "...", "errors": {"campo": "mensaje en español"}}` |
| `401` | Sin sesión o sesión vencida | `{"detail": "..."}` |
| `403` | El rol no tiene el permiso | `{"detail": "..."}` |

## 12. Datos semilla y ejemplos de salida

Si la base está vacía, al iniciar se cargan (`backend/app/seed.py`):

- 5 dimensiones, 6 tipos de actividad, 5 coordinaciones y 15 programas de formación;
- **44 actividades** entre 2025-Q1 y 2026-Q4, con 158 filas de cobertura. Una queda sin cobertura a
  propósito, para mostrar el flujo de registro complementario;
- metas trimestrales por dimensión para 2025 y 2026.

Comandos, desde `backend/`:

- Reiniciar la base: `python -m app.seed --reset`.
- Regenerar el script de Supabase tras cambiar la semilla: `python -m app.seed --sql > ../sql/seed.sql`.
  El CI falla si queda desactualizado.

Ejemplos de salida:

- [`docs/ejemplos/informe-bienestar-2026-Q2.pdf`](docs/ejemplos/informe-bienestar-2026-Q2.pdf)
- [`docs/ejemplos/informe-bienestar-2026-Q2.xlsx`](docs/ejemplos/informe-bienestar-2026-Q2.xlsx)

| Registro de actividad | Informe trimestral |
|---|---|
| ![Registro](docs/capturas/registro.png) | ![Informe](docs/capturas/informe.png) |

## 13. Metodología SDD con Kiro y especificaciones

El proyecto sigue *Spec-Driven Development* (Anexo A del análisis de Fase 1). Para que Kiro cargue la
configuración, abra en Kiro la carpeta raíz del repositorio.

| Archivo | Contenido |
|---|---|
| [`.kiro/specs/reto-d-bienestar/requirements.md`](.kiro/specs/reto-d-bienestar/requirements.md) | Requisitos EARS por historia, no funcionales (incluye seguridad y tiempo real), supuestos y trazabilidad HU → requisito → PA → prueba |
| [`.kiro/specs/reto-d-bienestar/design.md`](.kiro/specs/reto-d-bienestar/design.md) | Arquitectura, modelo de datos, reglas de consolidación, contratos, errores, seguridad, ambientes y estrategia de pruebas |
| [`.kiro/specs/reto-d-bienestar/tasks.md`](.kiro/specs/reto-d-bienestar/tasks.md) | Plan de implementación con requisitos y pruebas de cada tarea |
| [`specs/auth-roles.spec.md`](specs/auth-roles.spec.md) | Autenticación y RBAC: roles, matriz, requisitos AR-1…AR-14, diseño y verificación |
| [`specs/realtime-sync.spec.md`](specs/realtime-sync.spec.md) | Tiempo real: requisitos RT-1…RT-7, secuencia, modos y verificación |
| [`specs/acceptance-tests.spec.ts`](specs/acceptance-tests.spec.ts) | Pruebas de aceptación ejecutables (Playwright) |
| [`.kiro/steering/`](.kiro/steering) | `product.md` (propósito, roles, alcance), `tech.md` (stack, seguridad, pruebas), `structure.md` (ubicación por capa), `workflow.md` (flujo SDD, Git, Definición de Terminado) |
| [`.kiro/hooks/verificaciones.json`](.kiro/hooks/verificaciones.json) | Hooks de solo verificación al guardar archivos |

Hooks de `verificaciones.json`:

| Al guardar | Ejecuta |
|---|---|
| Backend | `pytest` |
| Frontend | Verificación de tipos y Vitest |
| `ci/` | Pruebas de los scripts |

Todo cambio empieza por la spec correspondiente y termina con las suites de la sección 7 en verde (ver
`workflow.md`).
