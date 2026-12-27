import { Bot, InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { logError, query } from '../db.js';
import { adminStats, adminHealth, recentErrors, userGrowth } from '../services/adminData.js';
import { setAdminBot } from './instances.js';
import { useWebhook } from './webhook.js';
import { startBroadcast } from '../services/broadcast.js';
import { refundPayment } from '../services/premium.js';
import { botState } from '../services/adminData.js';

const pending = new Map(); // adminId -> { text, fileId } awaiting confirmation

export async function startAdminBot() {
  const bot = new Bot(config.adminBotToken);
  setAdminBot(bot);
  bot.catch(async (err) => { console.error('Admin bot error', err.error); await logError('admin-bot', err.error); });

  // Server-side authorization: anyone not on the allow-list is silently ignored.
  bot.use(async (ctx, next) => { if (ctx.from && config.adminIds.includes(String(ctx.from.id))) await next(); });

  const dashboard = () => (config.publicUrl ? { reply_markup: new InlineKeyboard().webApp('Open Admin Dashboard', `${config.publicUrl}/admin`) } : {});
  bot.command('start', (ctx) => ctx.reply(`Welcome to PLANORA admin, ${ctx.from.first_name || ''}.\nOpen the dashboard below, or type /help for the chat commands.`, dashboard()));
  bot.command('dashboard', (ctx) => ctx.reply(config.publicUrl ? 'Your dashboard:' : 'The app address is not set on the server.', dashboard()));

  bot.command('help', (ctx) => ctx.reply('PLANORA admin\n/dashboard - open the dashboard\n/stats - users and usage\n/health - system health\n/errors - recent errors\n/growth - new users per day\n/broadcast <text> - message all users\nSend a picture (with a caption) to post it to all users\n/refund <charge_id> - refund a Stars payment\n/unmatched - payments not applied to an account'));

  bot.command('stats', async (ctx) => {
    const s = await adminStats();
    await ctx.reply(
      `Users: ${s.total} (blocked bot: ${s.blocked})\nNew: ${s.new_24h} in 24h, ${s.new_7d} in 7d\nActive: ${s.active_24h} in 24h, ${s.active_7d} in 7d\n` +
      `Plans: ${s.plans}\nTasks: ${s.tasks} (${s.tasks_done} completed)\nZURI questions (24h): ${s.zuri_24h}\nFocus sessions: ${s.focus_sessions}\nFuture Me letters delivered: ${s.letters_delivered}\nPremium active: ${s.premium_active} (Stars received, all time: ${s.stars_total})\nErrors (24h): ${s.errors_24h}\n\nOnly totals are shown. Private plans and conversations are not accessible here.`);
  });

  bot.command('growth', async (ctx) => {
    const rows = await userGrowth(14);
    await ctx.reply('New users per day\n' + rows.map((r) => `${r.day.slice(5)}  ${'#'.repeat(Math.min(r.n, 30))} ${r.n}`).join('\n'));
  });

  bot.command('health', async (ctx) => {
    const h = await adminHealth();
    await ctx.reply(
      `Status: ${h.ok ? 'OK' : 'DATABASE PROBLEM'}\nDB latency: ${h.dbLatencyMs} ms\nUptime: ${Math.round(h.uptimeSeconds / 60)} min\nMemory: ${h.memoryMb} MB\n` +
      `Public bot: ${h.publicBot ? 'running' : 'off'}\nZURI AI: ${h.zuriConfigured ? 'connected' : 'not configured'}\nApp URL: ${h.publicUrlSet ? 'set' : 'missing'}`);
  });

  bot.command('errors', async (ctx) => {
    const rows = await recentErrors(8);
    await ctx.reply(rows.length ? rows.map((r) => `#${r.id} [${r.source}] ${new Date(r.created_at).toISOString().slice(0, 16)}\n${r.message}`).join('\n\n') : 'No errors recorded.');
  });

  bot.command('broadcast', async (ctx) => {
    const text = ctx.match.trim();
    if (!text) return ctx.reply('Usage: /broadcast Your announcement');
    pending.set(ctx.from.id, { text });
    await ctx.reply(`Send this to all users?\n\n${text}`, { reply_markup: new InlineKeyboard().text('Send', 'bc:yes').text('Cancel', 'bc:no') });
  });

  // A picture sent to the admin bot (as a photo or an image file) can be posted to all users after confirmation.
  bot.on(['message:photo', 'message:document'], async (ctx) => {
    const doc = ctx.message.document;
    if (doc && !/^image\/(png|jpe?g)$/.test(doc.mime_type || '')) return ctx.reply('Please send a JPG or PNG picture.');
    const file = doc || ctx.message.photo.at(-1);
    if (file.file_size > 10 * 1024 * 1024) return ctx.reply('That picture is over 10 MB. Please send a smaller one.');
    const text = (ctx.message.caption || '').replace(/^\/broadcast(@\w+)?\s*/, '').trim();
    pending.set(ctx.from.id, { text, fileId: file.file_id });
    await ctx.reply(`Post this picture to all users?${text ? `\n\nCaption:\n${text}` : ' (no caption)'}`,
      { reply_markup: new InlineKeyboard().text('Send', 'bc:yes').text('Cancel', 'bc:no') });
  });

  // The public bot cannot use the admin bot's file_id, so the picture is downloaded and uploaded again.
  const download = async (fileId) => {
    const file = await bot.api.getFile(fileId);
    const res = await fetch(`https://api.telegram.org/file/bot${config.adminBotToken}/${file.file_path}`);
    if (!res.ok) throw new Error('Could not download the picture. Please send it again.');
    return Buffer.from(await res.arrayBuffer());
  };

  bot.callbackQuery(['bc:yes', 'bc:no'], async (ctx) => {
    const post = pending.get(ctx.from.id);
    pending.delete(ctx.from.id);
    await ctx.answerCallbackQuery();
    if (ctx.callbackQuery.data === 'bc:no' || !post) return ctx.editMessageText('Cancelled.');
    try {
      const adminChat = ctx.from.id;
      const photo = post.fileId ? await download(post.fileId) : null;
      const r = await startBroadcast(post.text, adminChat, (done) => {
        const msg = done.error ? `Broadcast stopped: ${done.error}` : `Broadcast finished. Delivered: ${done.sent}, failed: ${done.failed}, total: ${done.total}.`;
        bot.api.sendMessage(adminChat, msg).catch(() => {});
      }, photo);
      await ctx.editMessageText(`Sending to ${r.total} users in the background. I will message you when it is done.`);
    } catch (e) {
      await ctx.editMessageText(`Broadcast not started: ${e.message}`);
    }
  });

  // /refund <charge_id> refunds a Telegram Stars payment and takes the Premium time it granted away.
  bot.command('refund', async (ctx) => {
    const chargeId = ctx.match.trim();
    if (!chargeId || /\s/.test(chargeId)) return ctx.reply('Usage: /refund <telegram_payment_charge_id>');
    try {
      const r = await refundPayment(chargeId);
      await ctx.reply(r.alreadyRefunded ? 'That payment was already refunded.' : `Refunded ${r.stars} Stars.`);
    } catch (e) {
      await ctx.reply(`Refund failed: ${e.message}`);
    }
  });

  bot.command('unmatched', async (ctx) => {
    const { rows } = await query('SELECT charge_id, stars, paid_at FROM payment_ledger WHERE applied = FALSE AND refunded_at IS NULL ORDER BY id DESC LIMIT 10');
    await ctx.reply(rows.length ? 'Payments received but not applied to any account (use /refund <charge_id>):\n' + rows.map((r) => `${r.charge_id} - ${r.stars} Stars - ${new Date(r.paid_at).toISOString().slice(0, 10)}`).join('\n') : 'No unmatched payments.');
  });

  // The "/" menu inside Telegram. A failure here must not stop the bot.
  try {
    await bot.api.setMyCommands([
      { command: 'dashboard', description: 'Open Admin Dashboard' }, { command: 'stats', description: 'Users and usage' }, { command: 'growth', description: 'New users per day' },
      { command: 'health', description: 'System health' }, { command: 'errors', description: 'Recent errors' },
      { command: 'broadcast', description: 'Message all users' }, { command: 'unmatched', description: 'Unmatched payments' },
      { command: 'help', description: 'All commands' },
    ]);
  } catch (e) {
    console.error('Could not set admin bot commands:', e.message);
    await logError('admin-bot-setup', e);
  }

  if (config.telegramMode === 'webhook') {
    await useWebhook('admin', bot, config.adminBotToken);
    botState.admin = true;
    console.log('Admin bot ready (webhook)');
  } else {
    // A failed long-poll (for example a second instance polling with the same token) must be reported, not crash the process.
    bot.start({ onStart: (me) => { botState.admin = true; console.log(`Admin bot @${me.username} running`); } })
      .catch(async (e) => { botState.admin = false; console.error('Admin bot stopped:', e.message); await logError('admin-bot', e); });
  }
  return bot;
}
