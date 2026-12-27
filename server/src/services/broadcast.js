import { query, logError } from '../db.js';
import { HttpError } from '../middleware/error.js';
import { getPublicBot } from '../bot/instances.js';
import { InputFile } from 'grammy';
import { sendToAll, photoSender } from './broadcastCore.js';

let running = false;
export const broadcastRunning = () => running;

// Who an announcement can go to. People who blocked the bot and suspended accounts are always left out.
export const AUDIENCES = {
  all: { label: 'Everyone', where: 'TRUE' },
  premium: { label: 'Premium members', where: 'premium_until > now()' },
  free: { label: 'Free users', where: '(premium_until IS NULL OR premium_until <= now())' },
  active: { label: 'Active in last 7 days', where: "last_seen_at > now() - interval '7 days'" },
  inactive: { label: 'Away 7 days or more', where: "last_seen_at <= now() - interval '7 days'" },
  english: { label: 'App in English', where: "language = 'en'" },
  amharic: { label: 'App in Amharic', where: "language = 'am'" },
};
const recipients = (audience) => `FROM users WHERE bot_blocked = FALSE AND telegram_id NOT IN (SELECT telegram_id FROM suspensions) AND ${AUDIENCES[audience].where}`;
export const countAudience = async (audience) => (await query(`SELECT COUNT(*)::int AS n ${recipients(audience)}`)).rows[0].n;

/**
 * Starts a broadcast in the background and returns at once, so an admin request or bot button never times out.
 * Only one broadcast runs at a time. `onDone(result)` is called when it ends (the admin bot uses it to report back).
 */
export async function startBroadcast(text, createdBy, onDone = () => {}, photo = null, { audience = 'all', clientKey = null } = {}) {
  const bot = getPublicBot();
  if (!bot) throw new HttpError(503, 'BOT_OFFLINE', 'The public bot is not running.');
  if (running) throw new HttpError(409, 'BROADCAST_RUNNING', 'A broadcast is already being sent. Wait for it to finish.');
  running = true; // claimed before the first await, so two taps cannot both start
  let users; let row;
  try {
    ({ rows: users } = await query(`SELECT id, telegram_id ${recipients(audience)}`));
    ({ rows: [row] } = await query(
      "INSERT INTO broadcasts (text, sent, failed, created_by, status, audience, total, client_key) VALUES ($1,0,0,$2,'sending',$3,$4,$5) RETURNING id",
      [text, createdBy, audience, users.length, clientKey]));
  } catch (e) {
    running = false;
    throw e;
  }
  const finish = (status) => query('UPDATE broadcasts SET status=$2 WHERE id=$1', [row.id, status]).catch(() => {});
  sendToAll({
    users, text,
    send: photo
      ? photoSender((tg, file, opts) => bot.api.sendPhoto(tg, file, opts), () => new InputFile(photo, 'planora.jpg'))
      : (tg, t) => bot.api.sendMessage(tg, t),
    onBlocked: (id) => query('UPDATE users SET bot_blocked = TRUE WHERE id=$1', [id]),
    onProgress: ({ sent, failed }) => query('UPDATE broadcasts SET sent=$2, failed=$3 WHERE id=$1', [row.id, sent, failed]).catch(() => {}),
  }).then(async (r) => { await finish('done'); onDone(r); })
    .catch(async (e) => { await finish('failed'); logError('broadcast', e); onDone({ error: e.message }); })
    .finally(() => { running = false; });
  return { queued: true, id: row.id, total: users.length };
}

/** A restart stops any send in progress: say so instead of showing it as still sending. */
export const markInterrupted = () => query("UPDATE broadcasts SET status='interrupted' WHERE status='sending'");
