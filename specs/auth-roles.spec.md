# Especificación · Autenticación y control de acceso por rol (RBAC)

**Sistema:** Bienestar al Aprendiz · RETO D · Grupo 7
**Estado:** implementada y verificada
**Relacionadas:** [`realtime-sync.spec.md`](realtime-sync.spec.md) · [`acceptance-tests.spec.ts`](acceptance-tests.spec.ts) · [`.kiro/specs/reto-d-bienestar`](../.kiro/specs/reto-d-bienestar)

## 1. Objetivo

Solo personas autenticadas usan el sistema. Cada una ve y hace únicamente lo que su rol permite.
La misma regla se aplica en tres capas independientes:

1. **Interfaz:** menú, rutas y botones.
2. **API FastAPI:** cada endpoint.
3. **Base de datos:** Row Level Security de Supabase.

Saltarse una capa no da acceso.

## 2. Roles

Hay exactamente tres roles. El rol vive en `public.profiles.role` y nunca se toma del token ni de datos que el usuario pueda editar.

| Rol | Nombre visible | Página de inicio | Propósito |
|---|---|---|---|
| `profesional` | Profesional de Bienestar | `/actividades` | Registra actividades (HU-01) y población impactada (HU-02); consulta el historial. |
| `coordinador` | Coordinador de Bienestar | `/` (dashboard) | Dashboard (HU-05), informes y exportación (HU-03); supervisa todas las actividades; administra metas y catálogos. |
| `directivo` | Directivo | `/indicadores` | Vista ejecutiva de indicadores (HU-04) e informes consolidados, solo lectura. |

### 2.1 Matriz de permisos

La fuente de verdad es `backend/app/permisos.py`. `frontend/src/lib/permisos.ts` la replica y una prueba verifica que ambas sean idénticas.

| Permiso | profesional | coordinador | directivo |
|---|:-:|:-:|:-:|
| `actividades.ver` (historial, detalle) | ✔ | ✔ | — |
| `actividades.crear` (HU-01, HU-02) | ✔ | ✔ | — |
| `actividades.editar_propias` | ✔ | ✔ | — |
| `actividades.editar_todas` (supervisión) | — | ✔ | — |
| `dashboard.ver` (HU-05) | — | ✔ | ✔ |
| `indicadores.ver` (HU-04) | — | ✔ | ✔ |
| `informes.ver` (HU-03) | — | ✔ | ✔ |
| `informes.exportar` (PDF / Excel) | — | ✔ | ✔ |
| `configuracion.editar` (metas y catálogos) | — | ✔ | — |

**Regla de propiedad.** El profesional modifica o elimina solo las actividades y coberturas que él registró (`actividades.creado_por`). Las de otros usuarios y las históricas (sin autor) son de solo lectura para él.

## 3. Requisitos (formato EARS)

### Inicio de sesión

- **AR-1** El sistema mostrará una pantalla de login institucional con correo y contraseña, y un bloque de **acceso rápido de demostración**. Ese bloque tiene un botón por rol con su usuario y contraseña visibles.
- **AR-2** CUANDO el usuario envíe el formulario con campos vacíos o un correo mal formado, el sistema mostrará el error junto al campo sin llamar al servidor:
  - «Ingrese su correo electrónico.»
  - «Ingrese un correo electrónico válido.»
  - «Ingrese su contraseña.»
- **AR-3** CUANDO las credenciales sean incorrectas, el sistema mostrará «Correo o contraseña incorrectos.». No revela si el correo existe.
- **AR-4** CUANDO haya 5 intentos fallidos para un correo en 5 minutos, la API responderá 429 «Demasiados intentos fallidos…» (modo local). Supabase Auth aplica su propio límite.
- **AR-5** CUANDO el usuario se autentique pero no tenga perfil activo con un rol válido, el sistema rechazará el ingreso con «Su usuario no tiene un rol asignado en el sistema…» y cerrará esa sesión.
- **AR-6** CUANDO el login sea correcto, el sistema llevará al usuario a la ruta que había pedido si su rol puede verla y, si no, a la página de inicio de su rol.

### Sesión

- **AR-7** La sesión se conserva al recargar la página (Supabase Auth o `localStorage` en modo local) y expira según el token: 8 horas en modo local, renovación automática en Supabase.
- **AR-8** CUANDO la API responda 401 a una petición autenticada (token vencido o alterado), el sistema cerrará la sesión y mostrará el motivo en el login.
- **AR-9** CUANDO el usuario pulse «Cerrar sesión», el sistema invalidará la sesión local, borrará los datos en caché y los filtros, y volverá al login. Las demás pestañas también se cierran.

