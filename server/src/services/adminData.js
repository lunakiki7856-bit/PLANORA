import { query } from '../db.js';
import { config } from '../config.js';
import { zuriConfigured } from './zuri.js';

export const botState = { public: false, admin: false };

// Aggregate numbers only. Private plans, tasks and ZURI conversations are never returned.
export async function adminStats() {
  const { rows: [r] } = await query(
    `SELECT
      (SELECT COUNT(*) FROM users)::int AS total,
      (SELECT COUNT(*) FROM users WHERE created_at > now() - interval '24 hours')::int AS new_24h,
      (SELECT COUNT(*) FROM users WHERE created_at > now() - interval '7 days')::int AS new_7d,
      (SELECT COUNT(*) FROM users WHERE last_seen_at > now() - interval '24 hours')::int AS active_24h,
      (SELECT COUNT(*) FROM users WHERE last_seen_at > now() - interval '7 days')::int AS active_7d,
      (SELECT COUNT(*) FROM users WHERE bot_blocked)::int AS blocked,
      (SELECT COUNT(*) FROM plans)::int AS plans,
      (SELECT COUNT(*) FROM tasks)::int AS tasks,
      (SELECT COUNT(*) FROM tasks WHERE completed_at IS NOT NULL)::int AS tasks_done,
      (SELECT COUNT(*) FROM zuri_messages WHERE role='user' AND created_at > now() - interval '24 hours')::int AS zuri_24h,
      (SELECT COUNT(*) FROM error_log WHERE created_at > now() - interval '24 hours')::int AS errors_24h,
      (SELECT COUNT(*) FROM users WHERE premium_until > now())::int AS premium_active,
      (SELECT COALESCE(SUM(stars),0) FROM premium_payments WHERE refunded_at IS NULL)::int AS stars_total,
      (SELECT COUNT(*) FROM focus_sessions WHERE kind='focus' AND completed)::int AS focus_sessions,
      (SELECT COUNT(*) FROM letters WHERE status='delivered')::int AS letters_delivered`);
  return r;
}

export async function adminHealth() {
  const t0 = Date.now();
  let db = true;
  try { await query('SELECT 1'); } catch { db = false; }
  return {
    ok: db, dbLatencyMs: Date.now() - t0, uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1048576), node: process.version,
    zuriConfigured: zuriConfigured(), publicBot: botState.public, adminBot: botState.admin, publicUrlSet: Boolean(config.publicUrl),
  };
}

export async function recentErrors(limit = 10) {
  const { rows } = await query('SELECT id, source, message, created_at FROM error_log ORDER BY id DESC LIMIT $1', [limit]);
  return rows;
}

/** New accounts per day for the last N days. Counts only; no identities. */
export async function userGrowth(days = 14) {
  const { rows } = await query(
    `SELECT d::date::text AS day, COUNT(u.id)::int AS n FROM generate_series((now()::date - ($1::int - 1))::timestamp, now()::date::timestamp, '1 day'::interval) d
       LEFT JOIN users u ON u.created_at::date = d::date GROUP BY d ORDER BY d`, [days]);
  return rows;
}
