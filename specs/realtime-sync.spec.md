# Especificación · Sincronización en tiempo real

**Sistema:** Bienestar al Aprendiz · RETO D · Grupo 7
**Estado:** implementada y verificada
**Relacionadas:** [`auth-roles.spec.md`](auth-roles.spec.md) · [`acceptance-tests.spec.ts`](acceptance-tests.spec.ts)

## 1. Objetivo

Varias personas trabajan a la vez: profesionales registran actividades y coordinadores y directivos siguen los indicadores. Cuando alguien crea, edita o elimina información, las pantallas abiertas de los demás se actualizan solas, sin recargar:

- gráficos, KPIs y ranking del dashboard;
- indicadores;
- listados;
- informes.

## 2. Requisitos (formato EARS)

- **RT-1** CUANDO se inserte, actualice o elimine una fila de `actividades`, `coberturas`, `metas`, `coordinaciones` o `programas_formacion`, todos los usuarios conectados recibirán el cambio en menos de 2 segundos.
- **RT-2** CUANDO llegue un cambio, la interfaz volverá a pedir solo las consultas que dependen de esa tabla:

  | Tabla | Consultas recargadas |
  |---|---|
  | `actividades` | listados, detalle, estadísticas (KPIs, gráficos, ranking, cumplimiento), informes y periodos |
  | `coberturas` | listados, detalle, estadísticas e informes |
  | `metas` | metas, estadísticas e informes |
  | catálogos | catálogos, estadísticas e informes |

- **RT-3** CUANDO lleguen varios cambios seguidos (una actividad con cuatro filas de cobertura), la interfaz los agrupará: espera 250 ms y hace una sola recarga por consulta.
- **RT-4** Cada usuario recibirá solo los cambios de filas que su rol puede leer. En Supabase lo garantiza RLS. En modo local los eventos llevan solo tabla, tipo e id, y los datos se piden a la API, que aplica los permisos.
- **RT-5** La interfaz mostrará el estado de la conexión: «En vivo», «Conectando…», «Reconectando…» o «Sin conexión en vivo». En el panel del usuario, el título indica la hora del último cambio.
- **RT-6** SI la conexión se pierde, el sistema reintentará solo. CUANDO se recupere, recargará todas las consultas sincronizadas, porque pudo perder eventos.
- **RT-7** MIENTRAS no haya sesión, no se abrirá ninguna conexión en tiempo real. Al cerrar sesión, la conexión se cierra.

## 3. Diseño

```mermaid
sequenceDiagram
    participant P as Profesional (navegador)
    participant API as API FastAPI
    participant DB as Supabase Postgres
    participant RT as Supabase Realtime
    participant C as Coordinador (navegador)
    P->>API: POST /api/actividades (JWT)
    API->>DB: INSERT actividades y coberturas
    DB-->>RT: WAL (publicación supabase_realtime)
    RT-->>C: postgres_changes filtrado por RLS
    C->>C: useRealtimeActivities invalida las consultas
    C->>API: GET /api/estadisticas
    API-->>C: KPIs, gráficos y ranking actualizados
```

| Modo | Origen de eventos | Implementación |
|---|---|---|
| **Supabase** (producción) | Supabase Realtime, `postgres_changes` sobre las tablas de `sql/003_realtime.sql` | `fuenteSupabase()`: `supabase.channel('bienestar-cambios').on('postgres_changes', …)` |
| **Local** (desarrollo, pruebas, CI) | Server-Sent Events de `GET /api/eventos?token=…`. La API publica un evento al confirmar cada cambio (`backend/app/eventos.py`). | `fuenteSse()`: `EventSource` con reconexión y token renovado |

**Hooks:**

- `frontend/src/hooks/useRealtimeActivities.ts` conecta la fuente que corresponde al modo, agrupa los cambios (`crearSincronizador`) e invalida las consultas de TanStack Query (`consultasAfectadas`). Expone `{ estado, ultimoCambio }`. Se monta una vez en el `Layout`.
- `frontend/src/hooks/useQuarterlyMetrics.ts` reúne las métricas trimestrales que usan Dashboard e Indicadores: KPIs, comparativo, cumplimiento de metas, dimensión líder y coordinaciones sin cobertura. Se recalcula solo cuando la consulta `estadisticas` se invalida.

**Por qué la API sigue calculando las estadísticas.** Los indicadores se consolidan en un único lugar, la API, que está probada contra PA-01…PA-06. Realtime solo avisa que algo cambió. Así el navegador no recalcula totales con datos parciales y los números del dashboard, los informes y los archivos exportados siempre coinciden.

**API del evento (modo local):**

```
event: cambio
data: {"table":"actividades","eventType":"INSERT","id":57,"commit_timestamp":"2026-06-01T15:04:05+00:00"}
```

Además hay un `event: conectado` al abrir y un comentario `: ping` cada 15 s, que evita que los proxies cierren la conexión.

## 4. Verificación

| Requisito | Prueba |
|---|---|
| RT-1, RT-2 (dos usuarios en navegadores distintos) | `specs/acceptance-tests.spec.ts` → «Sincronización en tiempo real» |
| RT-2, RT-3, RT-5 … RT-7 | `frontend/src/hooks/useRealtimeActivities.test.tsx` |
| Suscripción de Supabase (`postgres_changes` por tabla) | `useRealtimeActivities.test.tsx` → `fuenteSupabase` |
| Tablas publicadas en `supabase_realtime` | `ci/test-rls.sql` |
| Publicación de eventos en la API (orden, hilos, autenticación del canal) | `backend/tests/test_auth_roles.py` |
| Realtime del proyecto real | `ci/healthcheck.js` (suscripción `phx_join` a `public.actividades`) |
