# Registro de Decisiones de Producto — Foclero

> **Estado:** CERRADO (v1.0)
> **Referencia:** Respuestas a `docs/preguntas.md` incorporadas en `docs/SPEC.md` v1.0.

---

| ID | Tema | Decisión | Impacto en SPEC |
| --- | --- | --- | --- |
| **DEC-01** | Nombre del proyecto | La aplicación se llamará **Foclero**. | Identidad del proyecto en `SPEC.md` y `glosario.md`. |
| **DEC-02** | Acceso a pizarras | Los estudiantes se unen a cada pizarra mediante un **código de invitación** único por sala. | Se agrega **RN-06 (Membresía por código de invitación)**: solo participantes unidos a la pizarra (o el docente) pueden ver/interactuar con ella (`403 Forbidden` si no pertenece). |
| **DEC-03** | Límite de ideas | Máximo **5 ideas por persona por pizarra**. | Se agrega **RN-08 (Límite de ideas por participante)**: al intentar crear una 6.ª idea en la misma pizarra, el backend responde `409 Conflict`. |
| **DEC-04** | Vínculos entre ideas | Un estudiante puede crear vínculos entre **cualquier par de ideas** de la misma pizarra, incluso si ambas pertenecen a otros compañeros. | Se explicita en **RN-09 (Tipos y alcance de vínculos)** que no se exige autoría propia sobre `sourceId` ni `targetId`. |
| **DEC-05** | Retiro y cambio de votos | Sí se pueden **retirar o cambiar votos** mientras la pizarra esté activa en fase `VOTACIÓN` (antes de pasar a `CERRADA`). | Se actualiza **RN-12 (Ventana de votación)** y **RN-13 (Límite y no auto-voto)** para contemplar emisión y retiro de votos activos (máximo 3 activos simultáneos). |
| **DEC-06** | Imágenes por idea | Máximo **1 imagen por idea** (MIME permitido y máx. 2 MB en storage externo). El proveedor concreto (Cloudinary o Supabase Storage) se definirá en `docs/PLAN.md`. | Se explicita el límite de 1 imagen por idea en **RN-14 (Validación de adjuntos)**. |
| **DEC-07** | Modalidad de equipo | Proyecto **grupal** (hasta 5 integrantes). | A considerar en la división de tareas de `docs/TASKS.md` y flujo de ramas/PRs en Git. |
| **DEC-08** | Acceso multi-docente | Otro `DOCENTE` puede administrar y moderar una pizarra creada por otro `DOCENTE` **únicamente si el creador (`ownerId`) le concede acceso explícito**. | Se actualiza **RN-05** y **RN-06** en `docs/SPEC.md` v1.1: solo el docente creador o un docente autorizado como colaborador puede operar sobre esa pizarra (`403 Forbidden` si no tiene acceso); solo el creador puede otorgar o revocar ese acceso. |
