---
inclusion: always
---

# Estructura del proyecto

```
.kiro/
  steering/            # Reglas permanentes (producto, técnica, estructura, flujo de trabajo)
  specs/reto-d-bienestar/
    requirements.md    # Requisitos EARS y trazabilidad HU → REQ → PA
    design.md          # Arquitectura, modelo de datos, contratos de API
    tasks.md           # Plan de implementación
  hooks/               # Verificaciones automáticas al guardar archivos
.github/workflows/ci.yml   # Integración continua (backend, Supabase SQL, scripts, frontend, E2E)
scripts/verificar.mjs      # Verificaciones locales (las usan los hooks)
specs/                     # Especificaciones transversales y pruebas de aceptación end-to-end
  auth-roles.spec.md       # Autenticación y RBAC (requisitos AR-*)
  realtime-sync.spec.md    # Sincronización en tiempo real (requisitos RT-*)
  acceptance-tests.spec.ts # Playwright: login, roles, PA-01…PA-06 y tiempo real
playwright.config.ts       # Levanta API + frontend en modo local para las pruebas E2E
Dockerfile                 # Imagen de producción: compila el frontend y lo sirve junto con la API
render.yaml                # Blueprint de Render: base PostgreSQL + servicio web (infraestructura como código)
sql/                       # Scripts para el SQL Editor de Supabase (organización Apex)
  001_esquema.sql          # Tablas, restricciones, índices, triggers (perfil desde auth.users)
  002_rls.sql              # Row Level Security por rol
  003_realtime.sql         # Publicación supabase_realtime
  seed.sql                 # GENERADO con `python -m app.seed --sql` (no editar a mano)
ci/
  deploy-supabase.sh       # Despliegue idempotente: esquema, RLS, Realtime, semilla, usuarios demo
  healthcheck.js           # Verifica Auth, RLS, Realtime, API y organización Apex
  *.test.mjs               # Pruebas de los scripts con Supabase simulado (node --test)
  supabase-shim.sql        # Solo CI: imita roles y auth de Supabase en PostgreSQL
  test-rls.sql             # Solo CI: pruebas de las políticas por rol
backend/
  app/
    main.py            # Aplicación FastAPI: CORS, routers, esquema y datos semilla al iniciar
    config.py          # Variables de entorno
    database.py        # Motor, sesión, creación de tablas, migraciones ligeras y RLS en PostgreSQL
    auth.py            # Tokens (local HS256 / Supabase JWKS), usuario_actual, requiere(permiso)
    permisos.py        # Matriz de permisos por rol (fuente de verdad)
    eventos.py         # Difusor de cambios para el canal en tiempo real (SSE, modo local)
    models.py          # Entidades SQLAlchemy
    schemas.py         # Entradas y salidas Pydantic
    errores.py         # Formato uniforme de errores
    periodos.py        # Reglas de trimestre
    seed.py            # Datos semilla (python -m app.seed [--reset])
    routers/           # Capa HTTP: auth (+ /api/eventos), catalogos, actividades, estadisticas, metas, filtros
    services/
      actividades.py   # Reglas de registro y cobertura (HU-01, HU-02)
      consolidacion.py # Motor único de cálculo (HU-03, HU-04, HU-05)
  tests/               # pytest: test_pa01…test_pa06, auth y roles, esquema SQL, periodos, listado
frontend/
  src/
    api/               # client.ts (fetch + token + ApiError), hooks.ts (TanStack Query), types.ts
    hooks/             # useAuth, useRealtimeActivities, useQuarterlyMetrics (hooks transversales)
    context/           # FiltrosContext: filtros globales compartidos entre páginas
    components/
      layout/          # Layout, menú lateral, encabezado de página
      ui/              # Componentes base reutilizables (Button, Card, Modal, Field, KpiTile…)
      charts/          # Gráficos Recharts y su tema
    features/          # Una carpeta por módulo funcional
      dashboard/       # HU-05
      indicadores/     # HU-04
      actividades/     # HU-01 y HU-02
      informes/        # HU-03 (vista previa, exportarPdf.ts, exportarExcel.ts, contenido.ts)
      configuracion/   # Metas y catálogos
      auth/            # LoginPage, validación, rutas protegidas
    lib/               # Formato, periodos, permisos.ts, supabase.ts, utilidades puras
docs/
  capturas/            # Capturas usadas en el README
  ejemplos/            # Informe de ejemplo exportado (PDF y Excel)
```

## Reglas de ubicación

- **Presentación** (`frontend/src/features`, `components`): no calcula indicadores, solo muestra lo
  que entrega la API. Excepción: la exportación arma los archivos con los datos ya consolidados del informe.
- **Lógica de negocio** (`backend/app/services`): validaciones de negocio y cálculos.
- **Persistencia** (`backend/app/models.py`, `database.py`): solo entidades, restricciones y sesión.
- Un endpoint nuevo va en el router de su módulo, con su DTO en `schemas.py` y su prueba en `tests/`.
- Una página nueva va en `features/<modulo>/` y se registra como ruta diferida (`lazy`) en `App.tsx`.
- Las pruebas de frontend van junto al archivo que prueban (`*.test.ts`); los datos de prueba en `__fixtures__/`.
- Los cambios del modelo de datos se reflejan en `sql/001_esquema.sql` (y sus políticas en `sql/002_rls.sql`);
  `test_esquema_sql.py` falla en CI si los scripts y `models.py` dejan de coincidir.
- Los cambios de la semilla se hacen en `backend/app/seed.py` y se regenera `sql/seed.sql`.
- Una sección nueva declara su permiso en `SECCIONES` (`frontend/src/lib/permisos.ts`) y en la matriz de
  `backend/app/permisos.py`; cada endpoint nuevo usa `Depends(requiere("..."))`.
