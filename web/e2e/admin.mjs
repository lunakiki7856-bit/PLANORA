// Browser test for the admin dashboard at Android-phone size, with fixed answers in place of the server
// (the real admin API is covered by server/test/admin*.test.js).
//   node e2e/admin.mjs <dist-folder>   (dist must contain admin.html)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { startMock } from './mock-api.mjs';

const mock = await startMock(path.resolve(process.argv[2] || 'dist'));
const shots = process.env.SHOTS_DIR; if (shots) fs.mkdirSync(shots, { recursive: true });
const series = Array.from({ length: 30 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, n: i % 5 }));
const user = { id: 1, telegram_id: 1001, first_name: 'Sara', last_name: 'Bekele', username: 'sara', language: 'en', created_at: '2026-12-01T00:00:00Z', last_seen_at: '2026-12-20T10:00:00Z', premium_until: null, bot_blocked: false, suspended: false };
const health = { ok: true, dbLatencyMs: 3, uptimeSeconds: 600, memoryMb: 90, publicBot: true };
const bot = { ok: true, username: 'theplanorabot', lastError: null };
const answers = {
  '/me': { admin: { id: 42, role: 'owner' } },
  '/overview': { health, signups: series, totals: { users: 12, active_day: 3, active_week: 7, active_month: 10, new_day: 1, new_week: 4, new_month: 12, premium: 2, blocked: 0, suspended: 0, stars: 500, plans_week: 9, tasks_done_week: 14, focus_week: 3, zuri_week: 20, errors_day: 0 } },
  '/users': { users: [user], total: 1, page: 1, pages: 1 },
  '/users/1': { user, activity: { plans: 2, tasks: 5, tasks_done: 3, focus_minutes: 50, zuri_questions: 4, active_days_30: 6 } },
  '/zuri': { totals: { total: 4, ok: 3, failed: 1, avg_ms: 2100 }, daily: series.slice(0, 14), failures: [{ id: 1, source: 'zuri-timeout', message: 'timed out', created_at: '2026-12-26T16:59:00Z' }], usage: { users_today: 1, messages_today: 4 }, provider: 'gemini', model: 'test-model', configured: true, enabled: true, freeDaily: 30, premiumDaily: 300, modelOverride: '' },
  '/announcements': { announcements: [], audiences: { all: 'Everyone', premium: 'Premium members' }, botReady: true },
  '/premium': { totals: { active: 1, expiring_week: 0, expired: 0, stars_all: 250, stars_month: 250, refunds: 0, unmatched: 0 }, payments: [{ charge_id: 'c'.repeat(80), telegram_id: 1001, plan_code: 'monthly', stars: 250, recurring: true, applied: true, paid_at: '2026-12-10T00:00:00Z', refunded_at: null, first_name: 'Sara', expires_at: '2027-01-09T00:00:00Z' }] },
  '/analytics': { signups: series, active: series, zuri: series, stars: series, features: { Plans: 8, ZURI: 5 }, engagement: { users: 12, payers: 2, dau: 3, mau: 10, tasks: 40, tasks_done: 22 } },
  '/system': { health, publicBot: bot, adminBot: { ...bot, username: 'planoraAdminbot' }, zuri: { ok: true, detail: 'Key and model accepted' }, version: 'abc1234', migrations: { applied: [{ name: '001_init.sql' }], pending: [] }, errors: [] },
  '/settings': { settings: { maintenanceOn: false, maintenanceMessage: '', notifyPayments: true, notifyZuriFailures: true, userReminders: true }, admins: [{ id: '42', role: 'owner' }], app: { url: 'https://example.test', telegramMode: 'webhook', monthlyStars: 250, yearlyStars: 2000 } },
  '/audit': { entries: [{ id: 1, admin_id: 42, action: 'opened dashboard', target: '', created_at: '2026-12-27T10:00:00Z' }] },
  '/zuri/test': { ok: true, ms: 1500 },
  '/announcements/preview': { text: 'Hello all', audience: 'all', recipients: 12 },
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.route(/telegram\.org|fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const calls = [];
let denied = false;
await ctx.route('**/api/admin-app/**', (r) => {
  const p = new URL(r.request().url()).pathname.replace('/api/admin-app', '');
  calls.push(`${r.request().method()} ${p}`);
  if (denied) return r.fulfill({ status: 403, json: { error: { code: 'FORBIDDEN', message: 'This account is not an administrator.' } } });
  return r.fulfill({ json: answers[p] || {} });
});
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
const check = async (label) => {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(w[0] <= w[1] + 1, `${label}: wider than the screen (${w})`);
  if (shots) await page.screenshot({ path: path.join(shots, `admin-${label}.png`) });
  console.log('PASS', label);
};
const nav = (n) => page.locator('nav button', { hasText: n }).click();

await page.goto(`http://127.0.0.1:${mock.port}/admin.html`);
await page.getByText('Total users').waitFor(); await check('overview');
await nav('Users'); await page.getByText('Sara Bekele').click(); await page.getByText('Telegram ID').waitFor(); await check('user');
await page.getByRole('button', { name: 'Suspend account' }).click();
assert.ok(!calls.some((c) => c.includes('suspend')), 'nothing happens before confirming');
await page.getByRole('button', { name: 'Suspend', exact: true }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
assert.ok(calls.includes('POST /users/1/suspend'));
await nav('ZURI'); await page.getByRole('button', { name: 'Test ZURI now' }).click(); await page.getByText('Working: the AI replied').waitFor(); await check('zuri');
await nav('Announce'); await page.locator('textarea').fill('Hello all'); await page.getByRole('button', { name: 'Preview' }).click();
await page.getByRole('button', { name: 'Send to 12 user(s)' }).waitFor(); await check('announce');
assert.ok(!calls.includes('POST /announcements'), 'not sent before confirming');
await page.getByRole('button', { name: 'Cancel' }).click();
for (const [label, marker] of [['Premium', 'Latest transactions'], ['Analytics', 'Daily active users'], ['System health', 'Database updates'], ['Settings', 'Maintenance mode'], ['Audit log', 'opened dashboard']]) {
  await nav('More'); await page.getByRole('button', { name: new RegExp(label) }).click(); await page.getByText(marker).first().waitFor(); await check(label.split(' ')[0].toLowerCase());
}
await page.getByRole('button', { name: 'Back' }).click(); await page.getByRole('button', { name: /Premium/ }).waitFor();
await page.getByRole('button', { name: /theme/ }).click(); await nav('Overview'); await page.getByText('Total users').waitFor(); await check('other-theme');
denied = true; await page.reload(); await page.getByText('not an administrator').waitFor();
assert.equal(await page.locator('nav').count(), 0, 'no menu for strangers'); await check('denied');
assert.deepEqual(problems, []);
await browser.close();
mock.close?.();
process.exit(0);
