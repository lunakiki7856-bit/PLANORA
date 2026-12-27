// Starts the real server against an EMPTY test database (it drops the public schema) and calls the API.
// TEST_DATABASE_URL=postgres://... npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const url = process.env.TEST_DATABASE_URL;
const PORT = 3987;

test('API end to end: plans, dreams, daily limit counter, bad input, data deletion', { skip: !url && 'set TEST_DATABASE_URL to run', timeout: 60000 }, async () => {
  const { default: pg } = await import('pg');
  const db = new pg.Pool({ connectionString: url });
  await db.query('DROP SCHEMA public CASCADE');
  await db.query('CREATE SCHEMA public');
  const server = spawn(process.execPath, [fileURLToPath(new URL('../src/index.js', import.meta.url))], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, DATABASE_URL: url, DATABASE_SSL: 'off', NODE_ENV: 'test', PORT: String(PORT), DEV_AUTH_BYPASS: 'true',
      BOT_TOKEN: '', ADMIN_BOT_TOKEN: '', PUBLIC_URL: '', RENDER_EXTERNAL_URL: '', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', TELEGRAM_MODE: 'polling' },
  });
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  try {
    for (let i = 0; ; i += 1) {
      try { if ((await call('GET', '/health')).status === 200) break; } catch { /* not listening yet */ }
      assert.ok(i < 100, 'server did not start');
      await new Promise((r) => setTimeout(r, 200));
    }
    const plan = await call('POST', '/api/plans', { title: 'Plan', tasks: [{ title: 'one' }] });
    assert.equal(plan.status, 201);
    assert.equal((await call('GET', '/api/home')).status, 200);
    assert.equal((await call('PATCH', `/api/plans/${plan.body.plan.id}`, { title: 'Plan 2', description: '' })).status, 200, 'a plan with no description can be edited');
    const board = await call('POST', '/api/dreams/boards', { title: 'Board' });
    assert.equal(board.status, 201);
    const dream = await call('POST', '/api/dreams', { boardId: board.body.board.id, title: 'Dream', progress: 100 });
    assert.equal(dream.status, 201);
    assert.ok(dream.body.dream.achievedAt);
    assert.equal((await call('GET', '/api/zuri/status')).body.usedToday, 0);
    assert.equal((await call('POST', '/api/zuri/chat', { message: 'hi' })).status, 503);
    assert.equal((await call('GET', '/api/zuri/status')).body.usedToday, 0, 'a failed answer must not use the allowance');
    assert.equal((await call('POST', '/api/tasks', { title: 'a\u0000b' })).status, 201);
    assert.equal((await call('GET', '/api/plans/1e30')).status, 400);
    // The Universe game: a short focus run earns no star, a 10-minute one does; locked skies stay locked.
    const session = (seconds) => call('POST', '/api/focus/sessions', { kind: 'focus', plannedSeconds: seconds, actualSeconds: seconds, completed: true, label: '' });
    const before = (await call('GET', '/api/universe')).body;
    assert.equal((await session(60)).status, 201);
    assert.equal((await call('GET', '/api/universe')).body.stars, before.stars);
    assert.equal((await session(600)).status, 201);
    const after = (await call('GET', '/api/universe')).body;
    assert.equal(after.stars, before.stars + 1);
    assert.equal(after.xp, before.xp + 5);
    assert.equal(after.game.quests.focus, true);
    assert.equal(after.game.streak, 1);
    assert.equal((await call('PATCH', '/api/me', { universeTheme: 'emerald' })).status, 403);
    assert.equal((await call('DELETE', '/api/me/data', undefined, { 'x-confirm': 'delete-my-data' })).status, 200);
    assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM plans')).rows[0].n, 0);
  } finally {
    server.kill();
    await db.end();
  }
});
