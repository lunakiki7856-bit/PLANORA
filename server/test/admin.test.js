import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { adminAuth, ADMIN_SESSION_SECONDS } from '../src/middleware/adminAuth.js';
import { redact } from '../src/services/redact.js';

const TOKEN = '123456:test-admin-token';
export function sign(user, token = TOKEN, authDate = Math.floor(Date.now() / 1000)) {
  const fields = { auth_date: String(authDate), user: JSON.stringify(user) };
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  return new URLSearchParams({ ...fields, hash: crypto.createHmac('sha256', secret).update(check).digest('hex') }).toString();
}

const run = (header, method = 'GET') => {
  const req = { method, get: () => header };
  let error = null;
  adminAuth({ botToken: TOKEN, ownerIds: ['42'], viewerIds: ['43'] })(req, {}, (e) => { error = e || null; });
  return { req, status: error?.status ?? 200 };
};

test('admin sign-in: owner and viewer roles, strangers and forgeries rejected', () => {
  assert.equal(run(`tma ${sign({ id: 42 })}`, 'POST').req.admin.role, 'owner');
  assert.equal(run(`tma ${sign({ id: 43 })}`).req.admin.role, 'viewer');
  assert.equal(run(`tma ${sign({ id: 43 })}`, 'POST').status, 403, 'a viewer cannot change anything');
  assert.equal(run(`tma ${sign({ id: 7 })}`).status, 403);
  assert.equal(run(undefined).status, 401);
  assert.equal(run('').status, 401);
  assert.equal(run(`tma ${sign({ id: 42 }, '999:public-bot-token')}`).status, 401, 'data signed by another bot is refused');
  assert.equal(run(`tma ${sign({ id: 42 }, TOKEN, Math.floor(Date.now() / 1000) - ADMIN_SESSION_SECONDS - 60)}`).status, 401, 'expired');
  assert.equal(run(`tma ${sign({ id: 7 }).replace('%3A7', '%3A42')}`).status, 401, 'tampered id');
});

test('secrets are removed from stored error text', () => {
  const out = redact('GET https://api.telegram.org/file/bot123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw/x postgres://u:p@host/db AIzaSyA1234567890abcdefghij');
  for (const secret of ['AAHdqTcv', 'u:p@host', 'AIzaSyA']) assert.ok(!out.includes(secret), secret);
});
