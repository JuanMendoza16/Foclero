# Glosario de Dominio — Foclero

Términos oficiales del dominio de **Foclero**. Usar estos nombres de forma consistente en `SPEC.md`, `PLAN.md`, `TASKS.md`, código y pruebas.

---

- **Foclero:** Aplicación web full-stack de pizarra colaborativa de ideas orientada a sesiones de estudio y brainstorming entre docentes y estudiantes.
- **Pizarra (`Board`):** Espacio colaborativo de una sesión de estudio. Tiene título, descripción, código de invitación único, fecha/hora de cierre (`closesAt`) y un estado de ciclo de vida (`ABIERTA`, `VOTACIÓN`, `CERRADA`).
- **Código de invitación (`inviteCode`):** Identificador único generado por pizarra que permite a un estudiante unirse a la sala y participar en ella.
- **Participante / Miembro:** Estudiante autenticado que se unió a una pizarra mediante su código de invitación.
- **Docente (`DOCENTE`):** Rol con permisos de administración y moderación: crea pizarras, gestiona sus transiciones de estado, destaca ideas y puede moderar/eliminar cualquier idea.
- **Estudiante (`ESTUDIANTE`):** Rol participante: se une a pizarras con código de invitación, crea/edita/elimina sus propias ideas (máximo 5 por pizarra), crea vínculos entre ideas de la pizarra y emite/retira votos durante la fase `VOTACIÓN`.
- **Idea (`Idea`):** Unidad de contenido publicada en una pizarra. Contiene texto y opcionalmente hasta **1 imagen** adjunta almacenada en storage externo.
- **Vínculo semántico (`IdeaLink`):** Relación dirigida entre dos ideas distintas de la misma pizarra (`sourceId → targetId`) con un tipo del conjunto `{ APOYA, CONTRADICE, DEPENDE_DE }`.
  - **`APOYA`:** La idea origen respalda o refuerza la idea destino.
  - **`CONTRADICE`:** La idea origen se opone o refuta la idea destino.
  - **`DEPENDE_DE`:** La idea origen requiere o depende de la idea destino; el subgrafo formado por estos vínculos debe ser acíclico (DAG).
- **Voto (`Vote`):** Respaldo emitido por un estudiante sobre una idea ajena durante la fase `VOTACIÓN`. Cada estudiante puede mantener hasta 3 votos activos por pizarra y puede retirarlos o reasignarlos mientras la pizarra siga en `VOTACIÓN`.
- **Reloj (`Clock`):** Interfaz inyectable (`clock.now()`) que provee el tiempo actual de forma determinista para evaluar reglas temporales (como `closesAt`) sin depender directamente de `new Date()`.
