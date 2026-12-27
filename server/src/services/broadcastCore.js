const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends `text` to every user, one at a time, under Telegram's rate limit. Dependencies are passed in so the loop can be tested.
 *  api.send(telegramId, text)  -> throws an error with error_code 403 when the user blocked the bot
 *  onBlocked(userId)           -> remember that this user blocked the bot
 *  onProgress({sent, failed})  -> called every `every` users and at the end
 */
export async function sendToAll({ users, text, send, onBlocked, onProgress, delayMs = 45, every = 25, wait = sleep }) {
  let sent = 0; let failed = 0;
  for (const [i, u] of users.entries()) {
    try { await send(u.telegram_id, text); sent += 1; } catch (e) {
      failed += 1;
      if (e?.error_code === 403) await onBlocked(u.id);
    }
    if ((i + 1) % every === 0) await onProgress({ sent, failed });
    await wait(delayMs);
  }
  await onProgress({ sent, failed });
  return { sent, failed, total: users.length };
}

/** A sender for a picture post: the picture is uploaded once, then Telegram's file_id is reused for everyone else. */
export function photoSender(sendPhoto, upload) {
  let fileId = null;
  return async (telegramId, caption) => {
    const msg = await sendPhoto(telegramId, fileId ?? upload(), caption ? { caption } : {});
    fileId ??= msg?.photo?.at(-1)?.file_id ?? null;
  };
}
