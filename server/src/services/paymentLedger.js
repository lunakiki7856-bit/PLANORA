import { makePlans, newExpiry } from './premiumCore.js';

const PLANS = makePlans({ monthlyStars: 0, yearlyStars: 0 }); // only the durations are used here

// Writes to the minimal payment ledger (see migration 004). `run(sql, params)` is a database call, passed in so it can be tested.

/** Records a payment the moment Telegram confirms it. applied=false means no account could be matched. Safe to repeat. */
export const recordLedger = (run, { chargeId, telegramId, orderId = null, planCode = null, stars, recurring = false, applied = true }) =>
  run(
    `INSERT INTO payment_ledger (charge_id, telegram_id, order_id, plan_code, stars, recurring, applied)
     VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (charge_id) DO NOTHING`,
    [chargeId, telegramId, orderId, planCode, stars, recurring, applied]);

/**
 * Marks a payment refunded everywhere and recomputes Premium from the payments that still stand.
 * Returns { found, alreadyRefunded, stars }.
 */
export async function markRefunded(run, chargeId) {
  const { rows: [l] } = await run('SELECT charge_id, stars, refunded_at FROM payment_ledger WHERE charge_id=$1', [chargeId]);
  if (!l) return { found: false };
  const first = !l.refunded_at;
  if (first) await run('UPDATE payment_ledger SET refunded_at=now() WHERE charge_id=$1 AND refunded_at IS NULL', [chargeId]);
  const { rows } = await run('UPDATE premium_payments SET refunded_at=COALESCE(refunded_at, now()) WHERE charge_id=$1 RETURNING user_id', [chargeId]);
  if (rows[0]) {
    // Replay the payments that still stand: stored expiry dates include time added by the refunded one.
    const userId = rows[0].user_id;
    const { rows: left } = await run('SELECT plan_code, created_at FROM premium_payments WHERE user_id=$1 AND refunded_at IS NULL ORDER BY id', [userId]);
    let until = null;
    for (const p of left) until = newExpiry({ currentUntil: until, days: PLANS[p.plan_code].days, now: new Date(p.created_at).getTime() });
    await run('UPDATE users SET premium_until=$2 WHERE id=$1', [userId, until]);
  }
  return { found: true, alreadyRefunded: !first, stars: l.stars };
}
