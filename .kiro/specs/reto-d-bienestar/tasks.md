# Plan de implementación — RETO D

Cada tarea indica los requisitos que cubre (`requirements.md`) y las pruebas que la verifican. Las tareas
marcadas están implementadas y verificadas. Las tareas de la última sección requieren una decisión
institucional antes de ejecutarse.

**Definición de terminado:** ver `.kiro/steering/workflow.md`.

## Fase 1 — Base del proyecto

- [x] 1. Configurar el proyecto y la persistencia
  - [x] 1.1 Crear el backend FastAPI con configuración por variables de entorno (`config.py`, `.env.example`)
    - Variables `DATABASE_URL`, `SEED_ON_STARTUP` y `CORS_ORIGINS`; SQLite por defecto.
    - _Requisitos: RNF-6_
  - [x] 1.2 Configurar el motor SQLAlchemy y la sesión por petición (`database.py`)
    - Claves foráneas en SQLite; `create_all` al iniciar; RLS en todas las tablas con PostgreSQL.
    - _Requisitos: RNF-5, RNF-6_
  - [x] 1.3 Definir el modelo de datos y sus restricciones (`models.py`, `sql/001_esquema.sql`)
    - Dimensiones, tipos, coordinaciones, programas, actividades, coberturas y metas.
    - _Requisitos: 1.1, 2.1, 2.7, 8.1_
  - [x] 1.4 Implementar el formato uniforme de errores en español (`errores.py`)
    - _Requisitos: RNF-3_
  - [x] 1.5 Implementar las reglas de periodo (`periodos.py`)
    - Trimestre de una fecha, rango del trimestre, trimestre anterior (cruce de año).
    - _Requisitos: 1.1, 1.9, 5.7_
    - _Pruebas: `test_periodos.py`_
  - [x] 1.6 Crear los datos semilla (`seed.py`, `python -m app.seed [--reset]`)
    - 5 dimensiones, 6 tipos, 5 coordinaciones, 15 programas, 44 actividades (2025-Q1 a 2026-Q4), metas 2025–2026.
    - _Requisitos: 3.1, 6.1_
  - [x] 1.7 Crear el frontend React + Vite + Tailwind con el layout, el menú y las rutas diferidas
    - _Requisitos: RNF-1_

## Fase 2 — Registro (HU-01, HU-02)

- [x] 2. Catálogos y periodos
  - [x] 2.1 `GET /api/catalogos` y `GET /api/periodos`
    - _Requisitos: 1.6, 8.4_
  - [x] 2.2 Alta de coordinaciones y programas con validación de duplicados
    - _Requisitos: 8.2, 8.3_
    - _Pruebas: `test_listado_y_catalogos.py::test_crear_coordinacion_y_programa`_

- [x] 3. Registro de actividades
  - [x] 3.1 Validación de entrada con Pydantic (`ActividadIn`)
    - Obligatorios, longitudes, normalización de espacios, fecha no futura y desde el año 2000.
    - _Requisitos: 1.2, 1.3, 1.4, 1.5, 1.8_
  - [x] 3.2 Reglas de negocio en `services/actividades.py`
    - Catálogos existentes y activos, duplicado nombre + fecha (409), año y trimestre derivados.
    - _Requisitos: 1.1, 1.6, 1.7_
  - [x] 3.3 Endpoints `POST`, `GET`, `PUT` y `DELETE /api/actividades`
    - _Requisitos: 1.1, 1.9, 1.10_
    - _Pruebas: `test_pa01_registrar_actividad.py`_
  - [x] 3.4 Formulario con validación en vivo, contadores y trimestre derivado
    - Mismas reglas que el backend en `validacion.ts`; errores del API mapeados a cada campo.
    - _Requisitos: 1.2–1.5, 1.11_
    - _Pruebas: `validacion.test.ts`, `periodos.test.ts`_

