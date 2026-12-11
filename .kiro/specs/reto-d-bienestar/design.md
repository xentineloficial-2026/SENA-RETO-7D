# Documento de diseño — RETO D: Consolidación e Informes Trimestrales de Bienestar al Aprendiz

## Visión general

Aplicación web de tres capas:

- **Frontend** (React + TypeScript): el usuario registra datos, consulta el dashboard y genera los informes.
  Los archivos PDF y Excel se generan en el navegador a partir del informe ya consolidado por la API.
- **Backend** (FastAPI): valida, aplica las reglas de negocio y consolida.
- **Base de datos**: SQLite en desarrollo, PostgreSQL o Supabase en producción.

La decisión central es un **motor único de consolidación** (`backend/app/services/consolidacion.py`). Dashboard,
indicadores, listado e informe usan las mismas funciones, así sus cifras coinciden por construcción
(requisitos 3.2, 6.8 y RNF-2).

## Arquitectura

```mermaid
flowchart LR
    subgraph Navegador
        UI[Páginas React<br/>dashboard · indicadores · actividades · informes · metas]
        RQ[TanStack Query<br/>caché + invalidación]
        EXP[Exportación<br/>jsPDF · write-excel-file]
        UI --> RQ
        UI --> EXP
    end
    subgraph API FastAPI
        R[routers/<br/>contratos HTTP]
        SA[services/actividades.py<br/>reglas HU-01 y HU-02]
        SC[services/consolidacion.py<br/>motor de cálculo HU-03 a HU-05]
        E[errores.py<br/>formato uniforme]
        R --> SA
        R --> SC
        R -.-> E
    end
    DB[(SQLite o<br/>PostgreSQL/Supabase<br/>con RLS)]
    RQ -- JSON /api/* --> R
    SA --> DB
    SC --> DB
```

### Componentes del backend

| Módulo | Responsabilidad |
|---|---|
| `main.py` | Crea la aplicación, configura CORS, registra routers y manejadores de error. Al iniciar crea las tablas que falten, activa RLS en PostgreSQL y carga los datos semilla si la base está vacía. |
| `config.py` | Lee `DATABASE_URL`, `SEED_ON_STARTUP` y `CORS_ORIGINS` (archivo `.env` o variables de entorno). |
| `database.py` | Motor SQLAlchemy, sesión por petición (`get_db`), claves foráneas en SQLite, RLS en PostgreSQL. |
| `models.py` | Entidades y restricciones de integridad. |
| `schemas.py` | Validación de entradas (Pydantic) y contratos de salida. |
| `periodos.py` | Trimestre de una fecha, rango de fechas de un trimestre, trimestre anterior. |
| `services/actividades.py` | Validación de catálogos, coberturas y duplicados; crear, editar, reemplazar cobertura, eliminar. |
| `services/consolidacion.py` | Consulta filtrada y todos los cálculos: totales, agrupaciones, serie trimestral, ranking, cumplimiento, comparativo. |
| `routers/*` | Endpoints HTTP sin reglas de negocio. |
| `seed.py` | Catálogos, 44 actividades de ejemplo (2025-Q1 a 2026-Q4) y metas 2025–2026. |

### Componentes del frontend

| Módulo | Responsabilidad |
|---|---|
| `api/client.ts` | `fetch` con `VITE_API_URL`, conversión de errores en `ApiError` (incluye `errors` por campo). |
| `api/hooks.ts` | Consultas y mutaciones. Toda mutación invalida `actividades`, `actividad`, `estadisticas`, `informe`, `periodos` y `metas`. |
| `context/FiltrosContext.tsx` | Filtros globales (año, trimestre, dimensión, coordinación) guardados en `sessionStorage`. |
| `features/dashboard` | KPIs con variación, gráficos con clic para filtrar, ranking, actividades por tipo. |
| `features/indicadores` | KPIs, tabla desglosada por trimestre, dimensión o coordinación, y cumplimiento con medidor. |
| `features/actividades` | Listado (buscador, orden, paginación), formulario con validación en vivo, editor de cobertura, detalle, eliminación con confirmación. |
| `features/informes` | Selección del periodo, vista previa documental, `exportarPdf.ts`, `exportarExcel.ts` y `contenido.ts` (textos compartidos por ambos formatos). |
| `features/configuracion` | Editor de metas por año, alta de coordinaciones y programas. |

## Modelo de datos

