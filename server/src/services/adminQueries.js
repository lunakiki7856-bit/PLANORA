// Read-only data for the admin Mini App. Counts and account facts only:
// plan titles, tasks, memories, letters and ZURI conversations are never selected.
import { query } from '../db.js';

const one = async (sql, params) => (await query(sql, params)).rows[0];
const many = async (sql, params) => (await query(sql, params)).rows;

const series = (days, table, column, where = 'TRUE', value = 'COUNT(t.*)') => many(
  `SELECT d::date::text AS day, ${value}::int AS n
     FROM generate_series((now() AT TIME ZONE 'UTC')::date - ($1::int - 1), (now() AT TIME ZONE 'UTC')::date, '1 day'::interval) d
     LEFT JOIN ${table} t ON ${column} = d::date AND ${where}
    GROUP BY d ORDER BY d`, [days]); // table, column, where and value are constants in this file

export async function overview() {
  const totals = await one(
    `SELECT COUNT(*)::int AS users,
       COUNT(*) FILTER (WHERE last_seen_at > now() - interval '24 hours')::int AS active_day,
       COUNT(*) FILTER (WHERE last_seen_at > now() - interval '7 days')::int AS active_week,
       COUNT(*) FILTER (WHERE last_seen_at > now() - interval '30 days')::int AS active_month,
       COUNT(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS new_day,
       COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new_week,
       COUNT(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS new_month,
       COUNT(*) FILTER (WHERE premium_until > now())::int AS premium,
       COUNT(*) FILTER (WHERE bot_blocked)::int AS blocked,
       (SELECT COUNT(*) FROM suspensions)::int AS suspended,
       (SELECT COALESCE(SUM(stars),0) FROM payment_ledger WHERE refunded_at IS NULL)::int AS stars,
       (SELECT COUNT(*) FROM plans WHERE created_at > now() - interval '7 days')::int AS plans_week,
       (SELECT COUNT(*) FROM tasks WHERE completed_at > now() - interval '7 days')::int AS tasks_done_week,
       (SELECT COUNT(*) FROM focus_sessions WHERE kind='focus' AND created_at > now() - interval '7 days')::int AS focus_week,
       (SELECT COUNT(*) FROM zuri_events WHERE created_at > now() - interval '7 days')::int AS zuri_week,
       (SELECT COUNT(*) FROM error_log WHERE created_at > now() - interval '24 hours')::int AS errors_day
     FROM users`);
  return { totals, signups: await series(30, 'users', "(t.created_at AT TIME ZONE 'UTC')::date") };
}

export async function analytics(days) {
  const [signups, active, zuri, stars, features, engagement] = await Promise.all([
    series(days, 'users', "(t.created_at AT TIME ZONE 'UTC')::date"),
    series(days, 'user_activity_days', 't.day'),
    series(days, 'zuri_events', "(t.created_at AT TIME ZONE 'UTC')::date"),
    series(days, 'payment_ledger', "(t.paid_at AT TIME ZONE 'UTC')::date", 't.refunded_at IS NULL', 'COALESCE(SUM(t.stars),0)'),
    one(`SELECT
      (SELECT COUNT(DISTINCT user_id) FROM plans)::int AS "Plans",
      (SELECT COUNT(DISTINCT user_id) FROM tasks)::int AS "Tasks",
      (SELECT COUNT(DISTINCT user_id) FROM focus_sessions)::int AS "Focus Room",
      (SELECT COUNT(DISTINCT user_id) FROM zuri_messages)::int AS "ZURI",
      (SELECT COUNT(DISTINCT user_id) FROM savings_goals)::int AS "Savings",
      (SELECT COUNT(DISTINCT user_id) FROM dreams)::int AS "Dream Board",
      (SELECT COUNT(DISTINCT user_id) FROM memories)::int AS "Memory Lane",
      (SELECT COUNT(DISTINCT user_id) FROM letters)::int AS "Future Me"`),
    one(`SELECT
      (SELECT COUNT(*) FROM users)::int AS users,
      (SELECT COUNT(DISTINCT l.telegram_id) FROM payment_ledger l JOIN users u ON u.telegram_id=l.telegram_id WHERE l.refunded_at IS NULL)::int AS payers,
      (SELECT COUNT(DISTINCT user_id) FROM user_activity_days WHERE day > (now() AT TIME ZONE 'UTC')::date - 1)::int AS dau,
      (SELECT COUNT(DISTINCT user_id) FROM user_activity_days WHERE day > (now() AT TIME ZONE 'UTC')::date - 30)::int AS mau,
      (SELECT COUNT(*) FROM tasks)::int AS tasks,
      (SELECT COUNT(*) FROM tasks WHERE completed_at IS NOT NULL)::int AS tasks_done`),
  ]);
  return { signups, active, zuri, stars, features, engagement };
}

const USER_COLUMNS = `u.id, u.telegram_id, u.first_name, u.last_name, u.username, u.language, u.created_at, u.last_seen_at,
  u.premium_until, u.bot_blocked, (s.telegram_id IS NOT NULL) AS suspended`;

