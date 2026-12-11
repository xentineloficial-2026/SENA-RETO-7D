# Documento de requisitos — RETO D: Consolidación e Informes Trimestrales de Bienestar al Aprendiz

## Introducción

El área de Bienestar al Aprendiz debe reportar cada trimestre las actividades realizadas y la población
impactada. Hoy la consolidación es manual, toma tiempo y produce cifras que no siempre coinciden entre
reportes. El sistema centraliza el registro de actividades y cobertura, calcula los indicadores de gestión
y genera el informe trimestral en PDF y Excel, con un dashboard interactivo para el seguimiento.

**Fuentes:** enunciado "RETO D" (HU-01 a HU-05, PA-01 a PA-06) y documento "Análisis Fase 1 – RETO D SENA"
(vacíos, preguntas y lineamientos Kiro/SDD). Los requisitos usan el formato EARS en español:
*CUANDO* (evento), *SI* (condición no deseada), *MIENTRAS* (estado), *DONDE* (característica opcional)
→ el sistema *DEBERÁ* …

> **Nota de trazabilidad.** Esta especificación se formalizó después de una primera implementación y
> describe el comportamiento verificado por las pruebas automáticas. Los cambios posteriores deben
> empezar por este documento (ver `.kiro/steering/workflow.md`).

## Glosario

| Término | Definición |
|---|---|
| Actividad | Acción de bienestar ya realizada (taller, charla, evento masivo, atención individual, torneo, jornada). |
| Dimensión | Eje de bienestar al que pertenece la actividad. Catálogo: Salud, Cultura, Deporte y Recreación, Liderazgo y Responsabilidad Social, Permanencia y Apoyo Socioeconómico. |
| Cobertura | Población impactada por una actividad en un programa de formación: cantidad de aprendices y de fichas. |
| Participación | Cada aprendiz contado en una actividad. Un aprendiz que asiste a dos actividades suma dos participaciones. |
| Ficha | Grupo de formación del SENA. |
| Coordinación | Coordinación académica a la que pertenecen los programas de formación. |
| Trimestre | Trimestre calendario: Q1 ene–mar, Q2 abr–jun, Q3 jul–sep, Q4 oct–dic. |
| Meta | Cantidad esperada de actividades y de aprendices por dimensión en un trimestre. |
| Motor de consolidación | Conjunto único de funciones que calcula totales, promedios, porcentajes y rankings. |

## Requisitos

### Requisito 1: Registrar actividad (HU-01)

**Historia de usuario:** Como profesional de Bienestar, quiero registrar cada actividad realizada, para
que quede disponible en los indicadores y en el informe trimestral sin consolidarla a mano.

#### Criterios de aceptación

1. CUANDO el usuario envíe una actividad con nombre, objetivo, dimensión, tipo de actividad y fecha válidos,
   el sistema DEBERÁ almacenarla y devolverla con el año y el trimestre derivados de la fecha.
2. SI falta el nombre, el objetivo, la dimensión, el tipo de actividad o la fecha, el sistema DEBERÁ rechazar
   el registro e indicar "Este campo es obligatorio." en cada campo faltante.
3. SI el nombre tiene menos de 5 o más de 150 caracteres, o el objetivo menos de 10 o más de 1.000, el sistema
   DEBERÁ rechazar el registro e indicar la longitud permitida.
4. CUANDO reciba textos con espacios repetidos o al inicio y al final, el sistema DEBERÁ normalizarlos antes
   de validar y almacenar.
5. SI la fecha es posterior al día actual o anterior al 1 de enero de 2000, el sistema DEBERÁ rechazar el
   registro, porque solo se registran actividades realizadas.
6. SI la dimensión o el tipo de actividad no existen o están inactivos, el sistema DEBERÁ rechazar el registro
   con el error en el campo correspondiente.
7. SI ya existe una actividad con el mismo nombre (sin distinguir mayúsculas) en la misma fecha, el sistema
   DEBERÁ rechazar el registro con el código 409.
8. DONDE se informen el responsable o el lugar, el sistema DEBERÁ aceptarlos como opcionales de hasta
   120 caracteres.
9. CUANDO se edite la fecha de una actividad, el sistema DEBERÁ recalcular su año y su trimestre.
10. CUANDO se elimine una actividad, el sistema DEBERÁ eliminar su cobertura y excluirla de indicadores,
    dashboard e informes.
11. MIENTRAS el usuario diligencia el formulario, la interfaz DEBERÁ mostrar el trimestre calculado a partir
    de la fecha, contadores de caracteres y los errores de cada campo.

### Requisito 2: Registrar población impactada (HU-02)

**Historia de usuario:** Como profesional de Bienestar, quiero registrar cuántos aprendices y fichas de cada
programa participaron en una actividad, para medir la cobertura por coordinación y programa.

#### Criterios de aceptación