```mermaid
erDiagram
    DIMENSIONES ||--o{ ACTIVIDADES : clasifica
    TIPOS_ACTIVIDAD ||--o{ ACTIVIDADES : tipifica
    ACTIVIDADES ||--o{ COBERTURAS : "población impactada"
    COORDINACIONES ||--o{ PROGRAMAS_FORMACION : agrupa
    COORDINACIONES ||--o{ COBERTURAS : ""
    PROGRAMAS_FORMACION ||--o{ COBERTURAS : ""
    DIMENSIONES ||--o{ METAS : ""

    DIMENSIONES {
        int id PK
        string nombre UK
        string descripcion
        bool activo
    }
    TIPOS_ACTIVIDAD {
        int id PK
        string nombre UK
        bool activo
    }
    COORDINACIONES {
        int id PK
        string nombre UK
        bool activo
    }
    PROGRAMAS_FORMACION {
        int id PK
        string nombre UK
        string nivel
        int coordinacion_id FK
        bool activo
    }
    ACTIVIDADES {
        int id PK
        string nombre
        text objetivo
        int dimension_id FK
        int tipo_actividad_id FK
        date fecha
        int anio
        int trimestre
        string responsable
        string lugar
        datetime creado_en
        datetime actualizado_en
    }
    COBERTURAS {
        int id PK
        int actividad_id FK
        int coordinacion_id FK
        int programa_id FK
        int aprendices
        int fichas
    }
    METAS {
        int id PK
        int anio
        int trimestre
        int dimension_id FK
        int meta_actividades
        int meta_aprendices
    }
```

### Restricciones de integridad

| Tabla | Restricción |
|---|---|
| `actividades` | `trimestre BETWEEN 1 AND 4`; índices en `fecha`, `anio`, `trimestre`, `dimension_id`, `nombre`. `anio` y `trimestre` se derivan de `fecha` en el servidor. |
| `coberturas` | Única `(actividad_id, programa_id)`; `aprendices >= 0`; `fichas >= 0`; `fichas <= aprendices`; `ON DELETE CASCADE` desde `actividades`. |
| `metas` | Única `(anio, trimestre, dimension_id)`; trimestre 1–4; metas `>= 0`. |
| Catálogos | Nombres únicos; campo `activo`: los registros inactivos no se ofrecen en formularios ni filtros. |

Los límites de negocio más estrictos (aprendices ≥ 1, fichas ≥ 1, máximos) se validan en `schemas.py`. El
programa debe pertenecer a la coordinación de la fila: lo valida `services/actividades.py`.

**Participaciones vs. personas únicas:** la cobertura guarda cantidades agregadas por programa. No es posible
deducir personas únicas, y el sistema no lo intenta (supuesto pendiente de aprobación).

## Reglas de consolidación

Todas viven en `consolidacion.py`:

1. `consultar(filtros)` devuelve las actividades que cumplen año, trimestre, dimensión, tipo y texto (`q`).
   Con `coordinacion_id`, incluye las actividades con al menos una fila de esa coordinación y conserva solo
   esas filas.
2. `aprendices` y `fichas` de una actividad = suma de sus filas dentro del alcance.
3. `promedio_aprendices_actividad = aprendices / actividades` y `promedio_aprendices_ficha = aprendices / fichas`,
   redondeados a 2 decimales; 0 si el divisor es 0.
4. `participacion_pct = aprendices del grupo / aprendices totales × 100`, a 1 decimal.
5. `cumplimiento_*_pct = logrado / meta × 100`. No se calcula con filtro de coordinación ni sin metas (se
   devuelve `disponible: false` con el `motivo`).
6. La serie por trimestre es continua: incluye los periodos sin actividad (valor 0) entre el primero y el
   último con datos. Con un año seleccionado muestra sus 4 trimestres; con año y trimestre, solo ese periodo;
   con solo trimestre, ese trimestre en cada año con datos.
7. El comparativo se calcula solo cuando hay año y trimestre; usa los mismos filtros sobre el trimestre anterior.

## Contratos de la API

Base: `/api`. Formato JSON. Documentación interactiva en `/docs` (OpenAPI).

