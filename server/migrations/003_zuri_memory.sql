-- ZURI long-term memory: short facts the user agreed to save (or typed themselves). Private per user.
CREATE TABLE zuri_memories (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content    TEXT NOT NULL,
  sensitive  BOOLEAN NOT NULL DEFAULT FALSE,
  source     TEXT NOT NULL DEFAULT 'zuri' CHECK (source IN ('zuri','user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX zuri_memories_user_idx ON zuri_memories (user_id, id DESC);
