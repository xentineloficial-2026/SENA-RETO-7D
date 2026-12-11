# Guía del proyecto RETO D · Bienestar al Aprendiz

Arquitectura, metodología y tecnologías del sistema, en una página. El detalle técnico (instalación, pruebas,
API) está en el [README](../README.md).

**Versión publicada:** https://bienestar-aprendiz-gn6a.onrender.com

## Resumen

Bienestar al Aprendiz es la aplicación web del RETO D (SENA, Grupo 7). Reemplaza la consolidación manual del
informe trimestral:

- el equipo registra actividades y aprendices impactados;
- el sistema calcula los indicadores, dibuja el dashboard y exporta el informe en PDF y Excel.

| Usuario | Qué hace en el sistema |
|---|---|
| Profesional de Bienestar | Registra actividades (HU-01) y población impactada (HU-02); consulta el historial |
| Coordinador de Bienestar | Dashboard (HU-05), indicadores (HU-04), informes y exportación (HU-03); supervisa actividades y define metas |
| Directivo | Consulta indicadores e informes consolidados, solo lectura |

## Arquitectura

La versión publicada es un solo servicio web en Render. Una misma imagen Docker contiene la API FastAPI y la
interfaz React compilada, y los datos se guardan en PostgreSQL.

```mermaid
flowchart LR
    subgraph NAV["Navegador"]
        UI["Interfaz React<br/>pantallas, menú y botones según el rol"]
        HK["Hooks<br/>useAuth · useRealtimeActivities · useQuarterlyMetrics"]
    end
    subgraph RENDER["Render · servicio web (Docker)"]
        SEG["Seguridad<br/>token válido y permiso del rol"]
        MOT["Motor de consolidación<br/>indicadores, dashboard e informe"]
        EVT["Eventos en vivo (SSE)"]
    end
    DB[("PostgreSQL 16<br/>Render, sin acceso público")]
    GH["GitHub<br/>código, CI de 7 jobs, render.yaml"]

    UI -- "HTTPS" --> SEG
    SEG --> MOT
    MOT -- "SQL" --> DB
    EVT -- "avisos" --> HK
    GH -- "despliega si el CI está en verde" --> RENDER
```

**Cómo llega un cambio a las pantallas de los demás:**

1. Un profesional registra una actividad.
2. La API valida su token y su permiso, y la guarda en PostgreSQL.
3. La API avisa a los navegadores conectados por Server-Sent Events.
4. `useRealtimeActivities` marca como desactualizadas solo las consultas afectadas.
5. Dashboard, indicadores y listados se redibujan sin recargar la página.

**Decisiones clave:**

- **Un único motor de cálculo.** Dashboard, indicadores e informe salen de `consolidacion.py`. La pantalla, el
  PDF y el Excel siempre coinciden.
- **El rol es un dato del servidor.** Se lee de la tabla de perfiles en cada petición, nunca del token ni del
  navegador.
- **Una sola dirección.** La API sirve también la interfaz: no hay que configurar CORS ni dominios aparte.
- **Alternativa con Supabase.** El mismo código funciona con Supabase Auth, Realtime y Row Level Security
  (organización Apex). Los scripts están en `sql/` y `ci/`.

## Metodología

El proyecto sigue *Spec-Driven Development* (SDD) con Kiro: todo cambio empieza por la especificación y termina
con pruebas automáticas que la verifican.

1. **Requisitos.** Las historias HU-01 a HU-05 se escriben como requisitos EARS («CUANDO…, el sistema DEBERÁ…»)
   en `.kiro/specs/reto-d-bienestar/requirements.md`.
2. **Diseño.** `design.md` fija la arquitectura, el modelo de datos, los contratos de la API y las decisiones.
3. **Tareas.** `tasks.md` divide el trabajo en fases; cada tarea cita sus requisitos y sus pruebas.
4. **Implementación.** Se programa siguiendo las reglas de `.kiro/steering/` (producto, tecnología, estructura y
   flujo de trabajo).
5. **Verificación.** Las pruebas de aceptación PA-01 a PA-06 corren solas en tres momentos:
   - con los hooks de Kiro, al guardar;
   - en GitHub Actions, en cada cambio;
   - antes de publicar: Render solo despliega con todo en verde.

| Práctica | Cómo se aplica |
|---|---|
| Requisitos EARS | Cada requisito es una frase verificable con condición y respuesta del sistema |
| Trazabilidad | Matriz HU → requisito → prueba de aceptación → archivo de prueba |
| Definición de Terminado | Pruebas, tipos y compilación en verde, y documentación al día |
| Integración continua | GitHub Actions ejecuta 7 jobs en cada push a `main` y en cada pull request |
| Despliegue continuo | Render publica `main` automáticamente cuando el CI termina en verde |
| Infraestructura como código | `render.yaml` (servidores), `Dockerfile` (imagen) y `sql/` (base de datos) en el repositorio |
| Flujo Git | Ramas `feat/*` y pull request hacia `main` |

## Tecnologías