| Método | Ruta | Entrada | Respuesta | Requisitos |
|---|---|---|---|---|
| GET | `/catalogos` | — | `{dimensiones, tipos_actividad, coordinaciones, programas}` (solo activos) | 1, 2, 8.2 |
| POST | `/catalogos/coordinaciones` | `{nombre}` | 201 coordinación · 409 duplicada | 8.2, 8.3 |
| POST | `/catalogos/programas` | `{nombre, nivel, coordinacion_id}` | 201 programa · 409 duplicado | 8.2, 8.3 |
| GET | `/periodos` | — | `{anios: [...], actual: {anio, trimestre}}`: años con actividades o metas, más el año actual | 8.4 |
| GET | `/actividades` | filtros comunes + `orden`, `direccion`, `page`, `page_size` (≤ 200) | `{items, total, page, page_size, totales}` | 7 |
| GET | `/actividades/{id}` | — | Actividad con coberturas y totales · 404 | 1 |
| POST | `/actividades` | `ActividadIn` (con `coberturas` opcionales) | 201 actividad · 409 duplicada · 422 | 1, 2 |
| PUT | `/actividades/{id}` | `ActividadIn` | Actividad · 404 · 409 · 422 | 1.9 |
| PUT | `/actividades/{id}/coberturas` | `{coberturas: [...]}` (reemplaza todas) | Actividad · 404 · 422 | 2.2, 2.3 |
| DELETE | `/actividades/{id}` | — | 204 · 404 | 1.10 |
| GET | `/estadisticas` | filtros comunes + `ranking_por` (`aprendices`/`fichas`), `top` (1–50) | `{totales, comparativo, por_dimension, por_coordinacion, por_tipo, por_trimestre, ranking, cumplimiento}` | 5, 6 |
| GET | `/informes/trimestral` | `anio`, `trimestre` (obligatorios), `dimension_id`, `coordinacion_id`, `tipo_actividad_id` | `{periodo, filtros_aplicados, generado_en, totales, comparativo, por_dimension, por_coordinacion, por_tipo, por_programa, ranking, cumplimiento, actividades}` | 3 |
| GET / PUT | `/metas/{anio}` | PUT: `{metas: [{trimestre, dimension_id, meta_actividades, meta_aprendices}]}` | Lista de 4 trimestres × dimensiones activas | 8.1 |
| GET | `/health` | — | `{status: "ok"}` | — |

**Filtros comunes:** `anio` (2000–2100), `trimestre` (1–4), `dimension_id`, `coordinacion_id`,
`tipo_actividad_id`, `q` (≤ 100 caracteres).

**Ejemplo de `ActividadIn`:**

```json
{
  "nombre": "Taller de manejo del estrés",
  "objetivo": "Brindar herramientas de autocuidado a los aprendices en etapa productiva.",
  "dimension_id": 1,
  "tipo_actividad_id": 5,
  "fecha": "2026-11-20",
  "responsable": "Equipo de Psicología",
  "lugar": "Auditorio principal",
  "coberturas": [
    { "coordinacion_id": 2, "programa_id": 7, "aprendices": 32, "fichas": 2 }
  ]
}
```

## Flujos principales

### Registro de actividad con cobertura

```mermaid
sequenceDiagram
    actor U as Usuario
    participant F as Formulario (React)
    participant A as API
    participant S as services/actividades
    participant D as Base de datos
    U->>F: Diligencia campos y cobertura
    F->>F: Validación en vivo y trimestre derivado
    U->>F: Registrar
    F->>A: POST /api/actividades
    A->>A: Validación Pydantic (tipos, longitudes, fecha)
    A->>S: crear()
    S->>D: Catálogos, programa↔coordinación, duplicado
    alt Datos inválidos
        S-->>F: 422/409 {detail, errors}
        F-->>U: Errores junto a cada campo
    else Datos válidos
        S->>D: INSERT actividad + coberturas
        A-->>F: 201 actividad
        F->>F: Invalidar consultas (dashboard, indicadores, informe)
        F-->>U: Aviso de éxito y cifras recalculadas
    end
```

### Informe trimestral y exportación

```mermaid
sequenceDiagram
    actor U as Usuario
    participant P as Página de informes
    participant A as API
    participant C as consolidacion.py
    U->>P: Elige año, trimestre y filtros opcionales
    P->>A: GET /api/informes/trimestral
    A->>C: consultar + totales + agrupaciones + cumplimiento + comparativo
    A-->>P: Informe consolidado (JSON)
    P-->>U: Vista previa documental
    U->>P: Exportar PDF / Excel
    P->>P: Carga diferida de exportarPdf.ts / exportarExcel.ts
    P-->>U: Descarga del archivo con los mismos datos de la vista previa
```

### Filtros del dashboard

1. El usuario cambia un selector o hace clic en una barra. `FiltrosContext` actualiza el estado y lo
   guarda en `sessionStorage`.
2. La clave de consulta `['estadisticas', filtros, ...]` cambia y TanStack Query pide `/api/estadisticas`
   con los nuevos filtros.
3. KPIs, gráficos, ranking y tablas se vuelven a dibujar con la respuesta. Las demás páginas leen los mismos filtros.

## Manejo de errores

| Situación | Código | Cuerpo |
|---|---|---|
| Validación de tipos, longitudes, rangos o fechas | 422 | `{"detail": "Hay datos inválidos. Revise los campos marcados.", "errors": {"campo": "mensaje"}}` |
| Catálogo inexistente o programa de otra coordinación | 422 | igual, con `errors` en `coberturas.N.campo` |
| Actividad, coordinación o programa duplicado | 409 | `{"detail": "...", "errors": {"nombre": "..."}}` |
| Recurso inexistente | 404 | `{"detail": "No existe la actividad con id N.", "errors": {}}` |

