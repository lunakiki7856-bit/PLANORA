// Remembers, once per user per day, that the app was used. Failures never block a request.
import { query } from '../db.js';

const seen = new Set();
let seenDay = '';

export function markActive(userId) {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== seenDay) { seen.clear(); seenDay = day; }
  if (seen.has(userId)) return;
  seen.add(userId);
  query('INSERT INTO user_activity_days (user_id, day) VALUES ($1,$2) ON CONFLICT DO NOTHING', [userId, day]).catch(() => seen.delete(userId));
}
