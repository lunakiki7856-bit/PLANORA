CREATE TABLE users (
  id               BIGSERIAL PRIMARY KEY,
  telegram_id      BIGINT NOT NULL UNIQUE,
  first_name       TEXT NOT NULL DEFAULT '',
  last_name        TEXT,
  username         TEXT,
  photo_url        TEXT,
  language         TEXT NOT NULL DEFAULT 'en',
  theme            TEXT NOT NULL DEFAULT 'system',
  timezone         TEXT NOT NULL DEFAULT 'UTC',
  notify_reminders BOOLEAN NOT NULL DEFAULT TRUE,
  notify_deadlines BOOLEAN NOT NULL DEFAULT TRUE,
  notify_summary   BOOLEAN NOT NULL DEFAULT TRUE,
  summary_hour     SMALLINT NOT NULL DEFAULT 8 CHECK (summary_hour BETWEEN 0 AND 23),
  universe_name    TEXT,
  universe_theme   TEXT NOT NULL DEFAULT 'amethyst',
  bot_blocked      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE plans (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  category        TEXT NOT NULL DEFAULT 'personal',
  custom_category TEXT,
  priority        TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  deadline        DATE,
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','archived')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ
);
CREATE INDEX plans_user_status_idx ON plans (user_id, status);

CREATE TABLE tasks (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id      BIGINT REFERENCES plans(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  due_date     DATE,
  position     INT NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tasks_user_due_idx ON tasks (user_id, due_date);
CREATE INDEX tasks_plan_idx ON tasks (plan_id);
CREATE INDEX tasks_user_completed_idx ON tasks (user_id, completed_at);

CREATE TABLE achievements (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code        TEXT NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, code)
);

CREATE TABLE zuri_messages (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX zuri_user_idx ON zuri_messages (user_id, id);

-- Prevents sending the same reminder twice.
CREATE TABLE notification_log (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind    TEXT NOT NULL,
  ref_id  BIGINT NOT NULL DEFAULT 0,
  sent_on DATE NOT NULL,
  PRIMARY KEY (user_id, kind, ref_id, sent_on)
);

CREATE TABLE error_log (
  id         BIGSERIAL PRIMARY KEY,
  source     TEXT NOT NULL,
  message    TEXT NOT NULL,
  stack      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE broadcasts (
  id         BIGSERIAL PRIMARY KEY,
  text       TEXT NOT NULL,
  sent       INT NOT NULL DEFAULT 0,
  failed     INT NOT NULL DEFAULT 0,
  created_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
