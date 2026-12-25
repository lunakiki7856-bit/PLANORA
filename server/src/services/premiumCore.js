// Pure premium rules (no database, no Telegram), so they can be unit-tested.
export const SUBSCRIPTION_PERIOD = 2592000; // 30 days, the only recurring period Telegram supports

export const makePlans = ({ monthlyStars, yearlyStars }) => ({
  monthly: { code: 'monthly', days: 30, stars: monthlyStars, recurring: true },
  yearly: { code: 'yearly', days: 365, stars: yearlyStars, recurring: false },
});

export const isPremium = (u, now = Date.now()) => Boolean(u?.premium_until) && new Date(u.premium_until).getTime() > now;

// Real limits, enforced on the server. The Premium screen shows exactly these numbers.
export const LIMITS = {
  free: { savingsGoals: 3, dreamBoards: 1, scheduledLetters: 3, images: 40, zuriPerDay: 30 },
  premium: { savingsGoals: 50, dreamBoards: 20, scheduledLetters: 100, images: 400, zuriPerDay: 300 },
};
export const limitsFor = (u, now) => (isPremium(u, now) ? LIMITS.premium : LIMITS.free);

const sameUser = (fromId, ownerTelegramId) => String(fromId) === String(ownerTelegramId);

/** Returns null when Telegram's pre-checkout query matches a pending order, otherwise a reason code. */
export function checkPreCheckout({ order, fromId, ownerTelegramId, currency, total, now = Date.now() }) {
  if (!order) return 'unknown_order';
  if (order.status !== 'pending') return 'order_not_pending';
  if (!sameUser(fromId, ownerTelegramId)) return 'wrong_user';
  if (currency !== 'XTR') return 'wrong_currency';
  if (total !== order.stars) return 'wrong_amount';
  if (now - new Date(order.created_at).getTime() > 24 * 3600 * 1000) return 'expired_order';
  return null;
}

/** Returns null when a successful_payment may be recorded. A paid monthly order may be charged again by Telegram (renewal). */
export function checkPayment({ order, fromId, ownerTelegramId, currency, total, recurring }) {
  if (!order) return 'unknown_order';
  if (!sameUser(fromId, ownerTelegramId)) return 'wrong_user';
  if (currency !== 'XTR') return 'wrong_currency';
  if (total !== order.stars) return 'wrong_amount';
  if (order.status === 'paid' && !(recurring && order.plan_code === 'monthly')) return 'already_paid';
  return null;
}

/** Access runs from the later of now and the current expiry, so buying early never loses time. */
export const newExpiry = ({ currentUntil, days, now = Date.now() }) => {
  const current = currentUntil ? new Date(currentUntil).getTime() : 0;
  return new Date(Math.max(current, now) + days * 86400000);
};
