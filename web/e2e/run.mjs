// Browser test: runs the compiled Mini App in headless Chromium at Android-phone size against mock-api.mjs.
//   node e2e/run.mjs <dist-folder>   (dist must contain index.html + assets/main.js + assets/main.css)
// Needs Playwright with a Chromium browser. It checks that every page renders, nothing overflows sideways, no script errors occur,
// and that the key interactions work. It does NOT test Telegram itself or the real server.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { startMock } from './mock-api.mjs';

const dist = path.resolve(process.argv[2] || 'dist');
const shots = process.env.SHOTS_DIR; if (shots) fs.mkdirSync(shots, { recursive: true });
const mock = await startMock(dist);
const base = `http://127.0.0.1:${mock.port}`;
const results = []; let failed = 0;
const step = async (name, fn) => { try { await fn(); results.push(['PASS', name]); } catch (e) { failed += 1; results.push(['FAIL', `${name}: ${String(e.message).split('\n').slice(0, 6).join(' | ')}`]); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36' });
await ctx.route(/telegram\.org|fonts\.(googleapis|gstatic)\.com/, (r) => r.abort()); // no internet in tests
// A minimal Telegram object so the Back button, haptics and close() can be observed.
await ctx.addInitScript(() => {
  const handlers = [];
  window.__tg = { backVisible: false, closed: false, handlers };
  window.Telegram = { WebApp: { initData: '', ready() {}, expand() {}, disableVerticalSwipes() {}, close() { window.__tg.closed = true; }, colorScheme: 'light',
    BackButton: { show() { window.__tg.backVisible = true; }, hide() { window.__tg.backVisible = false; }, onClick(f) { handlers.push(f); }, offClick(f) { const i = handlers.indexOf(f); if (i >= 0) handlers.splice(i, 1); } },
    HapticFeedback: { impactOccurred() {}, notificationOccurred() {} } } };
});
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) problems.push(`console: ${m.text()}`); });

const shot = (name) => shots && page.screenshot({ path: path.join(shots, `${name}.png`) });
const noSideScroll = async (label) => {
  const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  assert.ok(w.sw <= w.iw + 1, `${label}: page is wider than the screen (${w.sw} > ${w.iw})`);
};
const tab = (n) => page.locator('.nav button').nth(n).click();
const open = async (label) => { await tab(4); await page.getByRole('button', { name: new RegExp(label) }).first().click(); await page.waitForTimeout(250); };

await page.goto(base, { waitUntil: 'load' });
await step('home renders the greeting, tasks and deadlines', async () => {
  await page.waitForSelector('.today-line');
  assert.match(await page.locator('h1').first().innerText(), /Sara/);
  assert.ok(await page.getByText('Practise chords').count());
  await noSideScroll('home'); await shot('home');
});
await step('home greets by name, and welcomes back someone who was away', async () => {
  assert.match(await page.locator('.motivate').innerText(), /^Sara, /);
  await page.evaluate(() => localStorage.setItem('planora.lastVisit', JSON.stringify('2026-01-01')));
  await page.reload(); await page.waitForSelector('.today-line');
  assert.match(await page.locator('.motivate').innerText(), /Welcome back, Sara\. Your plans have missed you/);
});
await step('a very long task title wraps instead of widening the page', async () => { await noSideScroll('long title'); });

await step('quick-add sheet: typing keeps focus (keyboard stays open) and saves with the right data', async () => {
  await page.locator('.fab').click();
  const input = page.locator('#tt');
  await input.waitFor();
  await input.pressSequentially('Call mum', { delay: 40 });
  assert.equal(await input.inputValue(), 'Call mum');
  assert.ok(await page.evaluate(() => document.activeElement?.id === 'tt'), 'the field lost focus while typing');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.kbd), '1', 'bottom bar should hide while typing');
  await shot('quick-add');
  await page.locator('.sheet .btn.block').click();
  await page.waitForSelector('.sheet', { state: 'detached' });
  const call = mock.log.filter((c) => c.method === 'POST' && c.path === '/tasks').pop();
  assert.equal(call.body.title, 'Call mum');
});

