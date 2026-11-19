# Preguntas Abiertas — Definición Previa a SPEC Definitiva

Todas las preguntas iniciales fueron resueltas y registradas en `docs/decisiones.md` e incorporadas en `docs/SPEC.md` v1.0.

1. **[RESUELTA — DEC-01] Nombre del proyecto:** Foclero.
2. **[RESUELTA — DEC-02] Acceso a pizarras:** Ingreso mediante código de invitación por sala.
3. **[RESUELTA — DEC-03] Límite de ideas:** Máximo 5 ideas por persona por pizarra.
4. **[RESUELTA — DEC-04] Vínculos entre ideas:** Un estudiante puede vincular cualquier par de ideas de la pizarra, incluso si ambas pertenecen a otros compañeros.
5. **[RESUELTA — DEC-05] Votación:** Sí se pueden retirar o cambiar votos mientras la pizarra esté activa en fase `VOTACIÓN` (antes de pasar a `CERRADA`).
6. **[RESUELTA — DEC-06] Imágenes:** Máximo 1 imagen por idea (proveedor de storage externo a definir en `docs/PLAN.md`).
7. **[RESUELTA — DEC-07] Equipo:** Proyecto grupal (hasta 5 integrantes).

8. **[ABIERTA — Detectada en revisión T-15] Acceso multi-docente:** ¿Un usuario con rol `DOCENTE` puede ver, cambiar estado o moderar pizarras creadas por otro `DOCENTE`, o solo el `DOCENTE` creador (`board.ownerId === actor.id`) debe poder administrarlas?