const FILTERS = { all: 'TRUE', premium: 'u.premium_until > now()', suspended: 's.telegram_id IS NOT NULL', active: "u.last_seen_at > now() - interval '7 days'" };

export async function searchUsers({ q, filter, page, size = 20 }) {
  const like = `%${q.replace(/^@/, '').replace(/[\\%_]/g, '\\$&')}%`;
  const where = `${FILTERS[filter]} AND ($1 = '%%' OR u.first_name ILIKE $1 OR u.last_name ILIKE $1 OR u.username ILIKE $1 OR u.telegram_id::text LIKE $1)`;
  const from = 'FROM users u LEFT JOIN suspensions s ON s.telegram_id=u.telegram_id';
  const { n } = await one(`SELECT COUNT(*)::int AS n ${from} WHERE ${where}`, [like]);
  const users = await many(`SELECT ${USER_COLUMNS} ${from} WHERE ${where} ORDER BY u.created_at DESC, u.id DESC LIMIT $2 OFFSET $3`, [like, size, (page - 1) * size]);
  return { users, total: n, page, pages: Math.max(1, Math.ceil(n / size)) };
}

export async function userDetail(id) {
  const user = await one(`SELECT ${USER_COLUMNS}, u.timezone, s.reason AS suspend_reason, s.suspended_at
    FROM users u LEFT JOIN suspensions s ON s.telegram_id=u.telegram_id WHERE u.id=$1`, [id]);
  if (!user) return null;
  const activity = await one(`SELECT
    (SELECT COUNT(*) FROM plans WHERE user_id=$1)::int AS plans,
    (SELECT COUNT(*) FROM tasks WHERE user_id=$1)::int AS tasks,
    (SELECT COUNT(*) FROM tasks WHERE user_id=$1 AND completed_at IS NOT NULL)::int AS tasks_done,
    (SELECT COALESCE(SUM(actual_seconds),0)/60 FROM focus_sessions WHERE user_id=$1 AND kind='focus')::int AS focus_minutes,
    (SELECT COUNT(*) FROM zuri_messages WHERE user_id=$1 AND role='user')::int AS zuri_questions,
    (SELECT COUNT(*) FROM user_activity_days WHERE user_id=$1 AND day > (now() AT TIME ZONE 'UTC')::date - 30)::int AS active_days_30`, [id]);
  return { user, activity };
}

export async function premiumData() {
  const [totals, payments] = await Promise.all([
    one(`SELECT
      (SELECT COUNT(*) FROM users WHERE premium_until > now())::int AS active,
      (SELECT COUNT(*) FROM users WHERE premium_until > now() AND premium_until < now() + interval '7 days')::int AS expiring_week,
      (SELECT COUNT(*) FROM users WHERE premium_until <= now())::int AS expired,
      COALESCE(SUM(stars) FILTER (WHERE refunded_at IS NULL),0)::int AS stars_all,
      COALESCE(SUM(stars) FILTER (WHERE refunded_at IS NULL AND paid_at > now() - interval '30 days'),0)::int AS stars_month,
      COUNT(*) FILTER (WHERE refunded_at IS NOT NULL)::int AS refunds,
      COUNT(*) FILTER (WHERE NOT applied AND refunded_at IS NULL)::int AS unmatched
      FROM payment_ledger`),
    many(`SELECT l.charge_id, l.telegram_id, l.plan_code, l.stars, l.recurring, l.applied, l.paid_at, l.refunded_at,
        u.first_name, u.username, u.premium_until, p.expires_at
      FROM payment_ledger l
      LEFT JOIN users u ON u.telegram_id=l.telegram_id
      LEFT JOIN premium_payments p ON p.charge_id=l.charge_id
      ORDER BY l.id DESC LIMIT 50`),
  ]);
  return { totals, payments };
}

export async function zuriStats() {
  const [totals, daily, failures, usage] = await Promise.all([
    one(`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE outcome='ok')::int AS ok,
      COUNT(*) FILTER (WHERE outcome<>'ok')::int AS failed,
      COALESCE(ROUND(AVG(latency_ms) FILTER (WHERE outcome='ok')),0)::int AS avg_ms
      FROM zuri_events WHERE created_at > now() - interval '7 days'`),
    series(14, 'zuri_events', "(t.created_at AT TIME ZONE 'UTC')::date"),
    many("SELECT id, source, message, created_at FROM error_log WHERE source LIKE 'zuri%' ORDER BY id DESC LIMIT 15"),
    one(`SELECT COUNT(*) FILTER (WHERE zuri_window_start > now() - interval '24 hours' AND zuri_used > 0)::int AS users_today,
      COALESCE(SUM(zuri_used) FILTER (WHERE zuri_window_start > now() - interval '24 hours'),0)::int AS messages_today FROM users`),
  ]);
  return { totals, daily, failures, usage };
}