await step('Back button closes an open sheet first, then leaves the page', async () => {
  await page.locator('.fab').click(); await page.waitForSelector('.sheet');
  assert.equal(await page.evaluate(() => window.__tg.backVisible), true, 'Telegram Back button should show while a sheet is open');
  await page.evaluate(() => window.__tg.handlers.at(-1)());
  await page.waitForSelector('.sheet', { state: 'detached' });
  assert.equal(await page.evaluate(() => window.__tg.backVisible), false);
});

await step('plans: list, detail, edit form opens', async () => {
  await tab(1); await page.waitForSelector('.row-btn');
  await noSideScroll('plans'); await shot('plans');
  await page.locator('.row-btn').first().click(); await page.waitForSelector('text=Practise chords');
  await shot('plan-detail');
  await page.getByRole('button', { name: 'Edit' }).click(); await page.waitForSelector('#pt');
  assert.equal(await page.locator('#pt').inputValue(), 'Learn guitar');
  await page.keyboard.press('Escape');
});

await step('plan detail: Back closes the edit sheet first, then the detail', async () => {
  await page.getByRole('button', { name: 'Edit' }).click(); await page.waitForSelector('#pt');
  await page.evaluate(() => [...window.__tg.handlers].forEach((f) => f()));
  await page.waitForSelector('.sheet', { state: 'detached' });
  assert.ok(await page.getByRole('button', { name: 'Edit' }).count(), 'left the plan as well as the sheet');
  assert.equal(await page.evaluate(() => window.__tg.backVisible), true);
  await page.evaluate(() => window.__tg.handlers.at(-1)());
  await page.waitForSelector('.row-btn');
});

