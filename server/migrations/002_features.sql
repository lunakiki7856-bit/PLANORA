-- PLANORA 002: Premium, uploads, Savings, Focus, Memory Lane, Dream Board, Future Me.
-- Purely additive: no existing table or row is changed except one new nullable column on users.

ALTER TABLE users ADD COLUMN premium_until TIMESTAMPTZ;

-- Images live in PostgreSQL (BYTEA) so they survive redeploys on hosts with ephemeral disks,
-- are removed with the account, and are only ever served after an owner check.
CREATE TABLE uploads (
  id         TEXT PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime       TEXT NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
  size       INT NOT NULL,
  data       BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX uploads_user_idx ON uploads (user_id);

-- Savings: personal tracking only. Amounts are integers in minor units (cents).
CREATE TABLE savings_goals (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  currency     TEXT NOT NULL,
  target_minor BIGINT NOT NULL CHECK (target_minor > 0),
  target_date  DATE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX savings_goals_user_idx ON savings_goals (user_id, created_at DESC);

CREATE TABLE savings_contributions (
  id            BIGSERIAL PRIMARY KEY,
  goal_id       BIGINT NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_minor  BIGINT NOT NULL CHECK (amount_minor <> 0), -- negative = withdrawal
  note          TEXT NOT NULL DEFAULT '',
  contributed_on DATE NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX savings_contrib_goal_idx ON savings_contributions (goal_id, contributed_on DESC, id DESC);

-- Focus Room
CREATE TABLE focus_sessions (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL CHECK (kind IN ('focus','break')),
  planned_seconds INT NOT NULL,
  actual_seconds  INT NOT NULL,
  completed       BOOLEAN NOT NULL,
  label           TEXT NOT NULL DEFAULT '',
  local_date      DATE NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX focus_user_day_idx ON focus_sessions (user_id, local_date);
CREATE INDEX focus_user_id_idx ON focus_sessions (user_id, id DESC);

-- Memory Lane
CREATE TABLE memories (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL DEFAULT 'moments',
  memory_date DATE NOT NULL,
  photo_id    TEXT REFERENCES uploads(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX memories_user_date_idx ON memories (user_id, memory_date DESC, id DESC);
CREATE INDEX memories_user_cat_idx ON memories (user_id, category);
CREATE INDEX memories_photo_idx ON memories (photo_id) WHERE photo_id IS NOT NULL;

-- Dream Board
CREATE TABLE dream_boards (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX dream_boards_user_idx ON dream_boards (user_id, created_at);

CREATE TABLE dreams (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  board_id      BIGINT NOT NULL REFERENCES dream_boards(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  category      TEXT NOT NULL DEFAULT 'personal',
  target_date   DATE,
  progress      SMALLINT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  is_inspiration BOOLEAN NOT NULL DEFAULT FALSE,
  image_id      TEXT REFERENCES uploads(id) ON DELETE SET NULL,
  achieved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX dreams_board_idx ON dreams (board_id, id DESC);
CREATE INDEX dreams_user_idx ON dreams (user_id);
CREATE INDEX dreams_image_idx ON dreams (image_id) WHERE image_id IS NOT NULL;

-- Future Me
CREATE TABLE letters (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL DEFAULT '',
  deliver_on   DATE,
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','delivered')),
  delivered_at TIMESTAMPTZ,
  opened_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX letters_user_idx ON letters (user_id, status, id DESC);
CREATE INDEX letters_due_idx ON letters (deliver_on) WHERE status = 'scheduled';

-- Telegram Stars. An order is created by the server before any invoice exists; a payment is only
-- recorded after Telegram's own pre-checkout and successful_payment events match that order.
CREATE TABLE premium_orders (
  id         TEXT PRIMARY KEY,           -- also the invoice payload
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_code  TEXT NOT NULL,
  stars      INT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX premium_orders_user_idx ON premium_orders (user_id, created_at DESC);

CREATE TABLE premium_payments (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id    TEXT NOT NULL REFERENCES premium_orders(id),
  charge_id   TEXT NOT NULL UNIQUE,      -- telegram_payment_charge_id: makes processing idempotent
  plan_code   TEXT NOT NULL,
  stars       INT NOT NULL,
  recurring   BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at  TIMESTAMPTZ NOT NULL,
  refunded_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX premium_payments_user_idx ON premium_payments (user_id, created_at DESC);
