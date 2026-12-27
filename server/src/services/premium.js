import crypto from 'node:crypto';
import { config } from '../config.js';
import { query, tx, logError } from '../db.js';
import { HttpError } from '../middleware/error.js';
import { getPublicBot } from '../bot/instances.js';
import { notifyAdmins } from './adminNotify.js';
import { bt } from '../bot/text.js';
import { getSettings } from './settings.js';
import { recordLedger, markRefunded } from './paymentLedger.js';
import { makePlans, isPremium, limitsFor, LIMITS, SUBSCRIPTION_PERIOD, checkPreCheckout, checkPayment, newExpiry } from './premiumCore.js';

export { isPremium, limitsFor, LIMITS };
export const PLANS = makePlans(config.premium);

export async function premiumStatus(user) {
  const { rows } = await query('SELECT plan_code, recurring, expires_at FROM premium_payments WHERE user_id=$1 AND refunded_at IS NULL ORDER BY id DESC LIMIT 1', [user.id]);
  const active = isPremium(user);
  return {
    active,
    until: user.premium_until,
    plan: active ? rows[0]?.plan_code || null : null,
    autoRenews: Boolean(active && rows[0]?.recurring),
    plans: Object.values(PLANS).map((p) => ({ code: p.code, stars: p.stars, days: p.days, recurring: p.recurring })),
    limits: { free: LIMITS.free, premium: LIMITS.premium },
    paymentsReady: Boolean(getPublicBot()),
  };
}

/** Creates a server-side order, then a Telegram Stars invoice link for it. The order id is the invoice payload. */
export async function createInvoice(user, planCode) {
  const plan = PLANS[planCode];
  if (!plan) throw new HttpError(400, 'VALIDATION', 'Unknown plan.');
  const bot = getPublicBot();
  if (!bot) throw new HttpError(503, 'PAYMENTS_UNAVAILABLE', 'Payments are not available right now.');
  const id = crypto.randomBytes(12).toString('hex');
  await query('INSERT INTO premium_orders (id, user_id, plan_code, stars) VALUES ($1,$2,$3,$4)', [id, user.id, plan.code, plan.stars]);
  const T = bt(user.language);
  const link = await bot.api.raw.createInvoiceLink({
    title: T.invoiceTitle(plan.code),
    description: T.invoiceDescription(plan.code),
    payload: id,
    currency: 'XTR', // Telegram Stars: no provider token
    prices: [{ label: T.invoiceTitle(plan.code), amount: plan.stars }],
    ...(plan.recurring ? { subscription_period: SUBSCRIPTION_PERIOD } : {}),
  });
  return { link, orderId: id };
}

async function getOrder(id, client = null) {
  const run = client ? client.query.bind(client) : query;
  const { rows } = await run(
    `SELECT o.*, u.telegram_id AS owner_tg FROM premium_orders o JOIN users u ON u.id=o.user_id WHERE o.id=$1${client ? ' FOR UPDATE OF o' : ''}`, [id]);
  return rows[0] || null;
}

