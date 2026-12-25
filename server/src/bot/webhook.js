// Webhook delivery (TELEGRAM_MODE=webhook). Telegram proves itself with a secret header derived from the bot token.
import crypto from 'node:crypto';
import { webhookCallback } from 'grammy';
import { config } from '../config.js';
import { logError } from '../db.js';

const handlers = new Map();
export const webhookSecret = (token) => crypto.createHmac('sha256', token).update('planora-webhook').digest('hex');

export async function useWebhook(name, bot, token) {
  const secretToken = webhookSecret(token);
  handlers.set(name, webhookCallback(bot, 'express', { secretToken }));
  await bot.api.setWebhook(`${config.publicUrl}/telegram/${name}`, { secret_token: secretToken });
}

export async function webhookRoute(req, res) {
  const handle = handlers.get(req.params.name);
  if (!handle) return res.sendStatus(503); // still starting (or unknown): Telegram retries
  try {
    await handle(req, res);
  } catch (e) {
    await logError(`webhook-${req.params.name}`, e.error || e);
    // Only ask Telegram to redeliver when it matters (an unrecorded payment); otherwise one bad update would repeat for hours.
    if (!res.headersSent) res.sendStatus((e.error || e).retry ? 500 : 200);
  }
  return undefined;
}
