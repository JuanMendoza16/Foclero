# TASKS — Plan de Tareas Atómicas de Foclero

> **Versión:** 1.0  
> **Trazabilidad:** Cubre `RN-01` a `RN-14` (`docs/SPEC.md`) y `HU-01` a `HU-06`.  
> **Modalidad:** Equipo de hasta 5 integrantes (`DEC-07`).  
> **Ciclo obligatorio por tarea (`AGENTS.md`):** `Tester → Dev → Revisor (readonly) → Commit atómico → Actualizar este archivo`.

---

## Guía de Trabajo Grupal (`DEC-07`)

1. **Fase 0 (Base común):** Se completa primero en `main` para desbloquear el trabajo paralelo.
2. **Ramas por tarea:** Cada integrante toma una tarea en una rama `feat/T-XX-nombre-corto` desde `main`.
3. **Paralelización segura:** Las tareas marcadas con el mismo grupo de paralelo pueden ejecutarse al mismo tiempo en ramas distintas sin pisarse.
4. **Criterio de cierre:** Ninguna tarea se marca `[x]` sin tests en verde, revisión del subagente `revisor` y commit con Conventional Commits.

---

## Fase 0 — Higiene de Repositorio, Base del Backend y Migraciones

| Estado | ID | Tarea | RN / HU | Dependencias | Criterio de verificación (Tests / Evidencia) |
| --- | --- | --- | --- | --- | --- |
| [x] | **T-01** | Inicializar repositorio Git, `.gitignore`, `.env.example` y configuración del subagente `revisor` (`readonly: true`) en `.agents/agents/` | — | — | `git status` limpio; `.env` ignorado; `.env.example` documenta todas las variables de `PLAN.md`. |
| [x] | **T-02** | Scaffold de `backend/` (TypeScript, Express, Vitest, Supertest, `pg`, `zod`), `createApp` con inyección de `Clock`, `errorHandler` global y `GET /api/health` | — | T-01 | Test de integración: `GET /api/health` responde `200` y errores de dominio mapean a `400/401/403/404/409`. |
| [x] | **T-03** | Migración SQL `001_init.sql` (tablas `users`, `boards`, `board_members`, `ideas`, `idea_links`, `votes`, constraints e índices) + script runner de migraciones | `RN-01`, `RN-06`, `RN-09`, `RN-10`, `RN-13` | T-02 | Migración corre limpia sobre BD vacía y valida `CHECK`/`UNIQUE` constraints. |

---

## Fase 1 — Autenticación y Gestión de Pizarras (Core)

