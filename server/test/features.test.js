import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMoney, progressPercent } from '../src/services/money.js';
import { sniffImage } from '../src/services/imageSniff.js';
import { makePlans, isPremium, limitsFor, checkPreCheckout, checkPayment, newExpiry, LIMITS } from '../src/services/premiumCore.js';
import { focusStreak, validSession } from '../src/services/focusCore.js';
import { isLetterDue, earliestDelivery } from '../src/services/letterCore.js';
import { isRealDate } from '../src/services/dates.js';
import { levelInfo, ACHIEVEMENTS, UNLOCKS } from '../src/services/levels.js';

test('money parses to integer minor units without float errors', () => {
  assert.equal(parseMoney('1250'), 125000);
  assert.equal(parseMoney('1,250.5'), 125050);
  assert.equal(parseMoney('0.10'), 10);
  assert.equal(parseMoney(19.99), 1999);
  for (const bad of ['', '-5', '1.234', 'abc', '1e3', '12345678901234', null]) assert.equal(parseMoney(bad), null, String(bad));
});
test('savings progress is clamped to 0-100', () => {
  assert.equal(progressPercent(50, 200), 25);
  assert.equal(progressPercent(999, 200), 100);
  assert.equal(progressPercent(0, 200), 0);
  assert.equal(progressPercent(5, 0), 0);
});

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(10)]);
test('image sniffing accepts real images and rejects disguised files', () => {
  assert.equal(sniffImage(jpeg), 'image/jpeg');
  assert.equal(sniffImage(png), 'image/png');
  assert.equal(sniffImage(webp), 'image/webp');
  assert.equal(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null);
  assert.equal(sniffImage(Buffer.from('<?php echo 1; ?> padding padding')), null);
  assert.equal(sniffImage(Buffer.alloc(3)), null);
});

const plans = makePlans({ monthlyStars: 250, yearlyStars: 2000 });
const order = { id: 'o1', status: 'pending', stars: 250, plan_code: 'monthly', created_at: new Date().toISOString() };
const base = { order, fromId: 42, ownerTelegramId: '42', currency: 'XTR', total: 250 };
test('pre-checkout approves only a matching pending order', () => {
  assert.equal(checkPreCheckout(base), null);
  assert.equal(checkPreCheckout({ ...base, order: null }), 'unknown_order');
  assert.equal(checkPreCheckout({ ...base, fromId: 7 }), 'wrong_user');
  assert.equal(checkPreCheckout({ ...base, total: 1 }), 'wrong_amount');
  assert.equal(checkPreCheckout({ ...base, currency: 'USD' }), 'wrong_currency');
  assert.equal(checkPreCheckout({ ...base, order: { ...order, status: 'paid' } }), 'order_not_pending');
  assert.equal(checkPreCheckout({ ...base, order: { ...order, created_at: new Date(Date.now() - 2 * 86400000).toISOString() } }), 'expired_order');
});
test('successful payment: duplicates rejected, subscription renewals allowed', () => {
  assert.equal(checkPayment({ ...base, recurring: false }), null);
  const paid = { ...order, status: 'paid' };
  assert.equal(checkPayment({ ...base, order: paid, recurring: false }), 'already_paid');
  assert.equal(checkPayment({ ...base, order: paid, recurring: true }), null);
  assert.equal(checkPayment({ ...base, order: { ...paid, plan_code: 'yearly' }, recurring: true }), 'already_paid');
  assert.equal(checkPayment({ ...base, fromId: 99 }), 'wrong_user');
  assert.equal(checkPayment({ ...base, total: 249 }), 'wrong_amount');
});
test('premium expiry stacks and limits follow status', () => {
  const now = Date.parse('2026-12-19T00:00:00Z');
  assert.equal(newExpiry({ currentUntil: null, days: 30, now }).toISOString(), '2027-01-18T00:00:00.000Z');
  assert.equal(newExpiry({ currentUntil: '2027-01-01T00:00:00Z', days: 30, now }).toISOString(), '2027-01-31T00:00:00.000Z');
  assert.equal(isPremium({ premium_until: '2027-01-01T00:00:00Z' }, now), true);
  assert.equal(isPremium({ premium_until: '2026-12-01T00:00:00Z' }, now), false);
  assert.equal(isPremium({ premium_until: null }, now), false);
  assert.equal(limitsFor({ premium_until: null }, now), LIMITS.free);
  assert.equal(plans.yearly.recurring, false);
});

test('focus streak counts consecutive days and validates sessions', () => {
  assert.equal(focusStreak(['2026-12-19', '2026-12-18', '2026-12-17', '2026-12-10'], '2026-12-19'), 3);
  assert.equal(focusStreak(['2026-12-18', '2026-12-17'], '2026-12-19'), 2); // today not done yet
  assert.equal(focusStreak(['2026-12-15'], '2026-12-19'), 0);
  assert.equal(validSession({ kind: 'focus', plannedSeconds: 1500, actualSeconds: 1500 }), true);
  assert.equal(validSession({ kind: 'focus', plannedSeconds: 1500, actualSeconds: 9999 }), false);
  assert.equal(validSession({ kind: 'nap', plannedSeconds: 1500, actualSeconds: 10 }), false);
  assert.equal(validSession({ kind: 'break', plannedSeconds: 10, actualSeconds: 10 }), false);
});

test('letters arrive on their date from the summary hour, in the owner time zone', () => {
  const l = { deliverOn: '2026-12-20' };
  assert.equal(isLetterDue(l, 'UTC', 8, new Date('2026-12-19T23:00:00Z')), false);
  assert.equal(isLetterDue(l, 'UTC', 8, new Date('2026-12-20T07:59:00Z')), false);
  assert.equal(isLetterDue(l, 'UTC', 8, new Date('2026-12-20T08:00:00Z')), true);
  assert.equal(isLetterDue(l, 'UTC', 8, new Date('2026-12-25T00:00:00Z')), true); // late delivery still arrives
  assert.equal(isLetterDue(l, 'Africa/Addis_Ababa', 8, new Date('2026-12-20T04:59:00Z')), false); // 07:59 local
  assert.equal(isLetterDue(l, 'Africa/Addis_Ababa', 8, new Date('2026-12-20T05:00:00Z')), true);
  assert.equal(earliestDelivery('UTC', new Date('2026-12-19T10:00:00Z')), '2026-12-20');
});

test('real dates only', () => {
  assert.equal(isRealDate('2026-02-28'), true);
  assert.equal(isRealDate('2026-02-30'), false);
  assert.equal(isRealDate('2026-13-01'), false);
  assert.equal(isRealDate('tomorrow'), false);
});

test('new achievements and unlocks stay consistent', () => {
  const s = { tasksDone: 0, tasksTotal: 0, plansCompleted: 0, plansTotal: 0, streak: 0, focusDone: 10, dreamsAchieved: 1, goalsReached: 0, lettersDelivered: 1 };
  const got = ACHIEVEMENTS.filter((a) => a.test(s)).map((a) => a.code);
  assert.deepEqual(got.sort(), ['dream_achieved', 'focus_1', 'focus_10', 'letter_arrived']);
  assert.ok(UNLOCKS.every((u, i) => i === 0 || u.level >= UNLOCKS[i - 1].level), 'unlocks sorted by level');
  assert.equal(levelInfo(0).level, 1);
});