await step('create plan: tapping priority only selects it and does not submit the form', async () => {
  await tab(1); await page.locator('.page-head .btn').click(); await page.waitForSelector('#pt');
  await page.locator('#pt').fill('Read more');
  const before = mock.log.filter((c) => c.method === 'POST' && c.path === '/plans').length;
  const high = page.locator('.sheet .seg button').nth(2);
  await high.click(); await page.waitForTimeout(300);
  assert.equal(mock.log.filter((c) => c.method === 'POST' && c.path === '/plans').length, before, 'the plan was saved by tapping priority');
  assert.equal(await high.getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape'); await page.waitForSelector('.sheet', { state: 'detached' });
});

await step('ZURI: history in Amharic shows, sending shows a plan button and a memory question; nothing is saved until tapped', async () => {
  await tab(2); await page.waitForSelector('.bubble');
  assert.ok(await page.getByText('እንዴት ልርዳዎት').count());
  await page.locator('.composer input').fill('Help me run a 5k');
  await page.locator('.composer .btn').click();
  await page.waitForSelector('.proposal'); await page.waitForSelector('.memory-ask');
  assert.equal(mock.log.filter((c) => c.method === 'POST' && c.path === '/zuri/memories').length, 0, 'memory must not be saved before the user agrees');
  await noSideScroll('zuri'); await shot('zuri');
  await page.getByRole('button', { name: /Remember|Save/i }).first().click();
  await page.waitForTimeout(300);
  const saved = mock.log.filter((c) => c.method === 'POST' && c.path === '/zuri/memories');
  assert.equal(saved.length, 1);
  assert.equal(saved[0].body.content, 'Wants to run a 5k');
  assert.notEqual(saved[0].headers['x-memory-source'], 'user', 'an AI suggestion the user accepts is source zuri');
});
await step('ZURI memory manager opens, lists, deletes', async () => {
  await page.getByRole('button', { name: /memories/i }).first().click(); await page.waitForSelector('.mem-row');
  await shot('zuri-memories');
  const before = await page.locator('.mem-row').count();
  await page.locator('.mem-row').first().getByRole('button', { name: 'Delete' }).click(); await page.waitForTimeout(300);
  assert.ok((await page.locator('.mem-row').count()) < before);
  await page.keyboard.press('Escape');
});

await step('universe and progress render', async () => { await tab(3); await page.waitForSelector('.scene'); await noSideScroll('universe'); await shot('universe'); await open('Progress'); await page.waitForSelector('.facts'); await noSideScroll('progress'); await shot('progress'); });
for (const [label, sel] of [['Focus', '.ring'], ['Saving', '.ledger'], ['Memory Lane|Memories', '.timeline'], ['Dream', '.masonry'], ['Future Me|Letters', '.rooms'], ['Premium', '.compare']]) {
  await step(`page renders without overflow: ${label}`, async () => { await open(label); await page.waitForSelector(sel, { timeout: 4000 }); await noSideScroll(label); await shot(`page-${label.split('|')[0].replace(/\s/g, '')}`); });
}
await step('focus timer counts down without restarting itself in a loop', async () => {
  await open('Focus'); await page.waitForSelector('.ring');
  await page.evaluate(() => { window.__intervals = 0; const real = window.setInterval; window.setInterval = (...a) => { window.__intervals += 1; return real(...a); }; });
  await page.locator('.btn.big').click(); await page.waitForTimeout(2600);
  assert.notEqual(await page.locator('.ring-text strong').innerText(), '25:00');
  assert.ok(await page.evaluate(() => window.__intervals) < 5, 'the timer keeps being restarted');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.evaluate(() => localStorage.removeItem('planora.focus.v1'));
});

await step('savings goal detail sheet opens', async () => { await open('Saving'); await page.locator('.ledger-row').first().click(); await page.waitForSelector('.big-money'); await shot('savings-detail'); await page.keyboard.press('Escape'); });

await step('Profile > Delete my data sends the confirmation header, refreshes the account and explains the result', async () => {
  await open('Profile'); await page.waitForSelector('#notifications');
  await page.getByRole('button', { name: 'Delete my data' }).click();
  const body = await page.locator('.sheet p.muted').innerText();
  assert.match(body, /payment record/); assert.match(body, /Premium stay/);
  await shot('delete-data-confirm');
  await page.locator('.sheet .btn.danger').click();
  await page.waitForSelector('text=Your content was deleted');
  const call = mock.log.filter((c) => c.method === 'DELETE' && c.path === '/me/data').pop();
  assert.equal(call.headers['x-confirm'], 'delete-my-data');
  assert.equal(mock.state.me.universeName, null);
  await page.locator('.sheet .btn.block').click();
});
await step('Profile > Delete my account warns about a live subscription before closing the app', async () => {
  await page.getByRole('button', { name: 'Delete my account' }).first().click();
  await page.locator('.sheet .btn.danger').click();
  await page.waitForSelector('text=Cancel it in Telegram');
  assert.equal(await page.evaluate(() => window.__tg.closed), false, 'app must not close before the person has read the warning');
  await shot('delete-account-done');
  await page.locator('.sheet .btn.block').click();
  assert.equal(await page.evaluate(() => window.__tg.closed), true);
});

await step('Amharic: switching language translates the interface and nothing overflows', async () => {
  await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.today-line');
  await open('Profile'); await page.waitForSelector('#notifications');
  await page.getByRole('button', { name: 'አማርኛ' }).click(); await page.waitForTimeout(300);
  assert.match(await page.locator('h1').first().innerText(), /[\u1200-\u137F]/);
  await noSideScroll('profile (am)'); await shot('profile-am');
  await tab(0); await page.waitForSelector('.today-line'); await noSideScroll('home (am)'); await shot('home-am');
  await tab(1); await page.waitForTimeout(300); await noSideScroll('plans (am)');
  await tab(2); await page.waitForSelector('.bubble'); await noSideScroll('zuri (am)'); await shot('zuri-am');
});
await step('dark theme renders', async () => {
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await tab(0); await page.waitForSelector('.today-line'); await shot('home-dark'); await noSideScroll('dark');
});
await step('no script errors or console errors during the whole run', async () => { assert.deepEqual(problems, []); });

await browser.close(); mock.close();
for (const [s, n] of results) console.log(`${s}  ${n}`);
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
