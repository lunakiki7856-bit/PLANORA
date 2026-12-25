import { addDays } from './dates.js';

/** Consecutive days (ending today, or yesterday if today has none yet) that have at least one completed focus session. */
export function focusStreak(daysWithSession, today) {
  const set = new Set(daysWithSession);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cursor)) { n += 1; cursor = addDays(cursor, -1); }
  return n;
}

export function validSession({ kind, plannedSeconds, actualSeconds }) {
  if (!['focus', 'break'].includes(kind)) return false;
  if (!Number.isInteger(plannedSeconds) || plannedSeconds < 60 || plannedSeconds > 4 * 3600) return false;
  if (!Number.isInteger(actualSeconds) || actualSeconds < 0 || actualSeconds > plannedSeconds + 120) return false;
  return true;
}