1. CUANDO se registre una actividad con filas de cobertura (coordinación, programa, aprendices, fichas), el
   sistema DEBERÁ almacenarlas asociadas a la actividad. Una actividad admite hasta 50 filas de varias
   coordinaciones.
2. DONDE la cobertura no esté disponible al registrar la actividad, el sistema DEBERÁ permitir guardarla sin
   cobertura, señalarla como "Pendiente" en el listado y permitir registrar la cobertura después como paso
   complementario.
3. CUANDO se registre o se actualice la cobertura, el sistema DEBERÁ reflejar las nuevas cantidades en los
   totales globales, los indicadores, el dashboard y el informe.
4. SI la cantidad de aprendices no es un entero entre 1 y 100.000, o la de fichas no es un entero entre 1 y
   5.000 (incluye negativos, decimales y texto), el sistema DEBERÁ rechazar la cobertura.
5. SI las fichas superan a los aprendices en una fila, el sistema DEBERÁ rechazarla.
6. SI el programa no pertenece a la coordinación seleccionada, el sistema DEBERÁ rechazar la fila.
7. SI el mismo programa aparece más de una vez en una actividad, el sistema DEBERÁ rechazar la cobertura.
8. El sistema DEBERÁ registrar solo cantidades agregadas, sin solicitar ni almacenar datos personales de
   los aprendices.

### Requisito 3: Generar informe trimestral (HU-03)

**Historia de usuario:** Como coordinador de Bienestar, quiero generar el informe de un trimestre con un
clic, para presentar resultados consolidados sin cálculos manuales.

#### Criterios de aceptación

1. CUANDO el usuario seleccione un año y un trimestre, el sistema DEBERÁ generar el informe con: periodo
   (fechas de inicio y fin), totales (actividades, aprendices, fichas, promedios, programas y coordinaciones
   impactadas, actividades sin cobertura), estadísticas por dimensión, coordinación, programa y tipo de
   actividad, las 5 actividades de mayor impacto, cumplimiento de metas, comparativo con el trimestre
   anterior y el listado cronológico de actividades.
2. El sistema DEBERÁ garantizar que las sumas por dimensión, por coordinación y por programa cuadren con el
   total del informe.
3. DONDE se apliquen filtros opcionales de dimensión, coordinación o tipo de actividad, el sistema DEBERÁ
   consolidar solo los registros que los cumplan e indicar en el informe los filtros aplicados.
4. SI el trimestre no tiene actividades, el sistema DEBERÁ generar el informe con totales en cero, sin error.
5. SI el año está fuera de 2000–2100, el trimestre fuera de 1–4 o un filtro no existe, el sistema DEBERÁ
   rechazar la solicitud con el código 422.
6. CUANDO se registre, edite o elimine una actividad, el sistema DEBERÁ reflejar el cambio en el siguiente
   informe sin pasos manuales.

### Requisito 4: Exportar el informe (HU-03)

**Historia de usuario:** Como coordinador de Bienestar, quiero descargar el informe en PDF y en Excel, para
entregarlo formalmente y reutilizar los datos.

#### Criterios de aceptación

1. CUANDO el usuario exporte a PDF, el sistema DEBERÁ generar un documento tamaño carta con encabezado
   institucional, periodo, alcance, secciones numeradas (resumen, dimensión, coordinación, programa, tipo,
   cumplimiento y actividades), nota metodológica, espacio para firmas y paginación "Página X de Y".
2. CUANDO el usuario exporte a Excel, el sistema DEBERÁ generar un libro `.xlsx` con las hojas Resumen,
   Por dimensión, Por coordinación, Por programa, Por tipo, Actividades y Cobertura detallada, con cantidades
   como números y porcentajes con formato de porcentaje.
3. El sistema DEBERÁ incluir en los archivos exactamente los mismos datos y filtros que muestra la vista previa.
4. El sistema DEBERÁ nombrar los archivos con el periodo, sin tildes ni espacios
   (por ejemplo, `informe-bienestar-2026-Q2.pdf`).
5. SI el periodo no tiene actividades, el sistema DEBERÁ generar archivos válidos que indiquen que no hay
   registros.

### Requisito 5: Consultar indicadores (HU-04)

**Historia de usuario:** Como coordinador de Bienestar, quiero consultar los indicadores por trimestre,
dimensión y coordinación, para evaluar la gestión y tomar decisiones.

#### Criterios de aceptación

1. El sistema DEBERÁ calcular: total de actividades, aprendices y fichas; promedio de aprendices por
   actividad (aprendices ÷ actividades); promedio de aprendices por ficha (aprendices ÷ fichas); participación
   (aprendices del grupo ÷ total × 100); cumplimiento (logrado ÷ meta × 100). Los promedios se redondean a
   2 decimales y los porcentajes a 1.