### Rutas y acciones

- **AR-10** MIENTRAS no haya sesión, toda ruta protegida redirigirá a `/login`.
- **AR-11** SI el rol no tiene el permiso de una sección, el sistema la ocultará del menú. Si se accede por URL, mostrará «Acceso restringido» con un enlace a su página de inicio.
- **AR-12** El sistema mostrará los botones *Registrar actividad*, *Editar*, *Cobertura* y *Eliminar* solo cuando el usuario pueda ejecutar esa acción sobre esa actividad (§2.1).
- **AR-13** La API rechazará con **401** las peticiones sin token válido y con **403** las que el rol no permite, aunque la interfaz se omita.
- **AR-14** En Supabase, las políticas RLS de `sql/002_rls.sql` aplicarán la misma matriz al acceso directo (supabase-js / PostgREST). El rol `anon` no tiene acceso a ninguna tabla.

## 4. Diseño

```
Navegador ──login──▶ Supabase Auth (producción)   ──JWT──┐
          └─login──▶ POST /api/auth/login (local) ──JWT──┤
                                                         ▼
           GET /api/auth/me  ◀── Authorization: Bearer <JWT>
                 │  valida firma (JWKS de Supabase o HS256 local), audiencia, expiración
                 ▼
           public.profiles (id = sub del token) ─▶ rol ─▶ permisos ─▶ interfaz
```

**Modos.** `AUTH_MODE` en la API y `VITE_SUPABASE_*` en el frontend seleccionan uno de dos modos:

- **supabase:** Supabase Auth con correo y contraseña. La API valida los tokens con el JWKS del proyecto (ES256/RS256) o con `SUPABASE_JWT_SECRET` (HS256 heredado).
- **local:** la API emite JWT HS256 y guarda contraseñas con *scrypt*. Este modo permite desarrollo, pruebas y CI sin nube.

**Asignación de rol en Supabase.** El trigger `al_crear_usuario` sobre `auth.users` crea el perfil a partir de `app_metadata.role`, que solo puede escribir un administrador. Nunca se usa `user_metadata`, que el propio usuario puede editar. `ci/deploy-supabase.sh` crea los usuarios demo con la API de administración.

**Usuarios demo** (contraseña por defecto `Bienestar2026!`, configurable con `DEMO_PASSWORD`):

| Rol | Usuario | Nombre |
|---|---|---|
| profesional | `profesional.demo@example.com` | Laura Gómez |
| coordinador | `coordinador.demo@example.com` | Andrés Rojas |
| directivo | `directivo.demo@example.com` | Marta Herrera |

En un despliegue real se desactivan con `DEMO_USUARIOS=false` y se eliminan de Supabase Auth.

**Componentes:**

| Pieza | Archivo |
|---|---|
| Hook de sesión, proveedores local y Supabase | `frontend/src/hooks/useAuth.ts` |
| Pantalla de login y validación | `frontend/src/features/auth/LoginPage.tsx`, `validacion.ts` |
| Rutas protegidas y «Acceso restringido» | `frontend/src/features/auth/RutaProtegida.tsx` |
| Matriz y reglas en la interfaz | `frontend/src/lib/permisos.ts` |
| Tokens, dependencias `usuario_actual` y `requiere()` | `backend/app/auth.py` |
| Endpoints `/api/auth/*` | `backend/app/routers/auth.py` |
| Perfiles, trigger y RLS | `sql/001_esquema.sql`, `sql/002_rls.sql` |

## 5. Verificación

| Requisito | Prueba |
|---|---|
| AR-1 … AR-3, AR-6, AR-9 … AR-12 | `specs/acceptance-tests.spec.ts` → «Login y control de acceso por rol» (Playwright) |
| AR-2 | `frontend/src/features/auth/validacion.test.ts` |
| AR-3 … AR-5, AR-13 (matriz completa endpoint × rol) | `backend/tests/test_auth_roles.py` |
| AR-5, AR-7 … AR-9 | `frontend/src/hooks/useAuth.test.tsx` |
| §2.1 idéntica en API e interfaz | `frontend/src/lib/permisos.test.ts` |
| AR-14 (RLS por rol, `anon`, `user_metadata`) | `ci/test-rls.sql` (job `supabase-sql`) |
| Modo supabase sobre el esquema real | `backend/tests/test_esquema_sql.py` |
