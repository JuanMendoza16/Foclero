# PLAN — Arquitectura y Diseño Técnico de Foclero

> **Versión:** 1.0  
> **Base normativa:** `docs/SPEC.md` v1.0 (`RN-01` a `RN-14`), `docs/decisiones.md` (`DEC-01` a `DEC-07`), `docs/glosario.md` y `AGENTS.md`.  
> **Alcance:** Arquitectura en capas, modelo de datos PostgreSQL, contratos REST, selección de storage externo, estrategia de testing y despliegue full-stack.

---

## 1. Resumen de Decisiones Técnicas

| Área | Decisión | Motivo principal |
| --- | --- | --- |
| **Estructura del repo** | Monorepo simple (`backend/` + `frontend/`) | Facilita trabajo paralelo en equipo de hasta 5 personas (`DEC-07`) y despliegue independiente. |
| **Backend** | Node.js + Express + TypeScript (`Controller → Service → Repository`) | Cumple la arquitectura en capas exigida en `AGENTS.md`, con separación estricta de responsabilidades. |
| **Base de datos** | PostgreSQL (Neon) + `pg` (`node-postgres`) + migraciones SQL versionadas | Consultas parametrizadas explícitas (`$1, $2...`), control total de constraints y transacciones sin magia de ORM. |
| **Validación de entrada** | `zod` en capa `Controller` / middleware | Contratos tipados y respuestas `400 Bad Request` consistentes antes de llegar a `Service`. |
| **Autenticación** | JWT (`jsonwebtoken`) + hash de contraseñas (`bcryptjs`) | Estándar stateless para `RN-04`; `bcryptjs` evita problemas de compilación nativa en Windows/Render. |
| **Tiempo determinista** | Interfaz `Clock` (`now(): Date`) inyectada por dependencia | Permite testear `RN-02` y `RN-03` con `FakeClock` sin depender de `new Date()`. |
| **Storage de imágenes** | **Supabase Storage** detrás de una interfaz `ImageStorage` (`multer` en memoria) | Ver comparativa en Sección 5. Evita disco local (`RN-14`) y desacopla el proveedor del dominio. |
| **Frontend** | React + TypeScript + Vite | Desarrollo rápido, tipado compartido de contratos y despliegue simple en Vercel/Netlify. |
| **Testing** | Vitest + Supertest (backend) / Vitest + Testing Library (frontend) | Ejecución rápida, TypeScript nativo y pruebas de integración reales con `FakeClock`. |

---

## 2. Arquitectura en Capas

### 2.1 Flujo del Backend

```mermaid
flowchart LR
    R["Routes & Middlewares\n(auth, role, validate, multer)"] --> C["Controllers\n(HTTP <-> DTOs)"]
    C --> S["Services\n(RN-01..RN-14, Clock, Graph)"]
    S --> Repo["Repositories\n(SQL parametrizado + TX)"]
    S --> Img["ImageStorage\n(Supabase Storage / Mock)"]
    Repo --> DB[("PostgreSQL / Neon")]
```

