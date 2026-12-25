import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTENT_TABLES, ACCOUNT_TABLES, RETAINED_ON_DATA_DELETE, RETAINED_ON_ACCOUNT_DELETE, deleteMyData, deleteMyAccount } from '../src/services/privacy.js';
import { runRetention, RETENTION } from '../src/services/retention.js';

const migrationsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const sqlAll = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort().map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8')).join('\n');

// Every table in the migrations, with the text of its definition.
function tables() {
  const out = {};
  for (const chunk of sqlAll.split(/CREATE TABLE /).slice(1)) {
    const name = chunk.slice(0, chunk.indexOf(' ')).trim();
    out[name] = chunk.slice(0, chunk.indexOf('\n);'));
  }
  return out;
}

function recorder(rowsFor = () => []) {
  const calls = [];
  return { calls, query: async (sql, params) => { calls.push({ sql: sql.replace(/\s+/g, ' ').trim(), params }); const rows = rowsFor(sql); return { rows, rowCount: rows.length || 1 }; } };
}

test('every table that belongs to a user is classified for deletion (a new table fails this test until someone decides)', () => {
  const owned = Object.entries(tables()).filter(([n, def]) => n !== 'users' && /user_id\s+BIGINT[^,]*REFERENCES users/.test(def)).map(([n]) => n);
  assert.ok(owned.length >= 15, 'expected to find the user-owned tables, found ' + owned.length);
  for (const t of owned) {
    assert.ok([...CONTENT_TABLES, ...ACCOUNT_TABLES].includes(t), `${t} is owned by a user but "Delete my account" does not delete it`);
  }
  for (const t of CONTENT_TABLES) assert.ok(owned.includes(t), `${t} is listed for deletion but is not a user-owned table`);
});

test('retained records have no link to a user row, so they can outlive the account', () => {
  const t = tables();
  for (const name of RETAINED_ON_ACCOUNT_DELETE) {
    assert.ok(t[name], `${name} must exist`);
    assert.doesNotMatch(t[name], /REFERENCES users/, `${name} must not reference users`);
  }
});

test('retained payment records hold no content columns', () => {
  const ledger = tables().payment_ledger;
  for (const bad of ['title', 'body', 'content', 'description', 'note', 'first_name', 'username', 'photo']) assert.doesNotMatch(ledger, new RegExp(`\\b${bad}\\b`), `payment_ledger must not store ${bad}`);
});

test('deletion order keeps foreign keys happy: children first, images last', () => {
  const i = (t) => CONTENT_TABLES.indexOf(t);
  assert.ok(i('savings_contributions') < i('savings_goals'));
  assert.ok(i('dreams') < i('dream_boards'));
  assert.ok(i('tasks') < i('plans'));
  assert.equal(CONTENT_TABLES[CONTENT_TABLES.length - 1], 'uploads');
  assert.ok(i('memories') < i('uploads') && i('dreams') < i('uploads'));
});

test('Delete my data removes content, keeps identity/Premium/payments, resets only the universe look, and writes a receipt', async () => {
  const c = recorder();
  const res = await deleteMyData(c, { id: 7, telegram_id: 555 });
  const sqls = c.calls.map((x) => x.sql);
  for (const t of CONTENT_TABLES) assert.ok(sqls.includes(`DELETE FROM ${t} WHERE user_id=$1`), `missing delete for ${t}`);
  for (const t of RETAINED_ON_DATA_DELETE) assert.ok(!sqls.some((s) => s.startsWith(`DELETE FROM ${t}`)), `${t} must be kept`);
  assert.ok(sqls.some((s) => s.startsWith('UPDATE users SET universe_name=NULL')));
  assert.ok(!sqls.some((s) => /DELETE FROM users/.test(s)));
  const log = c.calls.find((x) => x.sql.includes('data_deletion_log'));
  assert.deepEqual(log.params, [555]);
  assert.deepEqual(res.retained, RETAINED_ON_DATA_DELETE);
  assert.ok(c.calls.every((x) => x.params.includes(7) || x.params.includes(555)), 'every statement is scoped to this user');
});

test('Delete my account removes everything of the user, keeps only the ledger and the receipt, and warns about a live subscription', async () => {
  const c = recorder((sql) => (sql.includes('EXISTS') ? [{ active: true }] : []));
  const res = await deleteMyAccount(c, { id: 7, telegram_id: 555 });
  const sqls = c.calls.map((x) => x.sql);
  for (const t of [...CONTENT_TABLES, ...ACCOUNT_TABLES]) assert.ok(sqls.includes(`DELETE FROM ${t} WHERE user_id=$1`), `missing delete for ${t}`);
  for (const t of RETAINED_ON_ACCOUNT_DELETE) assert.ok(!sqls.some((s) => s.startsWith(`DELETE FROM ${t}`)), `${t} must be kept`);
  assert.ok(sqls.indexOf('DELETE FROM premium_payments WHERE user_id=$1') < sqls.indexOf('DELETE FROM premium_orders WHERE user_id=$1'), 'payments reference orders');
  assert.equal(sqls[sqls.length - 1], 'DELETE FROM users WHERE id=$1', 'the user row goes last');
  assert.ok(sqls.findIndex((s) => s.includes('INSERT INTO data_deletion_log')) < sqls.length - 1, 'receipt is written in the same transaction');
  assert.equal(res.subscriptionMayRenew, true);
});

test('no live subscription means no warning', async () => {
  const c = recorder((sql) => (sql.includes('EXISTS') ? [{ active: false }] : []));
  assert.equal((await deleteMyAccount(c, { id: 1, telegram_id: 2 })).subscriptionMayRenew, false);
});

test('retention job touches only logs, stale pending orders and old chat overflow; ledger purge is opt-in by days', async () => {
  const c = recorder();
  await runRetention(c.query, { paymentRecordDays: 0 });
  let sqls = c.calls.map((x) => x.sql);
  assert.ok(!sqls.some((s) => s.includes('payment_ledger')), 'ledger kept forever when days = 0');
  for (const forbidden of ['DELETE FROM users', 'DELETE FROM plans', 'DELETE FROM memories', 'DELETE FROM zuri_memories', 'DELETE FROM letters', 'DELETE FROM premium_payments']) {
    assert.ok(!sqls.some((s) => s.startsWith(forbidden)), `retention must never run: ${forbidden}`);
  }
  assert.ok(sqls.some((s) => s.includes("status='pending'") && s.includes('NOT EXISTS')), 'only unpaid orders are removed');
  const chat = c.calls.find((x) => x.sql.includes('zuri_messages'));
  assert.deepEqual(chat.params, [RETENTION.zuriMessagesPerUser]);
  const c2 = recorder();
  await runRetention(c2.query, { paymentRecordDays: 2555 });
  assert.ok(c2.calls.some((x) => x.sql.startsWith('DELETE FROM payment_ledger') && x.params[0] === 2555));
});
