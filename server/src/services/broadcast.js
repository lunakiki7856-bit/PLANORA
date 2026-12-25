import { query, logError } from '../db.js';
import { HttpError } from '../middleware/error.js';
import { getPublicBot } from '../bot/instances.js';
import { sendToAll } from './broadcastCore.js';

let running = false;
export const broadcastRunning = () => running;

/**
 * Starts a broadcast in the background and returns at once, so an admin request or bot button never times out.
 * Only one broadcast runs at a time. `onDone(result)` is called when it ends (the admin bot uses it to report back).
 */
export async function startBroadcast(text, createdBy, onDone = () => {}) {
  const bot = getPublicBot();
  if (!bot) throw new HttpError(503, 'BOT_OFFLINE', 'The public bot is not running.');
  if (running) throw new HttpError(409, 'BROADCAST_RUNNING', 'A broadcast is already being sent. Wait for it to finish.');
  const { rows: users } = await query('SELECT id, telegram_id FROM users WHERE bot_blocked = FALSE');
  const { rows: [row] } = await query('INSERT INTO broadcasts (text, sent, failed, created_by) VALUES ($1,0,0,$2) RETURNING id', [text, createdBy]);
  running = true;
  sendToAll({
    users, text,
    send: (tg, t) => bot.api.sendMessage(tg, t),
    onBlocked: (id) => query('UPDATE users SET bot_blocked = TRUE WHERE id=$1', [id]),
    onProgress: ({ sent, failed }) => query('UPDATE broadcasts SET sent=$2, failed=$3 WHERE id=$1', [row.id, sent, failed]).catch(() => {}),
  }).then(onDone).catch((e) => { logError('broadcast', e); onDone({ error: e.message }); }).finally(() => { running = false; });
  return { queued: true, id: row.id, total: users.length };
}