- [x] 4. Población impactada
  - [x] 4.1 Validación de cobertura (`CoberturaIn`)
    - Enteros estrictos, rangos, fichas ≤ aprendices, máximo 50 filas.
    - _Requisitos: 2.1, 2.4, 2.5_
  - [x] 4.2 Reglas de cobertura: programa de la coordinación, sin programas repetidos
    - _Requisitos: 2.6, 2.7_
  - [x] 4.3 `PUT /api/actividades/{id}/coberturas` para registrar la cobertura después
    - _Requisitos: 2.2, 2.3_
    - _Pruebas: `test_pa02_cobertura.py`_
  - [x] 4.4 Editor de cobertura con filas dinámicas, programa dependiente de la coordinación y subtotal
    - Uso dentro del formulario y en el modal "Cobertura" para actividades pendientes.
    - _Requisitos: 2.1, 2.2, 2.8_

- [x] 5. Historial de actividades
  - [x] 5.1 `GET /api/actividades` con filtros, buscador, orden, paginación y totales
    - _Requisitos: 7.1–7.4_
    - _Pruebas: `test_listado_y_catalogos.py`, `test_pa05_filtro_coordinacion.py::test_listado_historico_filtrado`_
  - [x] 5.2 Página de actividades: buscador con espera, filtro por tipo, orden por columnas, paginación,
        distintivo "Pendiente", detalle y eliminación con confirmación
    - _Requisitos: 2.2, 7.1–7.5_

## Fase 3 — Consolidación (HU-03, HU-04, HU-05)

- [x] 6. Motor único de consolidación (`services/consolidacion.py`)
  - [x] 6.1 Consulta filtrada (`consultar`) con la regla de alcance por coordinación
    - _Requisitos: 3.3, 5.4_
  - [x] 6.2 Totales, promedios y porcentajes con división segura
    - _Requisitos: 5.1, 5.2_
  - [x] 6.3 Agrupaciones por dimensión, coordinación, tipo y programa
    - _Requisitos: 3.1, 3.2, 5.3_
  - [x] 6.4 Serie trimestral continua y ranking
    - _Requisitos: 6.1, 6.5, 6.6_
  - [x] 6.5 Cumplimiento de metas y comparativo con el trimestre anterior
    - _Requisitos: 5.5, 5.6, 5.7_
    - _Pruebas: `test_pa06_dashboard.py::test_cumplimiento_de_metas`_

- [x] 7. Indicadores y dashboard
  - [x] 7.1 `GET /api/estadisticas` (KPIs, gráficos, ranking, cumplimiento)
    - _Requisitos: 5, 6.1_
    - _Pruebas: `test_pa05_filtro_coordinacion.py`, `test_pa06_dashboard.py`_
  - [x] 7.2 Filtros globales compartidos en `FiltrosContext` (sesión del navegador) y botón "Limpiar filtros"
    - _Requisitos: 6.2, 6.4_
  - [x] 7.3 Dashboard: KPIs con variación, gráficos con tooltip y clic para filtrar, ranking top 10, actividades por tipo
    - _Requisitos: 6.1, 6.2, 6.3, 6.6, 6.7_
  - [x] 7.4 Página de indicadores: desglose por trimestre, dimensión o coordinación, y medidor de cumplimiento
    - _Requisitos: 5.1, 5.3, 5.5, 5.6_

- [x] 8. Informe trimestral y exportación
  - [x] 8.1 `GET /api/informes/trimestral` con validación del periodo y de los filtros
    - _Requisitos: 3.1, 3.3, 3.4, 3.5, 3.6_
    - _Pruebas: `test_pa03_informe_trimestral.py`, `test_pa05_filtro_coordinacion.py::test_informe_filtrado_por_coordinacion`_
  - [x] 8.2 Página de informes: selección del periodo, generación automática y vista previa documental
    - _Requisitos: 3.1, 4.3_
  - [x] 8.3 Exportación a PDF (`exportarPdf.ts`)
    - _Requisitos: 4.1, 4.3, 4.4, 4.5_
  - [x] 8.4 Exportación a Excel con 7 hojas (`exportarExcel.ts`)
    - _Requisitos: 4.2, 4.3, 4.4, 4.5_
    - _Pruebas: `exportar.test.ts`_

- [x] 9. Metas
  - [x] 9.1 `GET` y `PUT /api/metas/{anio}`
    - _Requisitos: 8.1_
    - _Pruebas: `test_pa06_dashboard.py::test_metas_editables`_
  - [x] 9.2 Editor de metas por año × dimensión × trimestre con totales, y alta de catálogos
    - _Requisitos: 8.1, 8.2_