export function registerPayments(bot) {
  // Step 1: Telegram asks whether it may charge. Answer yes only for a matching pending order.
  bot.on('pre_checkout_query', async (ctx) => {
    const q = ctx.preCheckoutQuery;
    try {
      const order = await getOrder(q.invoice_payload);
      const problem = checkPreCheckout({ order, fromId: q.from.id, ownerTelegramId: order?.owner_tg, currency: q.currency, total: q.total_amount });
      if (problem) {
        await logError('payments', new Error(`pre_checkout rejected: ${problem}`));
        return await ctx.answerPreCheckoutQuery(false, 'This payment could not be verified. Please open Premium in PLANORA and try again.');
      }
      await ctx.answerPreCheckoutQuery(true);
    } catch (e) {
      await logError('payments', e);
      await ctx.answerPreCheckoutQuery(false, 'Temporary error. Please try again.').catch(() => {});
    }
  });

  // Step 2: Telegram confirms the money moved. Premium is granted here and nowhere else.
  bot.on('message:successful_payment', async (ctx) => {
    const sp = ctx.message.successful_payment;
    let recorded = false;
    try {
      const result = await tx(async (c) => {
        const order = await getOrder(sp.invoice_payload, c);
        // Telegram can deliver the same confirmation twice. The order lock above makes this check safe.
        const seen = await c.query('SELECT 1 FROM payment_ledger WHERE charge_id=$1', [sp.telegram_payment_charge_id]);
        if (seen.rowCount) return null;
        const problem = checkPayment({ order, fromId: ctx.from.id, ownerTelegramId: order?.owner_tg, currency: sp.currency, total: sp.total_amount, recurring: Boolean(sp.is_recurring) });
        if (problem) {
          // Money moved but no account was credited. Keep a ledger row so the owner can see it and refund it.
          await recordLedger(c.query.bind(c), { chargeId: sp.telegram_payment_charge_id, telegramId: ctx.from.id, orderId: sp.invoice_payload, stars: sp.total_amount, recurring: Boolean(sp.is_recurring), applied: false });
          await logError('payments', new Error(`successful_payment not applied: ${problem} (charge ${sp.telegram_payment_charge_id})`));
          return { unmatched: true };
        }
        const plan = PLANS[order.plan_code];
        const { rows: [u] } = await c.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [order.user_id]);
        const expires = newExpiry({ currentUntil: u.premium_until, days: plan.days });
        const ins = await c.query(
          `INSERT INTO premium_payments (user_id, order_id, charge_id, plan_code, stars, recurring, expires_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (charge_id) DO NOTHING`,
          [u.id, order.id, sp.telegram_payment_charge_id, plan.code, sp.total_amount, Boolean(sp.is_recurring), expires]);
        if (ins.rowCount === 0) return null; // already processed (Telegram can resend)
        await recordLedger(c.query.bind(c), { chargeId: sp.telegram_payment_charge_id, telegramId: ctx.from.id, orderId: order.id, planCode: plan.code, stars: sp.total_amount, recurring: Boolean(sp.is_recurring) });
        await c.query('UPDATE users SET premium_until=$2 WHERE id=$1', [u.id, expires]);
        await c.query("UPDATE premium_orders SET status='paid' WHERE id=$1", [order.id]);
        return { user: u, expires, stars: sp.total_amount, plan: plan.code };
      });
      recorded = true;
      if (!result) return;
      if (result.unmatched) {
        await ctx.reply('We received your payment but could not match it to an account. The app owner has been told and will fix it or refund you.');
        await notifyAdmins('A Stars payment arrived that could not be matched to an account. Use /unmatched in the admin bot.');
        return;
      }
      await ctx.reply(bt(result.user.language).premiumThanks(result.expires.toISOString().slice(0, 10)));
      if ((await getSettings()).notifyPayments) await notifyAdmins(`Premium payment received: ${result.stars} Stars (${result.plan}).`);
    } catch (e) {
      await logError('payments', e);
      // Nothing was committed: fail the update so that (in webhook mode) Telegram delivers it again.
      if (!recorded) { e.retry = true; throw e; }
    }
  });

  // Refunds reported by Telegram (also arrives after /refund): premium is recomputed from the payments that still stand.
  bot.on('message', async (ctx, next) => {
    const r = ctx.message?.refunded_payment;
    if (!r) return next();
    try { await markRefunded(query, r.telegram_payment_charge_id); } catch (e) { await logError('payments', e); }
    return undefined;
  });
}

/** Owner-initiated refund of one Stars payment (admin bot /refund). Telegram moves the money; we then update our records. */
export async function refundPayment(chargeId) {
  const bot = getPublicBot();
  if (!bot) throw new HttpError(503, 'BOT_OFFLINE', 'The public bot is not running.');
  const { rows: [l] } = await query('SELECT telegram_id, stars, refunded_at FROM payment_ledger WHERE charge_id=$1', [chargeId]);
  if (!l) throw new HttpError(404, 'NOT_FOUND', 'No payment with that id.');
  if (l.refunded_at) return { alreadyRefunded: true, stars: l.stars };
  await bot.api.raw.refundStarPayment({ user_id: l.telegram_id, telegram_payment_charge_id: chargeId });
  return markRefunded(query, chargeId);
}
