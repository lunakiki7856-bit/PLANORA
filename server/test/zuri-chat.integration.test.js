// The real server and database, with a fake AI provider: chat, history, memory and failure handling.
// TEST_DATABASE_URL=postgres://... npm test   (drops the public schema)
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const url = process.env.TEST_DATABASE_URL;
const PORT = 3988;

test('ZURI response flow: reply, history, memory, and a billing failure', { skip: !url && 'set TEST_DATABASE_URL to run', timeout: 60000 }, async () => {
  const { default: pg } = await import('pg');
  const db = new pg.Pool({ connectionString: url });
  await db.query('DROP SCHEMA public CASCADE');
  await db.query('CREATE SCHEMA public');
  const server = spawn(process.execPath, ['--import', new URL('./fake-provider.mjs', import.meta.url).href, fileURLToPath(new URL('../src/index.js', import.meta.url))], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, DATABASE_URL: url, DATABASE_SSL: 'off', NODE_ENV: 'test', PORT: String(PORT), DEV_AUTH_BYPASS: 'true',
      BOT_TOKEN: '', ADMIN_BOT_TOKEN: '', PUBLIC_URL: '', RENDER_EXTERNAL_URL: '', ANTHROPIC_API_KEY: ' "fake-key" ', ZURI_MODEL: '', TELEGRAM_MODE: 'polling' },
  });
  const call = async (method, path, body) => {
    const res = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  try {
    for (let i = 0; ; i += 1) {
      try { if ((await call('GET', '/health')).status === 200) break; } catch { /* not listening yet */ }
      assert.ok(i < 100, 'server did not start');
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal((await call('GET', '/api/zuri/status')).body.configured, true);

    const first = await call('POST', '/api/zuri/chat', { message: 'hi' });
    assert.equal(first.status, 200);
    assert.equal(first.body.reply, 'Hello from the fake provider.');
    assert.equal(first.body.memoryProposal.content, 'Prefers mornings');
    assert.equal((await call('GET', '/api/zuri/messages')).body.messages.length, 2);

    assert.equal((await call('POST', '/api/zuri/memories', first.body.memoryProposal)).status, 201);
    const second = await call('POST', '/api/zuri/chat', { message: 'when should I study?' });
    assert.equal(second.body.reply, 'I know you prefer mornings.');

    const broke = await call('POST', '/api/zuri/chat', { message: 'NO_CREDIT' });
    assert.equal(broke.status, 503);
    assert.equal(broke.body.error.code, 'ZURI_SETUP');
    assert.equal((await call('GET', '/api/zuri/status')).body.usedToday, 2, 'a failed answer must not use the allowance');
    assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM error_log WHERE source='zuri-billing'")).rows[0].n, 1);
  } finally {
    server.kill();
    await db.end();
  }
});
