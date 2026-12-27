-- PLANORA 007: admin Mini App. Additive only: no existing data is changed or removed.
-- To undo: drop the four new tables and the four new broadcasts columns.

-- Suspensions are keyed by Telegram id (no link to a user row) so deleting and re-creating an account does not lift one.
CREATE TABLE suspensions (
  telegram_id  BIGINT PRIMARY KEY,
  reason       TEXT NOT NULL DEFAULT '',
  suspended_by BIGINT NOT NULL,
  suspended_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE app_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_by BIGINT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admin_audit_log (
  id         BIGSERIAL PRIMARY KEY,
  admin_id   BIGINT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  details    JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per ZURI request: outcome and speed only, never who asked or what was said.
CREATE TABLE zuri_events (
  id         BIGSERIAL PRIMARY KEY,
  outcome    TEXT NOT NULL,
  latency_ms INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX zuri_events_created_idx ON zuri_events (created_at);

-- Which days each user opened or used PLANORA, for daily and monthly activity.
CREATE TABLE user_activity_days (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     DATE NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX user_activity_day_idx ON user_activity_days (day);

-- Back-fill from what is already stored, so the charts do not start empty.
INSERT INTO user_activity_days (user_id, day)
SELECT id, (created_at AT TIME ZONE 'UTC')::date FROM users
UNION SELECT id, (last_seen_at AT TIME ZONE 'UTC')::date FROM users
UNION SELECT user_id, (created_at AT TIME ZONE 'UTC')::date FROM plans
UNION SELECT user_id, (completed_at AT TIME ZONE 'UTC')::date FROM tasks WHERE completed_at IS NOT NULL
UNION SELECT user_id, (created_at AT TIME ZONE 'UTC')::date FROM focus_sessions
UNION SELECT user_id, (created_at AT TIME ZONE 'UTC')::date FROM zuri_messages
ON CONFLICT DO NOTHING;

ALTER TABLE broadcasts ADD COLUMN status TEXT NOT NULL DEFAULT 'done';
ALTER TABLE broadcasts ADD COLUMN audience TEXT NOT NULL DEFAULT 'all';
ALTER TABLE broadcasts ADD COLUMN total INT;
ALTER TABLE broadcasts ADD COLUMN client_key TEXT UNIQUE;
