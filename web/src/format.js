import { daysBetween, ymd } from './hooks.js';

/** Human label for a due date relative to today. Returns { text, hot }. */
export function dueLabel(dateStr, t, today = ymd()) {
  if (!dateStr) return { text: t('common.noDate'), hot: false };
  const d = daysBetween(today, dateStr);
  if (d < 0) return { text: t('due.daysAgo', { n: -d }), hot: true };
  if (d === 0) return { text: t('due.today'), hot: true };
  if (d === 1) return { text: t('due.tomorrow'), hot: false };
  return { text: t('due.inDays', { n: d }), hot: false };
}

export const categoryLabel = (p, t) => (p.category === 'custom' && p.customCategory ? p.customCategory : t(`cat.${p.category}`));
export const percent = (done, total) => (total ? Math.round((done / total) * 100) : 0);
export const formatDate = (iso, locale, opts) => new Intl.DateTimeFormat(locale, opts).format(new Date(iso));