**Reglas estrictas entre capas:**
- **`routes/` y `middlewares/`:** Enrutamiento, extracción/verificación de JWT (`401`), carga en memoria de archivos (`multer.memoryStorage()`).
- **`controllers/`:** Validan forma de entrada con `zod` (`400`), invocan un método del `Service` y devuelven el código HTTP correspondiente. No contienen lógica de negocio ni SQL.
- **`services/`:** Implementan exclusivamente `RN-01` a `RN-14`. Reciben `Clock`, `Repositories` e `ImageStorage` por constructor (inyección de dependencias). Nunca importan `req`/`res` ni ejecutan SQL.
- **`repositories/`:** Ejecutan consultas SQL parametrizadas con `pg` y manejan transacciones. No toman decisiones de autorización ni reglas de dominio.
- **`domain/`:** Define tipos, enums (`Role`, `BoardStatus`, `LinkType`), errores de dominio (`UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `ValidationError`), la interfaz `Clock` y funciones puras (ej. detección de ciclos en `DEPENDE_DE`).

### 2.2 Estructura de Directorios

```text
Proyecto-Final-GT/
├── docs/                        # idea, preguntas, decisiones, glosario, SPEC, PLAN, TASKS
├── backend/
│   ├── migrations/              # 001_init.sql, 002_... (SQL puro versionado)
│   ├── src/
│   │   ├── config/              # env.ts, db.ts, supabase.ts
│   │   ├── domain/              # types.ts, errors.ts, clock.ts, graph.ts
│   │   ├── middlewares/         # auth.ts, errorHandler.ts, validate.ts, upload.ts
│   │   ├── repositories/        # user, board, member, idea, link, vote
│   │   ├── services/            # auth, board, idea, link, vote
│   │   ├── controllers/         # auth, board, idea, link, vote
│   │   ├── routes/              # index.ts + rutas por recurso
│   │   ├── app.ts               # createApp({ db, clock, imageStorage })
│   │   └── server.ts            # entrypoint HTTP
│   └── tests/
│       ├── unit/                # graph, clock, validators, services
│       └── integration/         # auth, boards, ideas, links, votes (Supertest)
├── frontend/
│   └── src/
│       ├── api/                 # cliente HTTP con JWT e interceptor de errores
│       ├── context/             # AuthContext
│       ├── features/            # auth, boards, ideas, links, votes
│       ├── components/          # UI reutilizable
│       └── pages/               # Login, Register, Dashboard, BoardView
├── .env.example
├── .gitignore
└── AGENTS.md
```

> **Inyección para testing (`createApp`):** La app Express se construye mediante una función fábrica `createApp({ db, clock, imageStorage })`. En producción usa `SystemClock` y `SupabaseImageStorage`; en tests de integración inyecta `FakeClock` e `InMemoryImageStorage`.

---

## 3. Esquema de Base de Datos (PostgreSQL)

### 3.1 Diagrama Entidad-Relación

```mermaid
erDiagram
    users ||--o{ boards : "owns (owner_id)"
    users ||--o{ board_members : "joins"
    boards ||--o{ board_members : "has"
    boards ||--o{ ideas : "contains"
    users ||--o{ ideas : "authors"
    boards ||--o{ idea_links : "contains"
    ideas ||--o{ idea_links : "source"
    ideas ||--o{ idea_links : "target"
    boards ||--o{ votes : "scopes"
    ideas ||--o{ votes : "receives"
    users ||--o{ votes : "casts"
```

### 3.2 Tablas y Restricciones

```sql
-- 1. Usuarios
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL CHECK (role IN ('DOCENTE', 'ESTUDIANTE')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Pizarras (RN-01, RN-02, RN-06)
CREATE TABLE boards (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         VARCHAR(160) NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  invite_code   VARCHAR(16) NOT NULL UNIQUE,
  status        VARCHAR(20) NOT NULL DEFAULT 'ABIERTA'
                CHECK (status IN ('ABIERTA', 'VOTACIÓN', 'CERRADA')),
  closes_at     TIMESTAMPTZ NOT NULL,
  owner_id      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Membresía de estudiantes en pizarras (RN-06)
CREATE TABLE board_members (
  board_id      UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (board_id, user_id)
);

-- 4. Ideas (RN-05, RN-07, RN-08, RN-14)
CREATE TABLE ideas (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id        UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  author_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content         TEXT NOT NULL CHECK (char_length(trim(content)) > 0),
  image_url          TEXT NULL,
  image_storage_path TEXT NULL,
  is_featured     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Vínculos semánticos (RN-09, RN-10, RN-11)
CREATE TABLE idea_links (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id      UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  source_id     UUID NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  target_id     UUID NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  type          VARCHAR(20) NOT NULL CHECK (type IN ('APOYA', 'CONTRADICE', 'DEPENDE_DE')),
  created_by    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (source_id <> target_id),
  UNIQUE (source_id, target_id, type)
);

-- 6. Votos (RN-12, RN-13)
CREATE TABLE votes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id      UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  idea_id       UUID NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (idea_id, user_id)
);

-- Índices para consultas frecuentes
CREATE INDEX idx_ideas_board_author ON ideas(board_id, author_id);
CREATE INDEX idx_links_board_type   ON idea_links(board_id, type);
CREATE INDEX idx_votes_board_user   ON votes(board_id, user_id);
```

### 3.3 Integridad y Concurrencia

- **Límite de 5 ideas por participante (`RN-08`):** Al crear una idea, ejecutar dentro de una transacción con lock advisory por `(board_id, author_id)` (`pg_advisory_xact_lock`) antes de contar e insertar.
- **Límite de 3 votos por estudiante (`RN-13`):** Al emitir un voto, ejecutar en transacción con `pg_advisory_xact_lock` por `(board_id, user_id)` antes de contar e insertar; el `UNIQUE (idea_id, user_id)` respalda en BD la prohibición de doble voto.
- **Detección de ciclos en `DEPENDE_DE` (`RN-11`):** Al crear un vínculo `DEPENDE_DE`, tomar lock por `board_id`, cargar las aristas `DEPENDE_DE` de la pizarra y verificar con BFS/DFS si existe camino desde `targetId` hacia `sourceId`. Si existe, abortar y responder `409 Conflict`.

---

## 4. Contratos de Endpoints REST

**Prefijo base:** `/api`  
**Formato uniforme de error:**
```json
{
  "error": {
    "code": "CONFLICT",
    "message": "La pizarra no admite cambios en su estado actual."
  }
}
```

### 4.1 Salud y Autenticación

| Método | Ruta | Acceso | Descripción | Respuestas clave | RN |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Público | Verifica estado del servidor y conexión a BD | `200` | — |
| `POST` | `/api/auth/register` | Público | Registro (`name`, `email`, `password`, `role`) | `201`, `400`, `409` (email duplicado) | `RN-04` |
| `POST` | `/api/auth/login` | Público | Login (`email`, `password`) → devuelve `{ token, user }` | `200`, `400`, `401` | `RN-04` |
| `GET` | `/api/auth/me` | JWT | Devuelve perfil del usuario autenticado | `200`, `401` | `RN-04` |

### 4.2 Pizarras (`Boards`)

| Método | Ruta | Acceso | Descripción | Respuestas clave | RN |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/boards` | `DOCENTE` | Crea pizarra (`title`, `description`, `closesAt`). Genera `inviteCode` único. | `201`, `400`, `401`, `403`, `409` (`closesAt <= now`) | `RN-02`, `RN-04`, `RN-05`, `RN-06` |
| `GET` | `/api/boards` | JWT | Lista pizarras del docente o aquellas donde el estudiante es miembro | `200`, `401` | `RN-04`, `RN-06` |
| `POST` | `/api/boards/join` | `ESTUDIANTE` | Unirse a pizarra mediante `{ inviteCode }` (idempotente si ya es miembro) | `200`, `400`, `401`, `403`, `404` | `RN-04`, `RN-06` |
| `GET` | `/api/boards/:boardId` | `DOCENTE` o Miembro | Detalle de pizarra con ideas, vínculos y conteo/estado de votos | `200`, `401`, `403`, `404` | `RN-04`, `RN-06` |
| `PATCH` | `/api/boards/:boardId/status` | `DOCENTE` (owner o colaborador) | Transiciona estado (`ABIERTA → VOTACIÓN → CERRADA`) | `200`, `400`, `401`, `403`, `404`, `409` | `RN-01`, `RN-04`, `RN-05` |
| `POST` | `/api/boards/:boardId/collaborators` | `DOCENTE` (solo owner) | Otorga acceso de colaborador a otro `DOCENTE` por `{ email }` | `201`, `400`, `401`, `403`, `404`, `409` | `RN-04`, `RN-05`, `RN-06` |
| `DELETE` | `/api/boards/:boardId/collaborators/:userId` | `DOCENTE` (solo owner) | Revoca acceso de colaborador a otro `DOCENTE` | `204`, `400`, `401`, `403`, `404` | `RN-04`, `RN-05`, `RN-06` |

### 4.3 Ideas

| Método | Ruta | Acceso | Descripción | Respuestas clave | RN |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/boards/:boardId/ideas` | `DOCENTE` o Miembro | Crea idea (`multipart/form-data`: `content` + opcional `image`) | `201`, `400`, `401`, `403`, `404`, `409` | `RN-02`, `RN-03`, `RN-06`, `RN-08`, `RN-14` |
| `PATCH` | `/api/boards/:boardId/ideas/:ideaId` | Autor (`ESTUDIANTE`) o `DOCENTE` | Edita texto y/o reemplaza/quita imagen (máx. 1 imagen) | `200`, `400`, `401`, `403`, `404`, `409` | `RN-02`, `RN-03`, `RN-06`, `RN-07`, `RN-14` |
| `DELETE` | `/api/boards/:boardId/ideas/:ideaId` | Autor (`ESTUDIANTE`) o `DOCENTE` | Elimina idea (y su imagen en storage externo si existe) | `204`, `401`, `403`, `404`, `409` | `RN-02`, `RN-03`, `RN-05`, `RN-06`, `RN-07` |
| `PATCH` | `/api/boards/:boardId/ideas/:ideaId/feature` | `DOCENTE` | Alterna `isFeatured` para destacar/quitar destaque de una idea | `200`, `401`, `403`, `404` | `RN-04`, `RN-05` |

### 4.4 Vínculos Semánticos (`IdeaLinks`)

| Método | Ruta | Acceso | Descripción | Respuestas clave | RN |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/boards/:boardId/links` | `DOCENTE` o Miembro | Crea vínculo `{ sourceId, targetId, type }` | `201`, `400`, `401`, `403`, `404`, `409` | `RN-02`, `RN-03`, `RN-06`, `RN-09`, `RN-10`, `RN-11` |
| `DELETE` | `/api/boards/:boardId/links/:linkId` | `DOCENTE` o Miembro | Elimina un vínculo existente de la pizarra | `204`, `401`, `403`, `404`, `409` | `RN-02`, `RN-03`, `RN-06` |

### 4.5 Votos (`Votes`)

| Método | Ruta | Acceso | Descripción | Respuestas clave | RN |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/boards/:boardId/ideas/:ideaId/votes` | `ESTUDIANTE` miembro | Emite un voto sobre una idea ajena en fase `VOTACIÓN` | `201`, `401`, `403`, `404`, `409` | `RN-04`, `RN-06`, `RN-12`, `RN-13` |
| `DELETE` | `/api/boards/:boardId/ideas/:ideaId/votes` | `ESTUDIANTE` miembro | Retira su voto existente en fase `VOTACIÓN` para liberar cupo | `204`, `401`, `403`, `404`, `409` | `RN-04`, `RN-06`, `RN-12`, `RN-13` |

---

## 5. Elección de Storage Externo (`DEC-06` / `RN-14`)

| Criterio | Supabase Storage (Elegido) | Cloudinary |
| --- | --- | --- |
| **Subida desde backend** | `@supabase/supabase-js` sube directamente `Buffer` (`multer.memoryStorage()`) al bucket sin tocar disco local. | `upload_stream` directo desde `Buffer`. |
| **Control de buckets y URLs** | Bucket dedicado (`foclero-ideas`) con `SUPABASE_SERVICE_ROLE_KEY` solo en backend y URLs públicas/firmadas limpias. | URLs públicas con CDN y transformaciones automáticas. |
| **Ecosistema** | Permite centralizar storage (y opcionalmente servicios futuros) bajo un único panel de Supabase con SDK TypeScript oficial. | Servicio separado especializado en media. |
| **Desacoplamiento** | Envuelto en interfaz `ImageStorage` (`upload(buffer, mime, fileName)` / `delete(storagePath)`). | Igual si se abstrae. |

**Decisión:** Usar **Supabase Storage** detrás de la interfaz `ImageStorage`.  
**Validación en backend (`RN-14`):**
1. Límite de tamaño en `multer`: `2 * 1024 * 1024` bytes (`2 MB`). Excederlo responde `400 Bad Request` (mapeado consistentemente en el `errorHandler`, documentado en tests).
2. Validación de MIME permitido (`image/png`, `image/jpeg`, `image/webp`) verificando tanto el header como la firma binaria (*magic bytes*) del `Buffer` para evitar archivos renombrados.
3. Máximo 1 imagen por idea: al subir una nueva imagen en edición, se elimina la anterior (`image_storage_path`) en Supabase Storage.

---

## 6. Estrategia de Testing y Trazabilidad de RN

### 6.1 Niveles de Prueba

1. **Tests unitarios (Vitest):**
   - `graph.test.ts`: detección de ciclos en `DEPENDE_DE` (ciclo directo `A→B→A`, ciclo indirecto `A→B→C→A`, DAG válido con múltiples caminos, tipos `APOYA`/`CONTRADICE` que sí permiten ciclos).
   - `boardStatus.test.ts`: transiciones válidas e inválidas (`RN-01`).
   - `imageValidator.test.ts`: MIME válidos/inválidos, magic bytes falsificados y límite exacto de 2 MB (`RN-14`).
2. **Tests de integración API (Vitest + Supertest + PostgreSQL de test):**
   - Cada suite levanta `createApp({ db, clock: fakeClock, imageStorage: fakeStorage })` y limpia tablas entre casos.
   - Verifican códigos HTTP exactos (`401`, `403`, `404`, `409`) y persistencia real en PostgreSQL.
3. **Tests de frontend (Vitest + Testing Library):**
   - Renderizado condicional por rol (`DOCENTE` vs `ESTUDIANTE`) y por estado de pizarra (`ABIERTA`, `VOTACIÓN`, `CERRADA`).

### 6.2 Matriz de Trazabilidad (`RN-01` a `RN-14`)

| RN | Capa principal | Verificación automatizada |
| --- | --- | --- |
| `RN-01` | `BoardService` + `CHECK` BD | Unit + Integration (`409` en transiciones inválidas) |
| `RN-02` | `BoardService` / `IdeaService` / `LinkService` + `Clock` | Integration con `FakeClock` avanzando `>= closesAt` (`409`) |
| `RN-03` | `IdeaService` / `LinkService` + `Clock` | Integration mutando en `VOTACIÓN`/`CERRADA` o vencida (`409`) |
| `RN-04` | `auth` middleware | Integration sin token / token inválido / expirado (`401`) |
| `RN-05` | `requireRole` / `Service` | Integration `ESTUDIANTE` intentando acciones de `DOCENTE` (`403`) |
| `RN-06` | `BoardService` + `board_members` | Integration acceso sin membresía (`403`) y código inexistente (`404`) |
| `RN-07` | `IdeaService` | Integration `ESTUDIANTE` editando/eliminando idea ajena (`403`) |
| `RN-08` | `IdeaService` + TX lock | Integration creando 6.ª idea en misma pizarra (`409`) |
| `RN-09` | `LinkService` + `zod` + `CHECK` BD | Integration tipo inválido (`400`), pizarras distintas (`409`), vínculo entre ideas ajenas (`201`) |
| `RN-10` | `LinkService` + `CHECK`/`UNIQUE` BD | Integration auto-vínculo (`409`) y duplicado (`409`) |
| `RN-11` | `domain/graph.ts` + `LinkService` | Unit + Integration ciclo directo e indirecto en `DEPENDE_DE` (`409`) |
| `RN-12` | `VoteService` | Integration votar/retirar en `ABIERTA` y `CERRADA` (`409`), retirar y reasignar en `VOTACIÓN` (`204`/`201`) |
| `RN-13` | `VoteService` + `UNIQUE` BD + TX lock | Integration 4.º voto (`409`), auto-voto (`403`), doble voto (`409`) |
| `RN-14` | `upload` middleware + `ImageStorage` | Unit + Integration MIME inválido, >2 MB, máx. 1 imagen por idea |

---

## 7. Variables de Entorno y Despliegue

### Variables requeridas (`.env.example`)
- **Backend:** `PORT`, `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`.
- **Frontend:** `VITE_API_URL`.

### Topología de Producción
- **Base de datos:** Neon (PostgreSQL managed) ejecutando `backend/migrations/`.
- **Backend:** Render (Web Service Node.js, build TypeScript → `dist/server.js`).
- **Frontend:** Vercel o Netlify (build estático Vite apuntando a `VITE_API_URL`).

---

## 8. Próximo Paso

Revisar el desglose operativo y la asignación grupal en `docs/TASKS.md`, inicializar el repositorio Git con `.gitignore` y `.env.example`, y comenzar la implementación tarea por tarea siguiendo el ciclo `Tester → Dev → Revisor → Commit`.
