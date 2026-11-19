# Handoff — Cómo continuar este proyecto en un nuevo chat

## Contexto Actual
Este proyecto es **Foclero**, el **Proyecto Final grupal de Generación T (Módulo 5)**: una **Pizarra Colaborativa de Ideas por Sesiones de Estudio** diseñada para cumplir al 100% con todas las rúbricas del curso (Desarrollo Guiado por la Spec, arquitectura en capas, roles `401`/`403`, `Clock` inyectable, integridad de grafo, testing automatizado y deploy full-stack).

## Fase Completada (Especificación Cerrada)
- `docs/idea.md` — Visión general, roles, funcionalidades y stack.
- `docs/preguntas.md` — 7 preguntas iniciales cerradas.
- `docs/decisiones.md` — Decisiones `DEC-01` a `DEC-07` documentadas.
- `docs/glosario.md` — Glosario oficial del dominio de Foclero.
- `docs/SPEC.md` — **Versión 1.0 DEFINITIVA** con 14 Reglas de Negocio (`RN-01` a `RN-14`) y 6 Historias de Usuario (`HU-01` a `HU-06`).
- `AGENTS.md` — Reglas de trabajo, arquitectura y subagentes.

## Próximos Pasos Exactos
1. Generar `docs/PLAN.md` (arquitectura en capas, esquema de BD PostgreSQL, contratos de endpoints REST, elección de storage externo Cloudinary vs Supabase Storage y estrategia de testing).
2. Generar `docs/TASKS.md` (tareas atómicas trazables a `RN-01`..`RN-14`, organizables para trabajo grupal).
3. Configurar el subagente revisor (`readonly: true`) y la higiene del repositorio Git (`.gitignore`, `.env.example`).
4. Implementar tarea por tarea con el ciclo `Tester → Dev → Revisor → Commit`.

## Prompt sugerido para iniciar el próximo chat
> "Vamos a continuar **Foclero** en `Proyecto-Final-GT`. Lee `HANDOFF.md`, `AGENTS.md`, `docs/SPEC.md`, `docs/decisiones.md` y `docs/glosario.md`. Genera `docs/PLAN.md` y `docs/TASKS.md` trazables a las RN-01 a RN-14 para empezar a desarrollar."
