import { query, logError } from '../db.js';
import { getPublicBot } from '../bot/instances.js';
import { bt } from '../bot/text.js';
import { InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { localNow, addDays } from './dates.js';
import { isLetterDue } from './letterCore.js';
import { checkAchievements } from './gamification.js';
import { cleanOrphanUploads } from './uploads.js';
import { runRetention } from './retention.js';
import { getSettings } from './settings.js';

// Tries to claim (user, kind, ref, day). Returns false if it was already sent.
async function claim(userId, kind, refId, day) {
  const { rowCount } = await query(
    'INSERT INTO notification_log (user_id, kind, ref_id, sent_on) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [userId, kind, refId, day]);
  return rowCount === 1;
}

async function send(user, text) {
  const bot = getPublicBot();
  if (!bot) return;
  try {
    const markup = config.publicUrl ? { reply_markup: new InlineKeyboard().webApp(bt(user.language).open, config.publicUrl) } : {};
    await bot.api.sendMessage(user.telegram_id, text, markup);
  } catch (e) {
    if (e?.error_code === 403) await query('UPDATE users SET bot_blocked=TRUE WHERE id=$1', [user.id]);
    else await logError('notifier', e);
  }
}

const todaysTasks = async (userId, day, onlyOpen) =>
  (await query(
    `SELECT title FROM tasks WHERE user_id=$1 AND (due_date=$2 OR (due_date<$2 AND completed_at IS NULL))
      ${onlyOpen ? 'AND completed_at IS NULL' : ''} ORDER BY due_date, id LIMIT 8`, [userId, day])).rows.map((r) => r.title);

/** Runs every minute. Each user is handled in their own time zone. */
export async function tick() {
  if (!getPublicBot()) return; // claiming a reminder without being able to send it would lose it
  if (!(await getSettings()).userReminders) return; // switched off in the admin dashboard
  const { rows: users } = await query('SELECT * FROM users WHERE bot_blocked = FALSE AND telegram_id NOT IN (SELECT telegram_id FROM suspensions)');
  for (const u of users) {
    try { await tickUser(u); } catch (e) { await logError('notifier', e); } // one bad user must not stop everyone else
  }
}

async function tickUser(u) {
  {
    const { date, hour } = localNow(u.timezone);
    const T = bt(u.language);

    if (u.notify_summary && hour === u.summary_hour && (await claim(u.id, 'summary', 0, date))) {
      await send(u, T.summary(u.first_name || '', await todaysTasks(u.id, date, false)));
    }
    if (u.notify_deadlines && hour === u.summary_hour) {
      const { rows } = await query(
        `SELECT id, title, deadline FROM plans WHERE user_id=$1 AND status='active' AND deadline IN ($2,$3)`, [u.id, date, addDays(date, 1)]);
      for (const p of rows) {
        if (await claim(u.id, 'deadline', p.id, date)) await send(u, T.deadline(p.title, p.deadline === date ? T.todayWord : T.tomorrow));
      }
    }
    if (u.notify_reminders && hour === 18) {
      const open = await todaysTasks(u.id, date, true);
      if (open.length && (await claim(u.id, 'reminder', 0, date))) await send(u, T.reminder(open));
    }
  }
}

/** Future Me: delivers every scheduled letter whose date has arrived in its owner's time zone. */
export async function deliverLetters() {
  if (!getPublicBot()) return; // the Telegram notice needs the bot; try again on the next pass
  const { rows } = await query(
    `SELECT l.id AS letter_id, l.deliver_on::text AS deliver_on, u.*
       FROM letters l JOIN users u ON u.id = l.user_id
      WHERE l.status='scheduled' AND l.deliver_on <= (now() AT TIME ZONE 'UTC')::date + 1 ORDER BY l.deliver_on LIMIT 200`);
  for (const r of rows) {
    if (!isLetterDue({ deliverOn: r.deliver_on }, r.timezone, r.summary_hour)) continue;
    // The UPDATE is the claim: if two ticks overlap, only one gets a row back and only one message is sent.
    const { rowCount } = await query("UPDATE letters SET status='delivered', delivered_at=now() WHERE id=$1 AND status='scheduled'", [r.letter_id]);
    if (!rowCount) continue;
    if (!r.bot_blocked) await send(r, bt(r.language).letterArrived); // generic text: the letter itself never leaves the app
    await checkAchievements(r).catch(() => {});
  }
}

/** Premium: one reminder three days before a one-time plan ends, and one notice when access ends. */
export async function premiumNotices() {
  const { rows } = await query(
    `SELECT u.*, p.recurring FROM users u
       LEFT JOIN LATERAL (SELECT recurring FROM premium_payments WHERE user_id=u.id AND refunded_at IS NULL ORDER BY id DESC LIMIT 1) p ON TRUE
      WHERE u.bot_blocked = FALSE AND u.premium_until IS NOT NULL
        AND u.premium_until BETWEEN now() - interval '2 days' AND now() + interval '3 days'`);
  for (const u of rows) {
    const end = new Date(u.premium_until);
    const day = end.toISOString().slice(0, 10);
    const T = bt(u.language);
    if (end < new Date()) { if (await claim(u.id, 'premium_ended', 0, day)) await send(u, T.premiumEnded); }
    else if (!u.recurring && (await claim(u.id, 'premium_soon', 0, day))) await send(u, T.premiumSoon(day));
  }
}

let busy = false;
let lastMaintenanceHour = '';

/** One scheduler pass. A pass that is still running is never started twice (overlapping passes could double-send). */
export async function runOnce() {
  if (busy) return;
  busy = true;
  try {
    await tick().catch((e) => logError('notifier', e));
    await deliverLetters().catch((e) => logError('letters', e));
    const hourKey = new Date().toISOString().slice(0, 13);
    if (hourKey !== lastMaintenanceHour) {
      lastMaintenanceHour = hourKey;
      await premiumNotices().catch((e) => logError('premium-notices', e));
      await cleanOrphanUploads().catch((e) => logError('upload-cleanup', e));
      await runRetention((sql, p) => query(sql, p), { paymentRecordDays: config.paymentRecordDays }).catch((e) => logError('retention', e));
    }
  } finally {
    busy = false;
  }
}

let timer = null;
export function startNotifier() {
  if (timer) return;
  timer = setInterval(() => { runOnce(); }, 60_000);
  console.log('Notifier started');
}
export function stopNotifier() { if (timer) clearInterval(timer); timer = null; }