Los mensajes de Pydantic se traducen al español en `errores.py`. En el frontend, `ApiError` expone `errors`
para marcar cada campo y `detail` se muestra en un aviso.

## Seguridad y privacidad

- Sin datos personales: solo cantidades agregadas por programa (RNF-4).
- PostgreSQL/Supabase: RLS activo en todas las tablas. La API REST pública de Supabase (rol `anon`) no
  accede a los datos; el backend usa el rol propietario (RNF-5).
- Configuración por variables de entorno; `.env` excluido de Git.
- CORS limitado a los orígenes configurados.
- Autenticación y autorización por rol: Supabase Auth en producción, login de la API en modo local; matriz de
  permisos en `backend/app/permisos.py`, dependencia `requiere(permiso)` en cada router y RLS por rol en
  `sql/002_rls.sql`. Diseño completo en [`specs/auth-roles.spec.md`](../../../specs/auth-roles.spec.md).
- Tiempo real: Supabase Realtime (o SSE de la API en modo local) invalida las consultas afectadas; la API
  sigue siendo el único motor de cálculo. Ver [`specs/realtime-sync.spec.md`](../../../specs/realtime-sync.spec.md).

## Ambientes

| Ambiente | Base de datos | Configuración |
|---|---|---|
| Desarrollo | SQLite `backend/bienestar.db` (semilla automática) | `.env` opcional; Vite redirige `/api` al puerto 8000 |
| Pruebas | SQLite temporal por ejecución o PostgreSQL con `TEST_DATABASE_URL` | `tests/conftest.py` |
| CI | SQLite, PostgreSQL 16 y PostgreSQL con el shim de Supabase (`ci/supabase-shim.sql`) | `.github/workflows/ci.yml` |
| E2E | SQLite temporal, API y Vite reales en modo local | `playwright.config.ts` |
| Producción | Supabase (organización Apex): Auth, Postgres con RLS y Realtime | `ci/deploy-supabase.sh`; API con `AUTH_MODE=supabase`; frontend con `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_API_URL` |

## Estrategia de pruebas

| Nivel | Herramienta | Alcance |
|---|---|---|
| Unitarias | pytest, Vitest | Reglas de periodo (`test_periodos.py`, `periodos.test.ts`), formato y validación del formulario (`validacion.test.ts`) |
| Integración de API | pytest + `TestClient` | Una suite por prueba de aceptación (`test_pa01` … `test_pa06`) sobre una base nueva con datos semilla |
| Exportación | Vitest + fflate | Genera el PDF y el XLSX reales desde informes de ejemplo y verifica su contenido (`exportar.test.ts`) |
| Consistencia | pytest | El dashboard coincide con el informe; los desgloses suman el total |
| Autorización | pytest · SQL | Matriz endpoint × rol, propiedad de actividades, tokens (`test_auth_roles.py`); RLS por rol (`ci/test-rls.sql`) |
| Esquema Supabase | pytest | `sql/` coincide con `models.py` y la API funciona en modo Supabase sobre él (`test_esquema_sql.py`) |
| Hooks | Vitest + Testing Library | `useAuth`, `useRealtimeActivities`, `useQuarterlyMetrics`, matriz de permisos |
| Extremo a extremo | Playwright (automático, CI) | Login y roles, PA-01…PA-06, descargas y sincronización en tiempo real entre dos usuarios (`specs/acceptance-tests.spec.ts`) |
| Scripts de despliegue | node:test | `ci/healthcheck.js` con Supabase simulado; `ci/deploy-supabase.sh` contra PostgreSQL |
| Continua | GitHub Actions + hooks de Kiro | Ver `.kiro/steering/workflow.md` |

## Decisiones técnicas

| Decisión | Motivo | Alternativa descartada |
|---|---|---|
| Motor único de consolidación en el backend | Cifras idénticas en todas las vistas y archivos | Cálculos en cada componente |
| Exportación en el navegador | Sin carga de generación en el servidor; la vista previa y el archivo usan el mismo JSON | Generar PDF en el servidor (agrega dependencias nativas) |
| `write-excel-file` para Excel | Sin vulnerabilidades conocidas; soporta estilos y formatos numéricos | SheetJS de npm (vulnerable), ExcelJS (dependencias vulnerables) |
| SQLite por defecto | El proyecto se ejecuta sin instalar una base de datos | Exigir PostgreSQL local |
| Creación de esquema al iniciar (`create_all`) | Simplicidad en un proyecto sin migraciones históricas | Alembic (recomendado cuando el modelo empiece a cambiar en producción) |
| Consolidación en memoria tras una consulta filtrada | Volumen institucional bajo (cientos o miles de actividades por año); código claro y testeable | Agregaciones SQL (optimización futura si el volumen crece) |
