// Needs a real, EMPTY PostgreSQL database:  TEST_DATABASE_URL=postgres://... npm test
// Applies every migration, fills every user-owned table for two users, then proves that "Delete my data" and
// "Delete my account" remove exactly what services/privacy.js promises and nothing of the other user. Skipped without a database.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.TEST_DATABASE_URL;
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

test('privacy against a real database: data deletion, account deletion, retained payment ledger, isolation', { skip: !url && 'set TEST_DATABASE_URL to run' }, async () => {
  const { default: pg } = await import('pg');
  const { CONTENT_TABLES, ACCOUNT_TABLES, deleteMyData, deleteMyAccount } = await import('../src/services/privacy.js');
  const { runRetention } = await import('../src/services/retention.js');
  const pool = new pg.Pool({ connectionString: url });
  const q = (sql, p) => pool.query(sql, p);
  const inTx = async (fn) => { const c = await pool.connect(); try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); } };
  try {
    await q('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await q(fs.readFileSync(path.join(dir, f), 'utf8'));

    const mk = async (tg) => (await q("INSERT INTO users (telegram_id, first_name, universe_name, premium_until) VALUES ($1,'U','My sky', now() + interval '10 days') RETURNING *", [tg])).rows[0];
    const fill = async (u) => {
      const id = u.id;
      await q('INSERT INTO user_activity_days (user_id, day) VALUES ($1, current_date) ON CONFLICT DO NOTHING', [id]);
      const { rows: [plan] } = await q("INSERT INTO plans (user_id, title) VALUES ($1,'p') RETURNING id", [id]);
      await q("INSERT INTO tasks (user_id, plan_id, title) VALUES ($1,$2,'t')", [id, plan.id]);
      await q("INSERT INTO achievements (user_id, code) VALUES ($1,'first_step')", [id]);
      await q("INSERT INTO zuri_messages (user_id, role, content) VALUES ($1,'user','hi')", [id]);
      await q("INSERT INTO zuri_memories (user_id, content) VALUES ($1,'likes tea')", [id]);
      await q("INSERT INTO notification_log (user_id, kind, sent_on) VALUES ($1,'summary', current_date)", [id]);
      const up = `${u.telegram_id}`.padStart(24, '0');
      await q("INSERT INTO uploads (id, user_id, mime, size, data) VALUES ($1,$2,'image/png',12,'\\x89504e470d0a1a0a00000000')", [up, id]);
      await q("INSERT INTO memories (user_id, title, memory_date, photo_id) VALUES ($1,'m', current_date, $2)", [id, up]);
      const { rows: [board] } = await q("INSERT INTO dream_boards (user_id, title) VALUES ($1,'b') RETURNING id", [id]);
      await q("INSERT INTO dreams (user_id, board_id, title) VALUES ($1,$2,'d')", [id, board.id]);
      const { rows: [goal] } = await q("INSERT INTO savings_goals (user_id, name, currency, target_minor) VALUES ($1,'g','USD',1000) RETURNING id", [id]);
      await q("INSERT INTO savings_contributions (goal_id, user_id, amount_minor, contributed_on) VALUES ($1,$2,500, current_date)", [goal.id, id]);
      await q("INSERT INTO focus_sessions (user_id, kind, planned_seconds, actual_seconds, completed, local_date) VALUES ($1,'focus',1500,1500,true,current_date)", [id]);
      await q("INSERT INTO letters (user_id, title) VALUES ($1,'l')", [id]);
      const oid = `o${u.telegram_id}`;
      await q("INSERT INTO premium_orders (id, user_id, plan_code, stars, status) VALUES ($1,$2,'monthly',250,'paid')", [oid, id]);
      await q("INSERT INTO premium_payments (user_id, order_id, charge_id, plan_code, stars, recurring, expires_at) VALUES ($1,$2,$3,'monthly',250,true, now() + interval '10 days')", [id, oid, `ch${u.telegram_id}`]);
      await q("INSERT INTO payment_ledger (charge_id, telegram_id, order_id, plan_code, stars, recurring) VALUES ($1,$2,$3,'monthly',250,true)", [`ch${u.telegram_id}`, u.telegram_id, oid]);
    };
    const count = async (table, id) => (await q(`SELECT COUNT(*)::int AS n FROM ${table} WHERE user_id=$1`, [id])).rows[0].n;

    const a = await mk(1001); const b = await mk(2002);
    await fill(a); await fill(b);

    // 1. Delete my data (account stays)
    const r1 = await inTx((c) => deleteMyData(c, a));
    for (const t of CONTENT_TABLES) assert.equal(await count(t, a.id), 0, `${t} should be empty for A`);
    for (const t of CONTENT_TABLES) assert.ok(await count(t, b.id) >= 1, `${t} must be untouched for B`);
    const ua = (await q('SELECT * FROM users WHERE id=$1', [a.id])).rows[0];
    assert.ok(ua, 'account stays'); assert.equal(ua.universe_name, null); assert.ok(new Date(ua.premium_until) > new Date(), 'Premium stays');
    assert.equal(await count('premium_payments', a.id), 1); assert.equal(await count('premium_orders', a.id), 1);
    assert.equal((await q("SELECT COUNT(*)::int AS n FROM data_deletion_log WHERE telegram_id=1001 AND scope='data'")).rows[0].n, 1);
    assert.ok(r1.removed.plans === 1);

    // 2. Delete my account
    const r2 = await inTx((c) => deleteMyAccount(c, a));
    assert.equal(r2.subscriptionMayRenew, true);
    assert.equal((await q('SELECT COUNT(*)::int AS n FROM users WHERE id=$1', [a.id])).rows[0].n, 0);
    for (const t of [...CONTENT_TABLES, ...ACCOUNT_TABLES]) assert.equal(await count(t, a.id), 0, `${t} gone with the account`);
    assert.equal((await q('SELECT COUNT(*)::int AS n FROM payment_ledger WHERE telegram_id=1001')).rows[0].n, 1, 'ledger survives the account');
    assert.equal((await q("SELECT COUNT(*)::int AS n FROM data_deletion_log WHERE telegram_id=1001 AND scope='account'")).rows[0].n, 1);
    assert.equal((await q('SELECT COUNT(*)::int AS n FROM users WHERE id=$1', [b.id])).rows[0].n, 1, 'B is untouched');
    for (const t of [...CONTENT_TABLES, ...ACCOUNT_TABLES]) assert.ok(await count(t, b.id) >= 1, `${t} untouched for B`);

    // 3. Retention job runs on a real schema without error and never removes the live data of B
    await runRetention(q, { paymentRecordDays: 2555 });
    for (const t of CONTENT_TABLES) assert.ok(await count(t, b.id) >= 1, `retention must not remove B's ${t}`);
  } finally {
    await pool.end();
  }
});
