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
.github/workflows/ci.yml   # Integración continua
scripts/verificar.mjs      # Verificaciones locales (las usan los hooks)
backend/
  app/
    main.py            # Aplicación FastAPI: CORS, routers, esquema y datos semilla al iniciar
    config.py          # Variables de entorno
    database.py        # Motor, sesión, creación de tablas y RLS en PostgreSQL
    models.py          # Entidades SQLAlchemy
    schemas.py         # Entradas y salidas Pydantic
    errores.py         # Formato uniforme de errores
    periodos.py        # Reglas de trimestre
    seed.py            # Datos semilla (python -m app.seed [--reset])
    routers/           # Capa HTTP: catalogos, actividades, estadisticas (+ informe), metas, filtros
    services/
      actividades.py   # Reglas de registro y cobertura (HU-01, HU-02)
      consolidacion.py # Motor único de cálculo (HU-03, HU-04, HU-05)
  sql/schema_postgres.sql  # DDL opcional para Supabase
  tests/               # pytest: test_pa01…test_pa06, periodos, listado y catálogos
frontend/
  src/
    api/               # client.ts (fetch + ApiError), hooks.ts (TanStack Query), types.ts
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
    lib/               # Formato, periodos, utilidades puras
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
- Los cambios del modelo de datos se reflejan en `backend/sql/schema_postgres.sql`.
