# SPEC — Foclero (Pizarra Colaborativa de Ideas)

> **Versión:** 1.1 (DEFINITIVA)
> **Estado:** APROBADA (decisiones registradas en `docs/decisiones.md`; términos definidos en `docs/glosario.md`).
> **Fuente de verdad:** Ningún agente ni desarrollador debe inventar reglas fuera de este documento. Ante cualquier ambigüedad futura, registrar la pregunta en `docs/preguntas.md` antes de implementar.

---

## 1. Reglas de Negocio (RN)

### Ciclo de Vida y Tiempo (Reloj propio — `Clock`)
- **RN-01 (Estados de pizarra):** Una pizarra solo puede estar en uno de tres estados: `ABIERTA`, `VOTACIÓN` o `CERRADA`. Las transiciones válidas son `ABIERTA → VOTACIÓN → CERRADA` (unidireccionales). Cualquier transición inválida responde `409 Conflict`.
- **RN-02 (Cierre automático por horario):** Toda pizarra tiene un `closesAt` obligatorio (estrictamente posterior a `clock.now()` al crearse). Si `clock.now() >= closesAt`, el sistema rechaza la creación, edición o eliminación de ideas y vínculos con `409 Conflict`.
- **RN-03 (Edición restringida por fase):** Solo se pueden crear, editar o eliminar ideas y vínculos cuando la pizarra está en estado `ABIERTA` y no venció `closesAt` (`clock.now() < closesAt`). Fuera de esa condición responde `409 Conflict`.

### Roles, Autenticación, Membresía y Autorización
- **RN-04 (Autenticación):** Todo endpoint protegido sin token JWT válido responde `401 Unauthorized`.
- **RN-05 (Autorización por rol y colaboración docente):** Solo usuarios con rol `DOCENTE` pueden crear pizarras, cambiar su estado, destacar ideas o eliminar ideas ajenas. Sobre una pizarra existente, solo el `DOCENTE` creador (`ownerId`) o un `DOCENTE` al que el creador le haya otorgado acceso explícito de colaborador puede verla, cambiar su estado, destacar ideas o eliminar ideas ajenas; únicamente el `DOCENTE` creador puede otorgar o revocar acceso a otros docentes. Si un `ESTUDIANTE` o un `DOCENTE` sin acceso intenta estas acciones, el backend responde `403 Forbidden`.
- **RN-06 (Membresía por código de invitación):** Toda pizarra tiene un `inviteCode` único. Un `ESTUDIANTE` solo puede ver e interactuar con una pizarra a la que se haya unido previamente mediante su `inviteCode` (y un `DOCENTE` solo si es el creador o colaborador autorizado por el creador). Intentar acceder o operar sobre una pizarra sin permiso responde `403 Forbidden`; unirse con un código inexistente responde `404 Not Found`.
- **RN-07 (Propiedad de ideas):** Un `ESTUDIANTE` solo puede editar o eliminar ideas donde `idea.authorId === currentUser.id`. Intentar modificar o eliminar una idea ajena responde `403 Forbidden`.

### Ideas y Límites
- **RN-08 (Límite de ideas por participante):** Cada participante puede tener como máximo **5 ideas** activas por pizarra. Intentar crear una idea adicional cuando ya alcanzó el límite responde `409 Conflict`.

### Integridad de Vínculos (Grafo de Ideas)
- **RN-09 (Tipos y alcance de vínculos):** Los vínculos entre ideas deben pertenecer al conjunto `{ APOYA, CONTRADICE, DEPENDE_DE }`. Ambas ideas (`sourceId` y `targetId`) deben pertenecer a la misma pizarra. Cualquier miembro de la pizarra puede vincular dos ideas cualesquiera de esa pizarra, incluso si ambas fueron creadas por otros compañeros.
- **RN-10 (Sin auto-vínculos ni duplicados):** No se permite vincular una idea consigo misma (`sourceId !== targetId`) ni crear dos vínculos idénticos `(sourceId, targetId, type)`. En ambos casos el backend responde `409 Conflict`.
- **RN-11 (Detección de ciclos en dependencias):** Para vínculos de tipo `DEPENDE_DE`, el backend debe verificar que el nuevo arco no genere un ciclo en el grafo dirigido; si lo genera, rechaza la operación con `409 Conflict`.

### Votación y Concurrencia
- **RN-12 (Ventana de votación y retiro/cambio):** Solo se pueden emitir o retirar votos cuando la pizarra está en estado `VOTACIÓN`. Mientras la pizarra permanezca en `VOTACIÓN` (antes de pasar a `CERRADA`), el estudiante puede retirar un voto existente para liberar cupo y votar otra idea. Intentar emitir o retirar votos en `ABIERTA` o `CERRADA` responde `409 Conflict`.
- **RN-13 (Límite y no auto-voto):** Cada `ESTUDIANTE` dispone de un máximo de **3 votos activos** por pizarra (`409 Conflict` si intenta emitir un 4.º voto sin retirar uno previo), no puede votar su propia idea (`403 Forbidden`) ni votar dos veces la misma idea (`409 Conflict`, respaldado por constraint único en BD).

### Validación de Imágenes
- **RN-14 (Validación de adjuntos):** Cada idea admite como máximo **1 imagen** adjunta. Las imágenes se validan en backend por tipo MIME permitido (`image/png`, `image/jpeg`, `image/webp`) y tamaño máximo (`2 MB`), almacenándose en storage externo (nunca en disco local).

---

## 2. Historias de Usuario

- **HU-01:** Como `DOCENTE`, quiero crear una pizarra con fecha de cierre y código de invitación para organizar una sesión de brainstorming con mis estudiantes.
- **HU-02:** Como `ESTUDIANTE`, quiero unirme a una pizarra usando su código de invitación para acceder a la sesión de estudio.
- **HU-03:** Como `ESTUDIANTE`, quiero publicar hasta 5 ideas con texto y opcionalmente 1 imagen en una pizarra abierta para compartir propuestas con el grupo.
- **HU-04:** Como `ESTUDIANTE`, quiero vincular cualquier par de ideas de la pizarra con relaciones (`APOYA`, `CONTRADICE`, `DEPENDE_DE`) para estructurar el debate visualmente.
- **HU-05:** Como `DOCENTE`, quiero pasar la pizarra a fase `VOTACIÓN` y luego a `CERRADA` para priorizar las mejores ideas de forma ordenada.
- **HU-06:** Como `ESTUDIANTE`, quiero emitir, retirar o cambiar hasta 3 votos sobre ideas de mis compañeros durante la fase `VOTACIÓN` para elegir las propuestas ganadoras.