## Fase 4 — Verificación y entrega

- [x] 10. Calidad
  - [x] 10.1 Pruebas de consistencia: dashboard = informe; desgloses = total
    - _Requisitos: 3.2, 6.8, RNF-2_
    - _Pruebas: `test_pa06_dashboard.py::test_dashboard_coincide_con_informe`, `test_pa03_informe_trimestral.py::test_estadisticas_por_dimension_y_coordinacion_cuadran`_
  - [x] 10.2 Ejecutar las pruebas de API también contra PostgreSQL 16 (`TEST_DATABASE_URL`)
    - _Requisitos: RNF-6_
  - [x] 10.3 Recorrido extremo a extremo en el navegador (escritorio y móvil de 390 px)
    - _Requisitos: RNF-1, RNF-7_
  - [x] 10.4 Integración continua en GitHub Actions y hooks de verificación de Kiro
    - _Requisitos: RNF-8_
  - [x] 10.5 README con arquitectura, modelo, instalación, decisiones y matriz de pruebas; capturas e informe de ejemplo
    - _Requisitos: RNF-8_

- [x] 11. Autenticación y roles (`specs/auth-roles.spec.md`)
  - [x] 11.1 Matriz de permisos por rol y dependencia `requiere()` en todos los routers; 401/403 con mensajes en español
    - _Requisitos: AR-13_ · _Pruebas: `test_auth_roles.py` (matriz endpoint × rol)_
  - [x] 11.2 Modo local (JWT HS256, scrypt, bloqueo por intentos) y modo Supabase (JWKS / HS256)
    - _Requisitos: AR-3, AR-4, AR-7_ · _Pruebas: `test_auth_roles.py`_
  - [x] 11.3 Regla de propiedad: el profesional modifica solo sus actividades (`actividades.creado_por`)
    - _Requisitos: §2.1_ · _Pruebas: `test_auth_roles.py`, `ci/test-rls.sql`_
  - [x] 11.4 Scripts de Supabase: esquema, trigger de perfiles, RLS por rol, Realtime y semilla (`sql/`)
    - _Requisitos: AR-14, RNF-5_ · _Pruebas: `ci/test-rls.sql`, `test_esquema_sql.py`_
  - [x] 11.5 Login con acceso rápido demo, `useAuth`, rutas protegidas, menú y acciones por permiso
    - _Requisitos: AR-1…AR-12_ · _Pruebas: `useAuth.test.tsx`, `validacion.test.ts`, `permisos.test.ts`, E2E_
  - [x] 11.6 Despliegue y verificación en Supabase (organización Apex): `ci/deploy-supabase.sh`, `ci/healthcheck.js`
    - _Pruebas: `ci/healthcheck.test.mjs`, `ci/deploy-supabase.test.mjs`_
- [x] 16. Sincronización en tiempo real (`specs/realtime-sync.spec.md`)
  - [x] 16.1 Canal SSE de la API (`/api/eventos`) y publicación de eventos en cada cambio
    - _Requisitos: RT-1_ · _Pruebas: `test_auth_roles.py`_
  - [x] 16.2 `useRealtimeActivities` (Supabase Realtime o SSE) y `useQuarterlyMetrics` en Dashboard e Indicadores
    - _Requisitos: RT-2…RT-7_ · _Pruebas: `useRealtimeActivities.test.tsx`, `useQuarterlyMetrics.test.ts`_
- [x] 17. Pruebas end-to-end automáticas en CI (Playwright): login, roles, PA-01…PA-06 y tiempo real
  - _Pruebas: `specs/acceptance-tests.spec.ts`_

## Pendiente — requiere aprobación institucional

No ejecutar estas tareas hasta resolver los supuestos de `requirements.md`.

- [ ] 12. Auditoría completa de cambios por usuario (hoy se guarda quién registró cada actividad; falta el historial de modificaciones)
  - _Requisitos: por definir_
- [ ] 13. Cierre de trimestre: bloquear la edición de periodos ya reportados
  - _Requisitos: por definir_
- [ ] 14. Evidencias adjuntas por actividad (listas de asistencia, fotos)
  - _Requisitos: por definir_
- [ ] 15. Migraciones de esquema con Alembic antes del primer despliegue con datos reales
  - _Requisitos: RNF-6_
