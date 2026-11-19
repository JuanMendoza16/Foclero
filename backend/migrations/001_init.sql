CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL CHECK (role IN ('DOCENTE', 'ESTUDIANTE')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE board_members (
  board_id      UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (board_id, user_id)
);

CREATE TABLE ideas (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id           UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  author_id          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  content            TEXT NOT NULL CHECK (char_length(trim(content)) > 0),
  image_url          TEXT NULL,
  image_storage_path TEXT NULL,
  is_featured        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE votes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id      UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  idea_id       UUID NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (idea_id, user_id)
);

CREATE INDEX idx_ideas_board_author ON ideas(board_id, author_id);
CREATE INDEX idx_links_board_type   ON idea_links(board_id, type);
CREATE INDEX idx_votes_board_user   ON votes(board_id, user_id);
