---
inclusion: always
---

# Estándares técnicos

## Stack aprobado

| Capa | Tecnología | Versión mínima |
|---|---|---|
| Backend | Python, FastAPI, Uvicorn | Python 3.10 (CI usa 3.13), FastAPI 0.115 |
| Persistencia | SQLAlchemy 2 (estilo `Mapped`/`mapped_column`), psycopg 3 | SQLAlchemy 2.0, psycopg 3.2 |
| Base de datos | SQLite (desarrollo local) · PostgreSQL 16 / Supabase (producción) | — |
| Validación | Pydantic v2 + pydantic-settings | 2.7 |
| Frontend | React + TypeScript + Vite | React 19, TypeScript 7, Vite 8, Node 22.12 |
| Estilos | Tailwind CSS v4 (`@tailwindcss/vite`, tokens en `@theme`) | 4.3 |
| Datos en cliente | TanStack Query 5 | 5.x |
| Gráficos | Recharts 3 | 3.x |
| Exportación | jsPDF 4 + jspdf-autotable 5 (PDF) · write-excel-file 4 (Excel) | — |
| Autenticación | Supabase Auth (`@supabase/supabase-js` 2) · PyJWT 2 con `[crypto]` (validación JWKS) | supabase-js 2.120, PyJWT 2.8 |
| Tiempo real | Supabase Realtime (`postgres_changes`) · SSE de la API en modo local | — |
| Despliegue | Docker (imagen única API + interfaz) · Render Blueprint (`render.yaml`) · PostgreSQL 16 de Render | — |
| Pruebas | pytest + httpx (API) · Vitest + Testing Library (frontend) · Playwright (E2E) · node:test (scripts) | pytest 8, Vitest 5, Playwright 1.63 |

No se usa SheetJS (`xlsx`) desde npm: la versión publicada allí tiene vulnerabilidades sin corregir.
Tampoco ExcelJS, que arrastra dependencias con vulnerabilidades altas.

## Convenciones de Python (backend)

- Nombres de dominio en español (`actividad`, `cobertura`, `coordinacion`); código y comentarios en español.
- Tipado en todas las firmas; `X | None` en lugar de `Optional[X]`.
- Modelos SQLAlchemy solo en `app/models.py`; DTOs Pydantic solo en `app/schemas.py`.
- Los routers no contienen reglas de negocio: delegan en `app/services/`.
- Todo cálculo de totales, promedios, porcentajes o rankings vive en `app/services/consolidacion.py`.
  No se duplican fórmulas en routers ni en el frontend.

## Convenciones de TypeScript (frontend)

- `strict` activo; sin `any`. Los tipos de la API están en `src/api/types.ts`.
- Acceso a datos solo mediante los hooks de `src/api/hooks.ts`. Toda mutación invalida las claves
  de consulta afectadas para que dashboard, indicadores e informes se recalculen.
- Componentes funcionales y `PascalCase.tsx`; utilidades en `camelCase.ts`.
- Formato de números y fechas siempre con `src/lib/format.ts` (locale `es-CO`).

## Validación de datos

- La validación autoritativa está en el backend (Pydantic + reglas de `services/actividades.py`).
- El frontend repite las mismas reglas (`features/actividades/validacion.ts`) solo para dar
  retroalimentación inmediata. Si cambia una regla, se cambia en ambos lados y en sus pruebas.
- Cantidades: enteros estrictos (no se aceptan decimales ni texto numérico).

## Manejo de errores

- Toda respuesta de error tiene la forma `{"detail": "mensaje general", "errors": {"campo": "mensaje"}}`
  con mensajes en español (`app/errores.py`).
- Códigos: `422` datos inválidos, `404` recurso inexistente, `409` duplicado.
- El frontend muestra `errors` junto a cada campo y `detail` en un aviso (`sonner`).

## Seguridad y datos

- No se almacenan datos personales de aprendices; solo cantidades agregadas.
- Todas las rutas de la API, salvo `/api/health`, `/api/auth/config` y `/api/auth/login`, exigen un token válido;
  cada una declara su permiso con `Depends(requiere("permiso"))`. El rol se lee de `profiles`, nunca del token.
- En Supabase, `sql/002_rls.sql` aplica la misma matriz por rol con RLS; `anon` no accede a nada.
  El rol se asigna con `app_metadata.role` (solo administradores), nunca con `user_metadata`.
- El frontend solo usa la clave pública (anon / publishable). La `service_role` / `sb_secret_` solo se usa en
  `ci/deploy-supabase.sh` y nunca se versiona.
- Nunca se versionan `.env`, bases de datos locales ni credenciales. Solo `.env.example`.
- CORS restringido a los orígenes de `CORS_ORIGINS`.

## Pruebas

- Cada prueba de aceptación PA-0x tiene su archivo `backend/tests/test_pa0x_*.py`.
- Las pruebas de API usan una base nueva con los datos semilla en cada prueba (fixture `client`).
  `TEST_DATABASE_URL` permite correrlas contra PostgreSQL.
- La exportación se prueba generando los archivos reales (PDF y XLSX) en `exportar.test.ts`.
- Los permisos se prueban como matriz endpoint × rol (`test_auth_roles.py`) y las políticas RLS con
  `ci/test-rls.sql`. Las pruebas E2E (`specs/acceptance-tests.spec.ts`) recorren login, roles, PA-01…PA-06
  y la sincronización en tiempo real con dos navegadores.
- Antes de integrar: `pytest`, `npm run typecheck`, `npm test`, `npm run build` y `npm run test:e2e` deben pasar
  (`node scripts/verificar.mjs completo` o el CI).

## Dependencias

- Agregar una dependencia solo si resuelve algo que el stack actual no cubre; revisar `npm audit`
  y que tenga mantenimiento activo.
- Respetar `package-lock.json` (`npm ci` en CI).
