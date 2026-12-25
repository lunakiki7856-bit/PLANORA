import { config } from '../config.js';
import { getAdminBot } from '../bot/instances.js';

/** Sends a short operational message to every admin. Never include user content or identities. */
export async function notifyAdmins(text) {
  const bot = getAdminBot();
  if (!bot) return;
  for (const id of config.adminIds) await bot.api.sendMessage(id, text).catch(() => {});
}
