---
inclusion: always
---

# Producto: Sistema de Consolidación e Informes Trimestrales de Bienestar al Aprendiz (RETO D)

## Propósito

El área de Bienestar al Aprendiz del SENA debe presentar cada trimestre los resultados de sus
actividades. Hoy la información se consolida a mano desde varias fuentes. Este sistema registra las
actividades y la población impactada, calcula los indicadores automáticamente y genera el informe
trimestral en PDF y Excel con cifras que coinciden con el dashboard.

## Usuarios

- **Equipo de Bienestar (registro):** registra actividades y su cobertura.
- **Coordinación de Bienestar (consulta):** revisa indicadores, dashboard y genera el informe trimestral.
- **Coordinaciones académicas (consulta filtrada):** consultan los resultados de su coordinación.

El acceso es por inicio de sesión (Supabase Auth en producción) con tres roles:

| Rol | Puede |
|---|---|
| `profesional` | Registrar actividades (HU-01) y población impactada (HU-02), consultar el historial. Solo modifica lo que él registró. |
| `coordinador` | Todo lo anterior sobre cualquier actividad (supervisión), dashboard (HU-05), indicadores (HU-04), informes y exportación (HU-03), metas y catálogos. |
| `directivo` | Vista ejecutiva de solo lectura: dashboard, indicadores e informes consolidados con exportación. |

Detalle y requisitos: [`specs/auth-roles.spec.md`](../../specs/auth-roles.spec.md). Los cambios se ven en tiempo real
en las pantallas de todos los usuarios: [`specs/realtime-sync.spec.md`](../../specs/realtime-sync.spec.md).

## Historias de usuario (fuente: enunciado RETO D)

| ID | Historia | Prueba de aceptación |
|---|---|---|
| HU-01 | Registrar actividad (nombre, objetivo, dimensión, fecha, tipo) | PA-01 |
| HU-02 | Registrar población impactada (aprendices, fichas, coordinación, programa) | PA-02 |
| HU-03 | Generar informe trimestral consolidado y exportarlo (PDF y Excel) | PA-03, PA-04 |
| HU-04 | Consultar indicadores por trimestre, dimensión y coordinación | PA-05 |
| HU-05 | Visualizar dashboard con gráficos, ranking y filtros dinámicos | PA-06 |

## Reglas de negocio vigentes

- Trimestres calendario: Q1 ene–mar, Q2 abr–jun, Q3 jul–sep, Q4 oct–dic. El año y el trimestre se
  derivan de la fecha en el servidor.
- Dimensiones: Salud, Cultura, Deporte y Recreación, Liderazgo y Responsabilidad Social,
  Permanencia y Apoyo Socioeconómico. Una dimensión por actividad.
- Solo se registran actividades realizadas: la fecha no puede ser futura ni anterior al año 2000.
- La cobertura se registra en cantidades agregadas (sin datos personales). Los aprendices son
  **participaciones**, no personas únicas.
- Con filtro de coordinación se cuentan las actividades con cobertura en esa coordinación y se suman
  solo sus filas.
- Las metas son trimestrales por dimensión y aplican a toda la institución.
- Dashboard, indicadores e informes usan el mismo motor de consolidación: sus cifras deben coincidir.

## Fuera de alcance actual

Auditoría completa de cambios por usuario (hoy solo se registra quién creó cada actividad), adjuntar
evidencias, cierre o bloqueo de trimestres, conteo de personas únicas. Ninguna de estas reglas se debe implementar sin aprobación institucional.

## Principios

- No inventar reglas institucionales: si algo no está definido, se registra como supuesto pendiente.
- Interfaz sobria (blanco/gris con acento verde institucional), interactiva y en español.
- Las cifras de pantalla y de los archivos exportados deben ser reproducibles y consistentes.