2. SI el divisor de un indicador es cero, el sistema DEBERÁ mostrar 0 en lugar de un error.
3. CUANDO el usuario consulte los indicadores, el sistema DEBERÁ permitir desglosarlos por trimestre,
   dimensión o coordinación.
4. CUANDO se filtre por coordinación, el sistema DEBERÁ contar solo las actividades con cobertura en esa
   coordinación y sumar solo sus filas, de forma idéntica en indicadores, gráficos, listado e informe.
5. MIENTRAS el filtro de coordinación esté activo, el sistema DEBERÁ mostrar el cumplimiento como no
   disponible y explicar el motivo (las metas son institucionales por dimensión).
6. SI no hay metas registradas para el periodo, el sistema DEBERÁ indicarlo en lugar de calcular el cumplimiento.
7. CUANDO se seleccionen un año y un trimestre, el sistema DEBERÁ mostrar la variación frente al trimestre
   anterior (de Q1 se compara con Q4 del año anterior).

### Requisito 6: Visualizar dashboard (HU-05)

**Historia de usuario:** Como coordinador de Bienestar, quiero un dashboard con gráficos y filtros, para ver
de un vistazo el estado de la gestión.

#### Criterios de aceptación

1. El sistema DEBERÁ mostrar indicadores clave, distribución por dimensión, evolución por trimestre, cobertura
   por coordinación, ranking de las 10 actividades con más aprendices o fichas y actividades por tipo.
2. CUANDO cambie un filtro global (año, trimestre, dimensión, coordinación), el sistema DEBERÁ actualizar
   indicadores, gráficos, ranking y tablas sin recargar la página.
3. CUANDO el usuario haga clic en una barra de dimensión, trimestre o coordinación, el sistema DEBERÁ aplicar
   ese valor como filtro global.
4. MIENTRAS dure la sesión del navegador, el sistema DEBERÁ conservar los filtros globales al cambiar de página
   y permitir limpiarlos con una acción.
5. El sistema DEBERÁ incluir en la evolución trimestral los trimestres sin actividad con valor 0. Con un año
   seleccionado DEBERÁ mostrar sus 4 trimestres.
6. El sistema DEBERÁ ordenar el ranking de mayor a menor según el criterio elegido.
7. CUANDO el usuario pase el cursor sobre una barra, el sistema DEBERÁ mostrar los valores en un tooltip.
8. El sistema DEBERÁ mostrar en el dashboard las mismas cifras que el informe para el mismo periodo y filtros.

### Requisito 7: Consultar el historial de actividades

**Historia de usuario:** Como profesional de Bienestar, quiero buscar y revisar las actividades registradas,
para corregirlas o completar su cobertura.

#### Criterios de aceptación

1. CUANDO el usuario escriba en el buscador, el sistema DEBERÁ filtrar por nombre, objetivo, responsable,
   lugar o programa impactado, sin distinguir mayúsculas.
2. El sistema DEBERÁ aplicar al listado los filtros globales y el filtro por tipo de actividad, y mostrar los
   totales de actividades, aprendices y fichas del resultado.
3. CUANDO el usuario ordene por una columna (fecha, nombre, dimensión, tipo, aprendices, fichas), el sistema
   DEBERÁ ordenar el resultado en el sentido elegido.
4. El sistema DEBERÁ paginar el listado con un máximo de 200 elementos por página.
5. CUANDO el usuario elimine una actividad, el sistema DEBERÁ pedir confirmación antes de hacerlo.

### Requisito 8: Administrar metas y catálogos

**Historia de usuario:** Como coordinador de Bienestar, quiero definir las metas trimestrales y mantener los
catálogos, para que los indicadores de cumplimiento y los formularios estén al día.

#### Criterios de aceptación

1. CUANDO el usuario guarde las metas de un año, el sistema DEBERÁ almacenar por dimensión y trimestre la meta
   de actividades (0–10.000) y de aprendices (0–1.000.000) como enteros.
2. CUANDO el usuario agregue una coordinación (5–120 caracteres) o un programa (5–150 caracteres, nivel de
   formación del catálogo y coordinación existente), el sistema DEBERÁ registrarlo y ofrecerlo en formularios
   y filtros.
3. SI la coordinación o el programa ya existen con el mismo nombre, el sistema DEBERÁ rechazarlos con el
   código 409.
4. El sistema DEBERÁ ofrecer en los selectores de periodo los años con actividades o metas registradas,
   el año actual y el trimestre actual.

## Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-1 Usabilidad | La interfaz DEBERÁ estar en español, con diseño sobrio (blanco y gris con acento verde institucional), estados de carga, vacío y error, y avisos de confirmación. DEBERÁ funcionar sin desplazamiento horizontal desde 390 px de ancho. |
| RNF-2 Consistencia | Dashboard, indicadores, listado e informe DEBERÁN calcularse con el mismo motor de consolidación. |
| RNF-3 Errores | Toda respuesta de error DEBERÁ tener la forma `{detail, errors: {campo: mensaje}}` con mensajes en español. |
| RNF-4 Privacidad | El sistema NO DEBERÁ almacenar datos personales de aprendices. |
| RNF-5 Seguridad | CUANDO se use PostgreSQL/Supabase, el sistema DEBERÁ activar Row Level Security en todas las tablas con políticas por rol. Ningún secreto DEBERÁ versionarse. Todo acceso DEBERÁ requerir sesión y rol (requisitos AR-1…AR-14 de `specs/auth-roles.spec.md`). |
| RNF-9 Tiempo real | CUANDO cambien actividades, cobertura, metas o catálogos, las pantallas abiertas DEBERÁN actualizarse sin recargar (requisitos RT-1…RT-7 de `specs/realtime-sync.spec.md`). |
| RNF-6 Portabilidad | El sistema DEBERÁ funcionar con SQLite (local) y con PostgreSQL/Supabase cambiando solo `DATABASE_URL`. |
| RNF-7 Accesibilidad | Los campos DEBERÁN tener etiqueta; los diálogos DEBERÁN cerrarse con Esc y gestionar el foco; el estado de cumplimiento DEBERÁ mostrarse con icono y texto, no solo con color. |
| RNF-8 Calidad | Cada prueba de aceptación DEBERÁ tener pruebas automáticas, que DEBERÁN ejecutarse en integración continua. |

## Supuestos pendientes de validación institucional

Estas decisiones resuelven vacíos del enunciado. Están implementadas como supuestos y DEBEN confirmarse
con el responsable del RETO D antes de darse por aprobadas.

| Tema | Supuesto adoptado | Estado |
|---|---|---|
| Unidad de conteo | Aprendices = participaciones (no personas únicas). | Pendiente de aprobación |
| Periodos | Trimestres calendario. | Pendiente de aprobación |
| Fechas | Solo actividades realizadas (sin fechas futuras). | Pendiente de aprobación |
| Duplicados | Mismo nombre en la misma fecha = duplicado. | Pendiente de aprobación |
| Metas | Metas institucionales por dimensión y trimestre, sin metas por coordinación. | Pendiente de aprobación |
| Roles y permisos | Tres roles: profesional (registro, modifica solo lo propio), coordinador (supervisión, informes, configuración) y directivo (solo lectura). Ver `specs/auth-roles.spec.md`. | Implementado · pendiente de aprobación |
| Cierre de trimestre | Los trimestres no se bloquean; un cambio posterior altera informes ya generados. | Pendiente de definición |
| Evidencias | No se adjuntan soportes (listas de asistencia, fotos). | Pendiente de definición |

## Matriz de trazabilidad

| Historia | Requisitos | Prueba de aceptación | Pruebas automáticas |
|---|---|---|---|
| HU-01 Registrar actividad | 1.1–1.11, 7.1–7.5 | PA-01 | `backend/tests/test_pa01_registrar_actividad.py`, `test_listado_y_catalogos.py`, `test_periodos.py`, `frontend/src/features/actividades/validacion.test.ts`, `frontend/src/lib/periodos.test.ts` |
| HU-02 Registrar población impactada | 2.1–2.8 | PA-02 | `backend/tests/test_pa02_cobertura.py`, `validacion.test.ts` |
| HU-03 Generar informe trimestral | 3.1–3.6 | PA-03 | `backend/tests/test_pa03_informe_trimestral.py` |
| HU-03 Exportar reporte | 4.1–4.5 | PA-04 | `frontend/src/features/informes/exportar.test.ts` |
| HU-04 Consultar indicadores | 5.1–5.7 | PA-05 | `backend/tests/test_pa05_filtro_coordinacion.py`, `test_pa06_dashboard.py` (cumplimiento) |
| HU-05 Visualizar dashboard | 6.1–6.8, 8.1–8.4 | PA-06 | `backend/tests/test_pa06_dashboard.py`, `test_listado_y_catalogos.py` |
| Acceso por rol | AR-1–AR-14, RNF-5 | Login | `backend/tests/test_auth_roles.py`, `ci/test-rls.sql`, `frontend/src/hooks/useAuth.test.tsx`, `frontend/src/lib/permisos.test.ts`, `specs/acceptance-tests.spec.ts` |
| Tiempo real | RT-1–RT-7, RNF-9 | — | `frontend/src/hooks/useRealtimeActivities.test.tsx`, `specs/acceptance-tests.spec.ts` (dos usuarios) |
| Todas las HU de punta a punta | PA-01–PA-06 | PA-01–PA-06 | `specs/acceptance-tests.spec.ts` (Playwright, navegador real) |
| Transversales | RNF-1–RNF-9 | — | CI (`.github/workflows/ci.yml`), revisión manual de interfaz |
