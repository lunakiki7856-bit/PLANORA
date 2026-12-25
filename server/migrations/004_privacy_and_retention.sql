-- PLANORA 004: privacy and retention.
-- Additive only. Nothing existing is changed or removed.

-- Minimal payment ledger kept for payment, refund and legal/tax records.
-- It survives "Delete my account" on purpose: it has NO foreign key to users and holds no plans,
-- messages, memories, photos or other content. telegram_id is kept because Telegram needs it to process refunds.
-- applied = FALSE marks a payment Telegram collected that could not be matched to an account (for example a renewal that arrived
-- after the account was deleted); the owner can refund these.
CREATE TABLE payment_ledger (
  id          BIGSERIAL PRIMARY KEY,
  charge_id   TEXT NOT NULL UNIQUE,
  telegram_id BIGINT NOT NULL,
  order_id    TEXT,
  plan_code   TEXT,
  stars       INT NOT NULL,
  recurring   BOOLEAN NOT NULL DEFAULT FALSE,
  applied     BOOLEAN NOT NULL DEFAULT TRUE,
  paid_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  refunded_at TIMESTAMPTZ
);
CREATE INDEX payment_ledger_tg_idx ON payment_ledger (telegram_id);
CREATE INDEX payment_ledger_paid_idx ON payment_ledger (paid_at);

-- Back-fill from payments recorded before this migration.
INSERT INTO payment_ledger (charge_id, telegram_id, order_id, plan_code, stars, recurring, applied, paid_at, refunded_at)
SELECT p.charge_id, u.telegram_id, p.order_id, p.plan_code, p.stars, p.recurring, TRUE, p.created_at, p.refunded_at
  FROM premium_payments p JOIN users u ON u.id = p.user_id
ON CONFLICT (charge_id) DO NOTHING;

-- Receipt that a deletion request was carried out (no content, only who asked, what scope, and when).
CREATE TABLE data_deletion_log (
  id          BIGSERIAL PRIMARY KEY,
  telegram_id BIGINT NOT NULL,
  scope       TEXT NOT NULL CHECK (scope IN ('data','account')),
  deleted_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes used by the retention job.
CREATE INDEX error_log_created_idx ON error_log (created_at);
CREATE INDEX premium_orders_status_idx ON premium_orders (status, created_at);
