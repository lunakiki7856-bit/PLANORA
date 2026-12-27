// The real server with an EMPTY test database: admin API authorisation, real data, suspension, settings, migrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const url = process.env.TEST_DATABASE_URL;
const PORT = 3988;
const ADMIN = '123456:test-admin-token';
const PUBLIC = '654321:test-public-token';

function sign(user, token) {
  const fields = { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) };
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  return `tma ${new URLSearchParams({ ...fields, hash: crypto.createHmac('sha256', secret).update(check).digest('hex') })}`;
}

test('admin API end to end', { skip: !url && 'set TEST_DATABASE_URL to run', timeout: 90000 }, async () => {
  const { default: pg } = await import('pg');
  const db = new pg.Pool({ connectionString: url });
  await db.query('DROP SCHEMA public CASCADE');
  await db.query('CREATE SCHEMA public');
  // Fake tokens: the bots fail to start (logged, not fatal) while sign-in verification works exactly as in production.
  const server = spawn(process.execPath, [fileURLToPath(new URL('../src/index.js', import.meta.url))], {
    stdio: ['ignore', 'ignore', 'ignore'],
    env: { ...process.env, DATABASE_URL: url, DATABASE_SSL: 'off', NODE_ENV: 'test', PORT: String(PORT), DEV_AUTH_BYPASS: '',
      BOT_TOKEN: PUBLIC, ADMIN_BOT_TOKEN: ADMIN, ADMIN_TELEGRAM_IDS: '4242', ADMIN_VIEWER_IDS: '', CREATOR_TELEGRAM_IDS: '',
      PUBLIC_URL: '', RENDER_EXTERNAL_URL: '', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', TELEGRAM_MODE: 'polling' },
  });
  const call = async (method, path, auth, body) => {
    const res = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, headers: { 'content-type': 'application/json', ...(auth && { authorization: auth }) }, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const owner = sign({ id: 4242, first_name: 'Owner' }, ADMIN);
  const sara = sign({ id: 1001, first_name: 'Sara', username: 'sara' }, PUBLIC);
  try {
    for (let i = 0; ; i += 1) {
      try { if ((await call('GET', '/health')).status === 200) break; } catch { /* not listening yet */ }
      assert.ok(i < 150, 'server did not start');
      await new Promise((r) => setTimeout(r, 200));
    }
    // Authorisation on every kind of endpoint.
    for (const path of ['/me', '/overview', '/users', '/zuri', '/premium', '/announcements', '/analytics', '/system', '/settings', '/audit']) {
      assert.equal((await call('GET', `/api/admin-app${path}`)).status, 401, path);
      assert.equal((await call('GET', `/api/admin-app${path}`, sara)).status, 401, `public-bot login on ${path}`);
      assert.equal((await call('GET', `/api/admin-app${path}`, sign({ id: 5 }, ADMIN))).status, 403, `stranger on ${path}`);
    }
    assert.equal((await call('POST', '/api/plans', sara, { title: 'Secret plan title' })).status, 201);
    for (const path of ['/me', '/overview', '/users', '/zuri', '/premium', '/announcements', '/analytics', '/system', '/settings', '/audit']) {
      const r = await call('GET', `/api/admin-app${path}`, owner);
      assert.equal(r.status, 200, `${path} ${JSON.stringify(r.body)}`);
      assert.ok(!JSON.stringify(r.body).includes('Secret plan title'), 'private content must never appear');
    }
    assert.equal((await db.query('SELECT COUNT(*)::int n FROM users')).rows[0].n, 1, 'admin sign-in creates no app user');

    const overview = (await call('GET', '/api/admin-app/overview', owner)).body;
    assert.equal(overview.totals.users, 1);
    assert.equal(overview.totals.plans_week, 1);
    assert.equal(overview.signups.length, 30);

    const found = (await call('GET', '/api/admin-app/users?q=%40sar', owner)).body;
    assert.equal(found.total, 1);
    const id = found.users[0].id;
    assert.equal((await call('GET', '/api/admin-app/users?q=%25', owner)).body.total, 0, 'wildcards are literal');
    assert.equal((await call('GET', `/api/admin-app/users/${id}`, owner)).body.activity.plans, 1);

    // Suspend and restore.
    assert.equal((await call('POST', `/api/admin-app/users/${id}/suspend`, owner, {})).status, 400, 'needs confirmation');
    assert.equal((await call('POST', `/api/admin-app/users/${id}/suspend`, owner, { confirm: true, reason: 'spam' })).status, 200);
    assert.equal((await call('GET', '/api/home', sara)).body.error.code, 'SUSPENDED');
    assert.equal((await call('POST', `/api/admin-app/users/${id}/restore`, owner, { confirm: true })).status, 200);
    assert.equal((await call('GET', '/api/home', sara)).status, 200);

    // Settings really change the app.
    assert.equal((await call('PATCH', '/api/admin-app/settings', owner, { maintenanceOn: true, maintenanceMessage: 'Back soon' })).status, 200);
    assert.equal((await call('GET', '/api/home', sara)).body.error.code, 'MAINTENANCE');
    assert.equal((await call('PATCH', '/api/admin-app/settings', owner, { maintenanceOn: false, zuriEnabled: false, zuriFreeDaily: 5 })).status, 200);
    assert.equal((await call('GET', '/api/zuri/status', sara)).body.dailyLimit, 5);
    assert.equal((await call('POST', '/api/zuri/chat', sara, { message: 'hi' })).body.error.code, 'ZURI_DISABLED');
    assert.equal((await call('PATCH', '/api/admin-app/settings', owner, { zuriFreeDaily: -1 })).status, 400);
    assert.equal((await call('PATCH', '/api/admin-app/settings', owner, { botToken: 'x' })).status, 400);

    // No AI key: the test says it is not working.
    assert.equal((await call('POST', '/api/admin-app/zuri/test', owner, {})).body.ok, false);

    const preview = await call('POST', '/api/admin-app/announcements/preview', owner, { text: 'Hi', audience: 'all' });
    assert.equal(preview.body.recipients, 1);
    assert.equal((await call('POST', '/api/admin-app/announcements', owner, { text: 'Hi', audience: 'all', clientKey: 'abcdefgh1' })).status, 400, 'needs confirmation');

    const actions = (await call('GET', '/api/admin-app/audit', owner)).body.entries.map((e) => e.action);
    for (const a of ['suspended user', 'restored user', 'changed settings', 'tested ZURI']) assert.ok(actions.includes(a), a);
    assert.deepEqual((await call('GET', '/api/admin-app/system', owner)).body.migrations.pending, []);

    // Deleting the account removes activity rows too.
    const del = await fetch(`http://127.0.0.1:${PORT}/api/me`, { method: 'DELETE', headers: { authorization: sara, 'x-confirm': 'delete-my-account' } });
    assert.equal(del.status, 200);
    assert.equal((await db.query('SELECT COUNT(*)::int n FROM user_activity_days')).rows[0].n, 0);
  } finally {
    server.kill();
    await db.end();
  }
});