| Estado | ID | Tarea | RN / HU | Dependencias | Criterio de verificación (Tests / Evidencia) |
| --- | --- | --- | --- | --- | --- |
| [x] | **T-04** | Autenticación JWT: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` y middleware `auth` + `requireRole` | `RN-04`, `RN-05` | T-03 | Tests: registro/login OK, email duplicado `409`, sin token o token inválido `401`, rol insuficiente `403`. |
| [x] | **T-05** | Pizarras: `POST /api/boards`, `GET /api/boards`, `GET /api/boards/:boardId` y `POST /api/boards/join` con `inviteCode` único y validación de `closesAt > clock.now()` | `RN-02`, `RN-04`, `RN-05`, `RN-06` / `HU-01`, `HU-02` | T-04 | Tests con `FakeClock`: crear con `closesAt <= now` → `409`; `ESTUDIANTE` creando → `403`; acceder sin unirse → `403`; código inexistente → `404`; join exitoso → `200`. |
| [x] | **T-06** | Máquina de estados de pizarra: `PATCH /api/boards/:boardId/status` (`ABIERTA → VOTACIÓN → CERRADA`) | `RN-01`, `RN-04`, `RN-05` / `HU-05` | T-05 | Tests unitarios e integración: transiciones válidas `200`; retrocesos o saltos (`ABIERTA → CERRADA`, `CERRADA → ABIERTA`) → `409`; `ESTUDIANTE` → `403`. |

---

## Fase 2 — Ideas, Imágenes, Vínculos y Votación (Paralelizable en 3 frentes)

> Una vez cerrada la Fase 1, **Frente A (T-07 + T-08)**, **Frente B (T-09)** y **Frente C (T-10)** pueden distribuirse entre distintos integrantes en paralelo (T-09 y T-10 solo requieren poder crear ideas en test o se integran tras T-07).

| Estado | ID | Tarea | RN / HU | Dependencias | Criterio de verificación (Tests / Evidencia) |
| --- | --- | --- | --- | --- | --- |
| [x] | **T-07** | Ideas CRUD + propiedad + límite + fase/reloj + destacar: `POST/PATCH/DELETE /api/boards/:boardId/ideas` y `PATCH .../feature` | `RN-02`, `RN-03`, `RN-05`, `RN-06`, `RN-07`, `RN-08` / `HU-03` | T-06 | Tests con `FakeClock`: 6.ª idea → `409`; editar/borrar idea ajena como `ESTUDIANTE` → `403`; `DOCENTE` borra/destaca cualquier idea → `204`/`200`; mutar en `VOTACIÓN`/`CERRADA` o con `now >= closesAt` → `409`. |
| [x] | **T-08** | Adjuntos de imagen: validador MIME + magic bytes + máx. 2 MB, interfaz `ImageStorage` + implementación `SupabaseImageStorage`, integración en crear/editar/borrar idea (máx. 1 imagen) | `RN-14` / `HU-03` | T-07 | Tests unitarios e integración con `InMemoryImageStorage`: PNG/JPEG/WEBP ≤ 2 MB → `201`; MIME inválido o archivo > 2 MB → rechazo; reemplazar/borrar idea limpia imagen previa; cero escritura en disco local. |
| [x] | **T-09** | Vínculos semánticos + integridad de grafo: `POST/DELETE /api/boards/:boardId/links` y detección de ciclos en `DEPENDE_DE` (`domain/graph.ts`) | `RN-02`, `RN-03`, `RN-06`, `RN-09`, `RN-10`, `RN-11` / `HU-04` | T-07 | Tests unitarios e integración: vincular ideas ajenas de misma pizarra → `201`; pizarras distintas → `409`; auto-vínculo → `409`; duplicado → `409`; ciclo directo/indirecto en `DEPENDE_DE` → `409`; fuera de `ABIERTA` o vencida → `409`. |
| [x] | **T-10** | Sistema de votación y concurrencia: `POST/DELETE /api/boards/:boardId/ideas/:ideaId/votes` | `RN-04`, `RN-06`, `RN-12`, `RN-13` / `HU-06` | T-07 | Tests: votar/retirar en `ABIERTA` o `CERRADA` → `409`; auto-voto → `403`; doble voto misma idea → `409`; 4.º voto → `409`; retirar 1 voto en `VOTACIÓN` y votar otra idea → `204` + `201`. |

---

## Fase 3 — Frontend React + TypeScript + Vite (Paralelizable con Fase 2 tras T-05)

| Estado | ID | Tarea | RN / HU | Dependencias | Criterio de verificación (Tests / Evidencia) |
| --- | --- | --- | --- | --- | --- |
| [x] | **T-11** | Scaffold de `frontend/` (Vite + React + TS), cliente API con JWT, `AuthContext` y vistas de Login/Registro | `RN-04`, `RN-05` | T-04 | Tests de componentes: login/registro guarda sesión y redirige; `401` limpia sesión y redirige a login. |
| [x] | **T-12** | Dashboard de Pizarras: listar pizarras, crear pizarra (`DOCENTE` con `closesAt`), mostrar/copiar `inviteCode` y formulario "Unirse con código" (`ESTUDIANTE`) | `RN-01`, `RN-02`, `RN-05`, `RN-06` / `HU-01`, `HU-02` | T-05, T-11 | Tests de UI: controles de creación visibles solo para `DOCENTE`; manejo visible de errores `404`/`409`. |
| [x] | **T-13** | Vista de Pizarra — Ideas e Imágenes: crear/editar/eliminar ideas con preview y adjunto de 1 imagen, destacar (`DOCENTE`), indicador de cupo (X/5) y estado/cierre | `RN-02`, `RN-03`, `RN-05`, `RN-07`, `RN-08`, `RN-14` / `HU-03` | T-08, T-12 | Tests de UI: botones de editar/eliminar propios vs ajenos; bloqueos visuales cuando no está `ABIERTA` o venció `closesAt`. |
| [x] | **T-14** | Vista de Pizarra — Vínculos y Votación: panel/grafo de vínculos (`APOYA`, `CONTRADICE`, `DEPENDE_DE`), controles de transición de fase (`DOCENTE`) y emitir/retirar votos con contador (X/3) | `RN-01`, `RN-09`, `RN-10`, `RN-11`, `RN-12`, `RN-13` / `HU-04`, `HU-05`, `HU-06` | T-09, T-10, T-13 | Tests de UI: feedback claro ante ciclo `DEPENDE_DE` (`409`), auto-voto deshabilitado, retiro y reasignación de votos en `VOTACIÓN`. |

---

## Fase 4 — Calibración de Revisor, Integración Final y Despliegue

| Estado | ID | Tarea | RN / HU | Dependencias | Criterio de verificación (Tests / Evidencia) |
| --- | --- | --- | --- | --- | --- |
| [x] | **T-15** | Calibración del subagente `revisor` (`readonly: true`) con un archivo con fallas sembradas y un archivo sano, más auditoría de seguridad/permisos sobre `backend/` | `RN-01`..`RN-14` | T-10 | Reporte de auditoría con citas `archivo:línea` sin hallazgos críticos abiertos. |
| [x] | **T-15b** | Colaboración multi-docente (`DEC-08`): migración `002_board_collaborators.sql`, endpoints `POST/DELETE /api/boards/:boardId/collaborators`, restricción de acceso a `ownerId` + colaboradores y control en UI | `RN-05`, `RN-06` | T-06, T-15 | Tests: otro `DOCENTE` sin acceso → `403`; owner otorga acceso → `201` y colaborador opera (`200`/`204`); colaborador no puede gestionar colaboradores (`403`); revocar acceso vuelve a `403`. |
| [ ] | **T-16** | Despliegue full-stack (Neon + Render + Vercel/Netlify), verificación de CORS, subida real a Supabase Storage y `README.md` con guía de setup local y URLs de producción | `RN-14` | T-14, T-15 | Flujo completo (`HU-01` a `HU-06`) verificado en producción y suite completa de tests en verde. |

---

## Resumen de Cobertura de Reglas de Negocio

- **Ciclo de vida y reloj (`RN-01`..`RN-03`):** T-03, T-05, T-06, T-07, T-09, T-12, T-13, T-14.
- **Auth, roles, membresía y propiedad (`RN-04`..`RN-07`):** T-04, T-05, T-06, T-07, T-10, T-11, T-12, T-13.
- **Límite de ideas (`RN-08`):** T-07, T-13.
- **Integridad de vínculos y DAG (`RN-09`..`RN-11`):** T-03, T-09, T-14.
- **Votación y concurrencia (`RN-12`..`RN-13`):** T-03, T-10, T-14.
- **Validación de imágenes y storage externo (`RN-14`):** T-08, T-13, T-16.
