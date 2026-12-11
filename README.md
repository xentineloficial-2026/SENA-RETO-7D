# RETO D · Sistema de Consolidación e Informes Trimestrales de Bienestar al Aprendiz

[![CI](https://github.com/xentineloficial-2026/SENA-RETO-7D/actions/workflows/ci.yml/badge.svg)](https://github.com/xentineloficial-2026/SENA-RETO-7D/actions/workflows/ci.yml)

Aplicación web para registrar las actividades de Bienestar al Aprendiz y su población impactada, calcular
indicadores de gestión automáticamente, visualizarlos en un dashboard interactivo y generar el informe
trimestral en **PDF** y **Excel**, sin consolidar fuentes a mano.

| Historia | Módulo | Dónde |
|---|---|---|
| HU-01 Registrar actividad | Actividades → *Registrar actividad* | `frontend/src/features/actividades` · `POST /api/actividades` |
| HU-02 Registrar población impactada | Formulario de actividad (sección 2) o botón *Cobertura* | `PUT /api/actividades/{id}/coberturas` |
| HU-03 Generar informe trimestral | Informes trimestrales (+ exportar PDF / Excel) | `GET /api/informes/trimestral` · `features/informes` |
| HU-04 Consultar indicadores | Indicadores (por trimestre, dimensión, coordinación) | `GET /api/estadisticas` · `features/indicadores` |
| HU-05 Visualizar dashboard | Dashboard (gráficos, ranking, filtros dinámicos) | `GET /api/estadisticas` · `features/dashboard` |

![Dashboard](docs/capturas/dashboard.png)

---

## 1. Arquitectura

```
┌──────────────────────────── Navegador ─────────────────────────────┐
│ React 19 + TypeScript + Vite + Tailwind CSS                        │
│  • Dashboard / Indicadores / Actividades / Informes / Metas         │
│  • Recharts (gráficos) · TanStack Query (caché y recálculo)         │
│  • jsPDF + jspdf-autotable (PDF) · write-excel-file (.xlsx)         │
└───────────────────────────────┬────────────────────────────────────┘
                                │ JSON /api/*
┌───────────────────────────────▼────────────────────────────────────┐
│ FastAPI (Python) · Pydantic (validación) · SQLAlchemy 2 (ORM)       │
│  routers/  → contratos HTTP                                         │
│  services/actividades.py   → reglas de registro (HU-01, HU-02)      │
│  services/consolidacion.py → motor ÚNICO de cálculo (HU-03/04/05)   │
└───────────────────────────────┬────────────────────────────────────┘
                                │
              PostgreSQL / Supabase  (o SQLite para desarrollo local)
```

**Decisión clave:** dashboard, indicadores e informe usan el mismo motor de consolidación
(`backend/app/services/consolidacion.py`), así que las cifras en pantalla y las de los archivos exportados
siempre coinciden. Hay pruebas que lo verifican.

### Estructura de carpetas

```
.kiro/                   # Metodología SDD con Kiro: steering, specs y hooks (ver sección 9)
.github/workflows/ci.yml # Integración continua
scripts/verificar.mjs    # Verificaciones locales (las usan los hooks de Kiro)
backend/
  app/
    main.py              # FastAPI: CORS, rutas, creación de tablas y datos semilla al iniciar
    config.py            # Variables de entorno (.env)
    database.py          # Motor SQLAlchemy (SQLite o PostgreSQL/Supabase) + RLS en Postgres
    models.py            # Entidades: catálogos, Actividad, Cobertura, Meta
    schemas.py           # Validación de entrada (Pydantic) y contratos de salida
    errores.py           # Formato uniforme de errores {detail, errors:{campo: mensaje}}
    periodos.py          # Reglas de trimestre (Q1..Q4)
    seed.py              # Datos semilla (python -m app.seed [--reset])
    routers/             # catalogos, actividades, estadisticas (+ informe), metas
    services/            # actividades (reglas), consolidacion (indicadores)
  sql/schema_postgres.sql  # DDL opcional para el SQL Editor de Supabase
  tests/                 # Pytest: una suite por prueba de aceptación PA-01…PA-06
frontend/
  src/
    api/                 # cliente HTTP, tipos y hooks de datos
    context/             # filtros globales compartidos
    components/          # layout, UI base, gráficos, barra de filtros
    features/
      dashboard/         # HU-05
      indicadores/       # HU-04
      actividades/       # HU-01 + HU-02 (formulario, cobertura, detalle, listado)
      informes/          # HU-03 (vista previa, exportarPdf.ts, exportarExcel.ts)
      configuracion/     # metas por dimensión y catálogos
    lib/                 # formato numérico/fechas, periodos, utilidades
```

## 2. Modelo de datos

```mermaid
erDiagram
    DIMENSIONES ||--o{ ACTIVIDADES : clasifica
    TIPOS_ACTIVIDAD ||--o{ ACTIVIDADES : tipifica
    ACTIVIDADES ||--o{ COBERTURAS : "población impactada"
    COORDINACIONES ||--o{ PROGRAMAS_FORMACION : agrupa
    COORDINACIONES ||--o{ COBERTURAS : ""
    PROGRAMAS_FORMACION ||--o{ COBERTURAS : ""
    DIMENSIONES ||--o{ METAS : ""

    ACTIVIDADES {
        int id PK
        string nombre "5-150"
        text objetivo "10-1000"
        int dimension_id FK
        int tipo_actividad_id FK
        date fecha "no futura"
        int anio "derivado de fecha"
        int trimestre "derivado: 1-4"
        string responsable "opcional"
        string lugar "opcional"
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

- **Catálogos:** `dimensiones`, `tipos_actividad`, `coordinaciones`, `programas_formacion` (cada programa pertenece a una coordinación).
- **Actividad (HU-01):** el año y el trimestre se calculan en el servidor a partir de la fecha. El cliente no los envía.
- **Cobertura (HU-02):** una fila por programa impactado. Así una actividad puede llegar a varias coordinaciones y programas. Restricción única `(actividad, programa)`.
- **Meta:** meta trimestral de actividades y aprendices por dimensión. Es el insumo del indicador de *cumplimiento*.

## 3. Reglas de negocio y decisiones (respuesta a los vacíos del análisis de Fase 1)

| Tema | Decisión implementada |
|---|---|
| Periodos | Trimestres calendario: Q1 ene–mar, Q2 abr–jun, Q3 jul–sep, Q4 oct–dic. |
| Dimensión | Una sola dimensión por actividad. Catálogo inicial: Salud, Cultura, Deporte y Recreación, Liderazgo y Responsabilidad Social, Permanencia y Apoyo Socioeconómico. |
| Fecha | Obligatoria. No se aceptan fechas futuras (se registran actividades **realizadas**) ni anteriores al año 2000. |
| Duplicados | No se permiten dos actividades con el mismo nombre (sin distinguir mayúsculas) en la misma fecha (HTTP 409). |
| Cobertura | Se registran **cantidades**, no datos personales (minimización de datos). Es opcional al crear la actividad: se puede completar después y queda marcada como *Pendiente*. |
| Cantidades | Enteros. Aprendices de 1 a 100.000, fichas de 1 a 5.000, y las fichas no pueden superar a los aprendices. El programa debe pertenecer a la coordinación elegida. |
| Aprendices | Se cuentan **participaciones** (suma de coberturas), no personas únicas. |
| Filtro por coordinación | Cuenta las actividades con cobertura en esa coordinación y suma solo las filas de esa coordinación. |
| Indicadores | Promedio de aprendices por actividad = aprendices ÷ actividades. Promedio por ficha = aprendices ÷ fichas. Participación % = aprendices del grupo ÷ total × 100. Cumplimiento % = aprendices logrados ÷ meta × 100. |
| Cumplimiento | Las metas son institucionales por dimensión. Con el filtro de coordinación activo, el sistema indica que el cumplimiento no aplica en vez de mostrar una cifra engañosa. |
| Comparativo | Con un año y un trimestre seleccionados se muestra la variación frente al trimestre anterior. |
| Seguridad (Supabase) | Al iniciar sobre PostgreSQL la API activa *Row Level Security* en todas las tablas, para que la API REST pública de Supabase no exponga los datos. |
| Pendiente (fuera del alcance del reto) | Inicio de sesión y roles, auditoría por usuario, evidencias adjuntas y cierre de trimestres. El diseño los admite sin cambiar el modelo actual. |

## 4. Datos semilla

Al iniciar, si la base está vacía, se cargan automáticamente (`backend/app/seed.py`):

- 5 dimensiones, 6 tipos de actividad, 5 coordinaciones académicas y 15 programas de formación.
- **44 actividades** entre 2025-Q1 y 2026-Q4, repartidas en todas las dimensiones, tipos y coordinaciones, con 158 filas de cobertura. Una actividad queda sin cobertura a propósito, para mostrar el flujo de registro complementario.
- Metas trimestrales por dimensión para 2025 y 2026.

Para reiniciar la base con los datos de ejemplo: `python -m app.seed --reset` (desde `backend/`).

## 5. Instalación y ejecución local

**Requisitos:** Python 3.10 o superior y Node.js 22.12 o superior. No hace falta instalar una base de datos: por defecto se usa SQLite.

### 5.1 Backend (terminal 1)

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

- API: http://127.0.0.1:8000 · Documentación interactiva (Swagger): http://127.0.0.1:8000/docs
- La primera vez se crea `bienestar.db` con los datos semilla.

### 5.2 Frontend (terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Abrir **http://localhost:5173**. Vite redirige `/api` al backend en el puerto 8000.

### 5.3 Usar PostgreSQL o Supabase

1. En Supabase: *Project Settings → Database → Connection string → URI*.
2. Copie `backend/.env.example` como `backend/.env` y defina la URL cambiando el prefijo a `postgresql+psycopg://`:
   ```
   DATABASE_URL=postgresql+psycopg://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
   ```
3. Inicie el backend: crea las tablas, activa RLS y carga los datos semilla. También puede crear el esquema a mano con `backend/sql/schema_postgres.sql` desde el SQL Editor.

### 5.4 Compilación de producción

```bash
cd frontend
npm run build      # verifica tipos y genera frontend/dist
```

Si el backend está en otro dominio, defina `VITE_API_URL` (ver `frontend/.env.example`) y agregue ese dominio a `CORS_ORIGINS` en el `.env` del backend.

## 6. Pruebas

```bash
cd backend && pytest          # 50 pruebas de API (reglas, cálculos y filtros)
cd frontend && npm test       # 17 pruebas (validación, PDF y Excel reales)
```

Para correr las pruebas del backend contra PostgreSQL: `TEST_DATABASE_URL=postgresql+psycopg://usuario:clave@localhost:5432/bd_pruebas pytest`.

Para correr todas las verificaciones de una vez (pruebas del backend y del frontend, verificación de tipos y compilación),
desde la raíz del proyecto y con las dependencias ya instaladas:

```bash
node scripts/verificar.mjs todo
```

El mismo conjunto se ejecuta en **GitHub Actions** (`.github/workflows/ci.yml`) en cada push a `main` y en cada pull request:
pruebas del backend con SQLite y con PostgreSQL 16, ejecución de `sql/schema_postgres.sql`, verificación de tipos,
pruebas y compilación del frontend.

### Matriz de pruebas de aceptación

| ID | Escenario | Verificación automática |
|---|---|---|
| PA-01 | Registrar actividad | `backend/tests/test_pa01_registrar_actividad.py`: almacenamiento con dimensión, fecha, tipo y trimestre derivado; campos obligatorios; longitudes; fecha futura; catálogos inexistentes; duplicados; edición; eliminación. `frontend/.../validacion.test.ts`: las mismas reglas en el formulario. |
| PA-02 | Registrar aprendices impactados | `test_pa02_cobertura.py`: la cobertura actualiza los totales globales, se puede registrar como paso complementario, y se rechazan negativos, decimales, texto, fichas mayores que aprendices, programas de otra coordinación y programas repetidos. |
| PA-03 | Generar informe del trimestre | `test_pa03_informe_trimestral.py`: totales calculados contra los datos semilla; estadísticas por dimensión, coordinación y programa que cuadran con el total; trimestre vacío; periodo inválido; el informe refleja actividades nuevas. |
| PA-04 | Exportar reporte | `frontend/src/features/informes/exportar.test.ts`: genera el `.xlsx` (7 hojas, cada actividad y sus totales) y el PDF (válido, paginado), también para un periodo vacío y con filtros. |
| PA-05 | Filtrar por coordinación | `test_pa05_filtro_coordinacion.py`: KPIs, gráficos, listado histórico e informe muestran solo la coordinación filtrada y los totales coinciden entre sí. |
| PA-06 | Consultar dashboard | `test_pa06_dashboard.py`: todas las secciones (dimensión, trimestre, ranking, cumplimiento) existen y son coherentes con los informes; serie trimestral continua; ranking ordenado; metas editables. |

Además, el flujo completo (filtrar con clic en los gráficos, registrar una actividad con su cobertura,
completar una cobertura pendiente, generar el informe, descargar PDF y Excel, editar metas y eliminar) se
probó de punta a punta en el navegador sin errores de consola.

## 7. API (resumen)

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/catalogos` | Dimensiones, tipos, coordinaciones y programas |
| POST | `/api/catalogos/coordinaciones` · `/api/catalogos/programas` | Agregar al catálogo |
| GET | `/api/periodos` | Años disponibles y trimestre actual |
| GET | `/api/actividades?q&anio&trimestre&dimension_id&coordinacion_id&tipo_actividad_id&orden&direccion&page&page_size` | Historial con buscador, filtros, orden y paginación |
| GET / POST / PUT / DELETE | `/api/actividades[/{id}]` | Registrar, consultar, editar y eliminar (HU-01) |
| PUT | `/api/actividades/{id}/coberturas` | Registrar o actualizar la población impactada (HU-02) |
| GET | `/api/estadisticas?anio&trimestre&dimension_id&coordinacion_id&ranking_por&top` | KPIs, series por dimensión, trimestre, coordinación y tipo, ranking y cumplimiento (HU-04, HU-05) |
| GET | `/api/informes/trimestral?anio&trimestre[&dimension_id&coordinacion_id]` | Informe consolidado (HU-03) |
| GET / PUT | `/api/metas/{anio}` | Metas trimestrales por dimensión |

Los errores de validación responden `422` con `{"detail": "...", "errors": {"campo": "mensaje en español"}}`.

## 8. Ejemplos de salida

- [`docs/ejemplos/informe-bienestar-2026-Q2.pdf`](docs/ejemplos/informe-bienestar-2026-Q2.pdf)
- [`docs/ejemplos/informe-bienestar-2026-Q2.xlsx`](docs/ejemplos/informe-bienestar-2026-Q2.xlsx)

| Registro de actividad | Informe trimestral |
|---|---|
| ![Registro](docs/capturas/registro.png) | ![Informe](docs/capturas/informe.png) |

## 9. Metodología SDD con Kiro

El proyecto sigue los lineamientos de *Spec-Driven Development* del Anexo A del análisis de Fase 1. Para que Kiro
cargue estos archivos, abra en Kiro la carpeta raíz del proyecto (la que contiene `.kiro/`).

| Archivo | Contenido |
|---|---|
| [`.kiro/specs/reto-d-bienestar/requirements.md`](.kiro/specs/reto-d-bienestar/requirements.md) | Requisitos en formato EARS por historia de usuario, requisitos no funcionales, supuestos pendientes de aprobación y matriz HU → requisito → PA → prueba |
| [`.kiro/specs/reto-d-bienestar/design.md`](.kiro/specs/reto-d-bienestar/design.md) | Arquitectura, modelo de datos y restricciones, reglas de consolidación, contratos de la API, flujos, errores, seguridad, ambientes y decisiones técnicas |
| [`.kiro/specs/reto-d-bienestar/tasks.md`](.kiro/specs/reto-d-bienestar/tasks.md) | Plan de implementación por fases con requisitos y pruebas de cada tarea; tareas pendientes de decisión institucional |
| [`.kiro/steering/product.md`](.kiro/steering/product.md) | Propósito, usuarios, historias, reglas de negocio y alcance |
| [`.kiro/steering/tech.md`](.kiro/steering/tech.md) | Stack y versiones, convenciones de Python y TypeScript, validación, errores, seguridad, pruebas y dependencias |
| [`.kiro/steering/structure.md`](.kiro/steering/structure.md) | Estructura de carpetas y reglas de ubicación por capa |
| [`.kiro/steering/workflow.md`](.kiro/steering/workflow.md) | Flujo SDD, convenciones de Git, Definición de Terminado y verificaciones automáticas |
| [`.kiro/hooks/verificaciones.json`](.kiro/hooks/verificaciones.json) | Hooks de solo verificación: al guardar archivos del backend ejecuta `pytest`; al guardar archivos del frontend, la verificación de tipos y Vitest |

La especificación se formalizó después de la primera implementación y describe el comportamiento que verifican
las pruebas. Desde ahora, todo cambio empieza por la spec (ver `workflow.md`).
