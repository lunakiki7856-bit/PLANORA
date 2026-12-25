// Savings amounts are stored as integers in minor units (cents) so there are no floating point errors.
export const CURRENCIES = ['ETB', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'CNY', 'INR', 'TRY', 'EGP', 'NGN'];

/** "1,250.5" -> 125050. Returns null for anything that is not a plain non-negative amount with at most 2 decimals. */
export function parseMoney(input) {
  const s = String(input ?? '').trim().replace(/,/g, '');
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0') || 0);
}

export const progressPercent = (current, target) => (target > 0 ? Math.max(0, Math.min(100, Math.floor((current / target) * 100))) : 0);
