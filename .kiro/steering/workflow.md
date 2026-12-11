---
inclusion: always
---

# Flujo de trabajo del equipo

## Desarrollo guiado por especificaciones (SDD)

1. Todo cambio funcional parte de la spec: primero se actualiza `requirements.md` (requisito EARS y
   su prueba de aceptación), luego `design.md` si cambia la arquitectura o la API, y por último se
   agrega la tarea en `tasks.md`.
2. Se implementa tarea por tarea, revisando cada cambio contra la spec.
3. No se implementan reglas institucionales sin aprobación: se registran como supuestos pendientes.

## Git

- Rama principal: `main`, siempre en verde (CI aprobado).
- Ramas de trabajo: `feat/<tema>`, `fix/<tema>`, `docs/<tema>`, `test/<tema>`.
- Commits en español, en imperativo y con referencia al requisito cuando aplique.
  Ejemplo: `feat(cobertura): validar programa por coordinación (REQ-2.6)`.
- Integración mediante pull request con al menos una revisión del equipo.

## Definición de terminado (Definition of Done)

Una tarea está terminada cuando:

- [ ] Cumple los criterios de aceptación del requisito que referencia.
- [ ] Tiene pruebas automáticas nuevas o actualizadas y todas pasan.
- [ ] `pytest`, `npm run typecheck`, `npm test` y `npm run build` pasan (`node scripts/verificar.mjs todo`).
- [ ] Los mensajes al usuario están en español y los errores usan el formato uniforme.
- [ ] La documentación (spec, README) refleja el cambio.
- [ ] El CI de GitHub Actions está en verde.

## Verificaciones automáticas

- **Hooks de Kiro** (`.kiro/hooks/verificaciones.json`): al guardar archivos del backend se ejecuta
  `pytest`; al guardar archivos del frontend, la verificación de tipos y Vitest. Solo verifican,
  no modifican archivos ni datos.
- **CI** (`.github/workflows/ci.yml`): en cada push y pull request ejecuta las pruebas del backend
  (SQLite y PostgreSQL 16) y del frontend (tipos, pruebas y compilación).
