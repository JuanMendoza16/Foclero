# AGENTS.md — Reglas del Proyecto Final (Generación T)

## 1. Flujo de Trabajo Obligatorio
Seguir estrictamente el orden del Desarrollo Guiado por la Spec:
`idea.md` → `preguntas.md` / `decisiones.md` / `glosario.md` → `docs/SPEC.md` → `docs/PLAN.md` → `docs/TASKS.md` → Implementación.

- Si surge una ambigüedad durante el plan o el código, **NO inventar reglas**: registrar la pregunta en `docs/preguntas.md`, esperar decisión, actualizar `docs/SPEC.md` y recién después continuar.
- Ciclo por tarea: **Tester → Dev → Revisor (`readonly: true`) → Commit atómico → Actualizar `TASKS.md`**.

## 2. Arquitectura y Estándares
- **Backend en capas:** `Controller` (HTTP y validación de entrada) → `Service` (reglas de negocio e invariantes) → `Repository` (acceso a datos con consultas parametrizadas).
- **Tiempo determinista:** Nunca usar `new Date()` directamente en reglas de negocio; inyectar siempre una interfaz `Clock` (`clock.now()`).
- **Códigos HTTP estrictos:** `401` (sin autenticación / token inválido), `403` (autenticado sin permisos), `409` (conflicto de estado, duplicado o regla de negocio).
- **Principios:** KISS, DRY, YAGNI. Sin datos mock en producción ni almacenamiento de imágenes en disco local.

## 3. Higiene de Repositorio
- **Versionar:** `.env.example`, `docs/`, `AGENTS.md`, `.cursor/rules/`, `package-lock.json` y migraciones de base de datos.
- **Excluir (`.gitignore`):** `.env`, `node_modules/`, `dist/`, archivos temporales.
- **Commits:** Conventional Commits, pequeños y verificables con tests en verde.

## 4. Subagentes Recomendados (`.cursor/agents/`)
- `analista`: refina `SPEC.md` y verifica cobertura de RN.
- `arquitecto`: diseña `PLAN.md` y `TASKS.md` sin inventar reglas de negocio.
- `revisor` (`readonly: true`): audita seguridad, validación de entrada, fallos silenciosos, volumen y permisos (`archivo:línea`). Debe calibrarse con archivos con fallas y archivos sanos.
