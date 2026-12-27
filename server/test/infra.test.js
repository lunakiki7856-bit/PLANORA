import test from 'node:test';
import assert from 'node:assert/strict';
import { sslOptions } from '../src/services/dbSsl.js';
import { upsertUser } from '../src/services/userUpsert.js';
import { sendToAll, photoSender } from '../src/services/broadcastCore.js';
import { recordLedger, markRefunded } from '../src/services/paymentLedger.js';
import { parseIds, parseDays } from '../src/services/ids.js';
import { ymd } from '../src/validate.js';

test('database TLS: off locally, no-verify default in production, verify with optional CA', () => {
  assert.equal(sslOptions({ isProd: false, databaseUrl: 'postgres://u@localhost/db' }), undefined);
  assert.equal(sslOptions({ isProd: true, databaseUrl: 'postgres://u@localhost/db' }), undefined);
  assert.deepEqual(sslOptions({ isProd: true, databaseUrl: 'postgres://u@db.example.com/x' }), { rejectUnauthorized: false });
  assert.deepEqual(sslOptions({ isProd: true, databaseUrl: 'postgres://u@db.example.com/x', mode: 'verify' }), { rejectUnauthorized: true });
  assert.deepEqual(sslOptions({ isProd: true, databaseUrl: 'postgres://u@db.example.com/x', mode: 'verify', caCert: 'PEM' }), { rejectUnauthorized: true, ca: 'PEM' });
  assert.equal(sslOptions({ isProd: true, databaseUrl: 'postgres://u@db.example.com/x', mode: 'off' }), undefined);
});

test('admin / creator id lists accept only numeric Telegram ids and are empty by default', () => {
  assert.deepEqual(parseIds(undefined), []);
  assert.deepEqual(parseIds(''), []);
  assert.deepEqual(parseIds(' 12345 , abc, 99, 777888 '), ['12345', '777888']);
});

test('login: a normal request only reads; a write happens only when the guard lets the upsert through', async () => {
  const calls = [];
  const user = { id: 1, telegram_id: 5 };
  const readOnly = async (sql) => { calls.push(sql); return sql.startsWith('INSERT') ? { rows: [] } : { rows: [user] }; }; // guard blocked the update
  assert.deepEqual(await upsertUser(readOnly, { id: 5, first_name: 'A' }), user);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /WHERE users\.last_seen_at < now\(\) - interval '1 minute'/);
  assert.match(calls[0], /users\.bot_blocked/);
  const wrote = async (sql) => { calls.push(sql); return { rows: [user] }; };
  calls.length = 0;
  assert.deepEqual(await upsertUser(wrote, { id: 5, first_name: 'A' }), user);
  assert.equal(calls.length, 1, 'no extra read when the write returned the row');
});

test('broadcast loop: counts sent and failed, remembers users who blocked the bot, reports progress', async () => {
  const users = [1, 2, 3, 4, 5].map((n) => ({ id: n, telegram_id: 100 + n }));
  const blocked = []; const progress = [];
  const r = await sendToAll({
    users, text: 'hi', every: 2, wait: async () => {},
    send: async (tg) => { if (tg === 102) { const e = new Error('blocked'); e.error_code = 403; throw e; } if (tg === 104) throw new Error('network'); },
    onBlocked: async (id) => blocked.push(id), onProgress: async (p) => progress.push(p),
  });
  assert.deepEqual(r, { sent: 3, failed: 2, total: 5 });
  assert.deepEqual(blocked, [2], 'only a 403 marks a user as blocked');
  assert.deepEqual(progress.at(-1), { sent: 3, failed: 2 });
  assert.ok(progress.length >= 2);
});

test('payment ledger: records unmatched payments with applied=false and is idempotent by charge id', async () => {
  const calls = [];
  await recordLedger(async (sql, p) => { calls.push({ sql, p }); return { rows: [] }; }, { chargeId: 'c1', telegramId: 9, stars: 250, applied: false });
  assert.match(calls[0].sql, /ON CONFLICT \(charge_id\) DO NOTHING/);
  assert.equal(calls[0].p[6], false);
});

test('refund: marks ledger and payment, recomputes Premium from remaining payments, and is safe to repeat', async () => {
  const log = [];
  let premiumUntil;
  // Another yearly purchase (made on 1 March 2026) still stands after the refund.
  const mk = (ledgerRow, payRows) => async (sql, p) => {
    log.push(sql.replace(/\s+/g, ' '));
    if (sql.startsWith('SELECT plan_code')) return { rows: [{ plan_code: 'yearly', created_at: '2026-03-01T00:00:00Z' }] };
    if (sql.startsWith('UPDATE users')) premiumUntil = p[1];
    if (sql.startsWith('SELECT charge_id')) return { rows: ledgerRow ? [ledgerRow] : [] };
    if (sql.startsWith('UPDATE premium_payments')) return { rows: payRows };
    return { rows: [] };
  };
  assert.deepEqual(await markRefunded(mk(null, []), 'nope'), { found: false });
  log.length = 0;
  assert.deepEqual(await markRefunded(mk({ charge_id: 'c', stars: 250, refunded_at: null }, [{ user_id: 3 }]), 'c'), { found: true, alreadyRefunded: false, stars: 250 });
  assert.ok(log.some((s) => s.startsWith('UPDATE payment_ledger SET refunded_at=now()')));
  assert.equal(premiumUntil.toISOString(), '2027-03-01T00:00:00.000Z', 'only the standing purchase counts');
  log.length = 0;
  const again = await markRefunded(mk({ charge_id: 'c', stars: 250, refunded_at: new Date() }, []), 'c');
  assert.equal(again.alreadyRefunded, true);
  assert.ok(!log.some((s) => s.startsWith('UPDATE payment_ledger')), 'ledger not touched twice');
});

test('dates: impossible calendar dates are rejected by the shared validator used for plans and tasks', () => {
  assert.equal(ymd.safeParse('2026-02-31').success, false);
  assert.equal(ymd.safeParse('2026-13-01').success, false);
  assert.equal(ymd.safeParse('2026-02-28').success, true);
  assert.equal(ymd.safeParse('2028-02-29').success, true);
  assert.equal(ymd.safeParse('').success, false);
});

test('retention days: 0 means keep forever, blank or junk falls back to the default', () => {
  assert.equal(parseDays('0', 2555), 0);
  assert.equal(parseDays('365', 2555), 365);
  assert.equal(parseDays(undefined, 2555), 2555);
  assert.equal(parseDays('', 2555), 2555);
  assert.equal(parseDays('abc', 2555), 2555);
  assert.equal(parseDays('-5', 2555), 2555);
});

test('picture broadcast uploads once, then reuses the file id', async () => {
  const sent = []; let uploads = 0;
  const send = photoSender(async (tg, file, opts) => { sent.push({ tg, file, opts }); return { photo: [{ file_id: 'small' }, { file_id: 'big' }] }; }, () => { uploads += 1; return 'BYTES'; });
  await send(1, 'Hello'); await send(2, 'Hello');
  assert.equal(uploads, 1);
  assert.deepEqual(sent.map((x) => x.file), ['BYTES', 'big']);
  assert.deepEqual(sent[0].opts, { caption: 'Hello' });
});
