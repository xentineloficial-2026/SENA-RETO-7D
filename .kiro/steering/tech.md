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
| Pruebas | pytest + httpx (API) · Vitest (frontend) | pytest 8, Vitest 5 |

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
- Con PostgreSQL, la API activa Row Level Security en todas las tablas al iniciar (protege la API
  REST pública de Supabase). La API se conecta con el rol propietario.
- Nunca se versionan `.env`, bases de datos locales ni credenciales. Solo `.env.example`.
- CORS restringido a los orígenes de `CORS_ORIGINS`.

## Pruebas

- Cada prueba de aceptación PA-0x tiene su archivo `backend/tests/test_pa0x_*.py`.
- Las pruebas de API usan una base nueva con los datos semilla en cada prueba (fixture `client`).
  `TEST_DATABASE_URL` permite correrlas contra PostgreSQL.
- La exportación se prueba generando los archivos reales (PDF y XLSX) en `exportar.test.ts`.
- Antes de integrar: `pytest`, `npm run typecheck`, `npm test` y `npm run build` deben pasar
  (`node scripts/verificar.mjs todo` o el CI).

## Dependencias

- Agregar una dependencia solo si resuelve algo que el stack actual no cubre; revisar `npm audit`
  y que tenga mantenimiento activo.
- Respetar `package-lock.json` (`npm ci` en CI).
