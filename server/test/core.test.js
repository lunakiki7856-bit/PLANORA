import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyInitData } from '../src/services/telegramAuth.js';
import { levelInfo } from '../src/services/levels.js';
import { addDays, localNow } from '../src/services/dates.js';

const TOKEN = '123456:TEST_TOKEN';
function sign(fields, token = TOKEN) {
  const dcs = Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = crypto.createHmac('sha256', secret).update(dcs).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}
const user = JSON.stringify({ id: 42, first_name: 'Diana' });
const now = () => String(Math.floor(Date.now() / 1000));

test('accepts correctly signed initData', () => {
  assert.equal(verifyInitData(sign({ auth_date: now(), query_id: 'q', user }), TOKEN).id, 42);
});
test('rejects wrong bot token', () => {
  assert.equal(verifyInitData(sign({ auth_date: now(), user }, 'other:token'), TOKEN), null);
});
test('rejects tampered user id', () => {
  const good = sign({ auth_date: now(), user });
  const forged = good.replace(encodeURIComponent('"id":42'), encodeURIComponent('"id":1'));
  assert.notEqual(good, forged);
  assert.equal(verifyInitData(forged, TOKEN), null);
});
test('rejects expired data and missing hash', () => {
  assert.equal(verifyInitData(sign({ auth_date: String(Math.floor(Date.now() / 1000) - 3 * 86400), user }), TOKEN), null);
  assert.equal(verifyInitData(`auth_date=${now()}&user=${encodeURIComponent(user)}`, TOKEN), null);
  assert.equal(verifyInitData('', TOKEN), null);
});
test('level curve', () => {
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(99).level, 1);
  assert.equal(levelInfo(100).level, 2);
  assert.equal(levelInfo(400).level, 3);
  assert.ok(Math.abs(levelInfo(250).progress - (250 - 100) / (400 - 100)) < 1e-9);
});
test('date helpers', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  const n = localNow('Africa/Addis_Ababa', new Date('2026-12-19T22:30:00Z'));
  assert.deepEqual(n, { date: '2026-12-20', hour: 1 });
  assert.equal(localNow('Not/AZone', new Date('2026-12-19T10:00:00Z')).date, '2026-12-19');
});