| Capa | Tecnología | Para qué se usa |
|---|---|---|
| Interfaz | React 19, TypeScript (estricto), Vite 8 | Pantallas, tipos que evitan errores, compilación rápida |
| Estilos | Tailwind CSS 4 | Diseño institucional sobrio y adaptable al celular |
| Datos en la interfaz | TanStack Query 5 | Caché de consultas y recarga automática cuando algo cambia |
| Gráficos | Recharts | Barras y series del dashboard y de los indicadores |
| Exportación | jsPDF + jspdf-autotable, write-excel-file | Informe trimestral en PDF y Excel desde el navegador |
| API | FastAPI, Pydantic v2 (Python 3.13) | Rutas HTTP, validación y documentación Swagger |
| Acceso a datos | SQLAlchemy 2, psycopg 3 | Modelo de datos y conexión con PostgreSQL |
| Autenticación | PyJWT, scrypt; Supabase Auth como alternativa | Tokens de sesión firmados y contraseñas cifradas |
| Tiempo real | Server-Sent Events; Supabase Realtime como alternativa | Actualizar pantallas sin recargar |
| Base de datos | PostgreSQL 16 (Render); SQLite en desarrollo | Actividades, cobertura, metas y usuarios |
| Pruebas | pytest, Vitest + Testing Library, Playwright, node:test | API, interfaz, navegador real y scripts |
| Entrega | GitHub Actions, Docker, Render Blueprint | Integración continua, imagen de producción y servidores |
| Metodología | Kiro (specs, steering, hooks) | Especificación y verificación automática |

## Seguridad y roles

La regla de acceso se aplica en tres capas independientes; saltarse una no da acceso.

| Capa | Control |
|---|---|
| Interfaz | Menú, rutas y botones solo si el rol tiene el permiso |
| API | Cada endpoint exige sesión (401) y el permiso del rol (403); el rol se lee de la base |
| Base de datos | En Render no tiene acceso desde internet; en Supabase, políticas Row Level Security por rol |

| Permiso | Profesional | Coordinador | Directivo |
|---|:-:|:-:|:-:|
| Registrar actividades y cobertura | Sí | Sí | No |
| Editar o eliminar actividades | Solo las propias | Todas | No |
| Dashboard e indicadores | No | Sí | Sí |
| Informes y exportación PDF / Excel | No | Sí | Sí |
| Metas y catálogos | No | Sí | No |

**Otras medidas:**

- Las contraseñas se guardan con scrypt.
- Tras 5 intentos fallidos, la cuenta se bloquea 5 minutos.
- Las sesiones duran 8 horas.
- Render genera el secreto que firma los tokens.
- El token del canal en vivo no queda en los registros.

## Calidad

| Suite | Herramienta | Pruebas | Qué verifica |
|---|---|---|---|
| API | pytest | 113 | PA-01 a PA-06, roles y permisos, propiedad, tokens, esquema SQL, despliegue |
| Interfaz | Vitest + Testing Library | 57 | Hooks de sesión, tiempo real y métricas; validaciones; PDF y Excel reales |
| Navegador real | Playwright | 14 | Login, roles, PA-01 a PA-06, descargas y dos usuarios sincronizados en vivo |
| Scripts | node:test | 12 | Healthcheck y despliegue de Supabase simulados |
| Seguridad de datos | SQL | 1 script | Políticas RLS de cada rol, del anónimo y de usuarios sin rol |

## Despliegue

| Recurso en Render (workspace «Proyectos») | Configuración |
|---|---|
| Servicio web `bienestar-aprendiz-gn6a` | Docker, plan gratuito, Virginia (EE. UU.), salud en `/api/health` |
| Base de datos `bienestar-db-gn6a` | PostgreSQL 16, plan gratuito, sin acceso desde internet |
| Blueprint `bienestar-aprendiz` | Lee `render.yaml` de `main` y aplica los cambios de infraestructura |

| Usuario de prueba | Correo | Contraseña |
|---|---|---|
| Profesional de Bienestar | `profesional.demo@example.com` | `Bienestar2026!` |
| Coordinador de Bienestar | `coordinador.demo@example.com` | `Bienestar2026!` |
| Directivo | `directivo.demo@example.com` | `Bienestar2026!` |

**Límites del plan gratuito:**

- El servicio se apaga tras 15 minutos sin visitas; la primera visita después tarda cerca de un minuto.
- La base de datos vence el 10 de enero de 2027: antes de esa fecha hay que pasarla a un plan de pago en Render.

## Glosario

| Término | Significado |
|---|---|
| HU | Historia de usuario: una necesidad contada en una frase (HU-01 a HU-05) |
| PA | Prueba de aceptación: escenario que demuestra que una HU está terminada (PA-01 a PA-06) |
| EARS | Formato de requisitos con condición y respuesta: «CUANDO…, el sistema DEBERÁ…» |
| SDD | Spec-Driven Development: primero la especificación, luego el código y las pruebas |
| RBAC | Control de acceso basado en roles |
| RLS | Row Level Security: la base decide qué filas ve o cambia cada usuario |
| JWT | Token firmado que prueba quién inició sesión |
| SSE | Server-Sent Events: canal por el que la API avisa al navegador que algo cambió |
| CI / CD | Integración y despliegue continuos |
| Blueprint | Archivo `render.yaml` que describe los servidores de Render como código |
