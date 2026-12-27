import { Bot, InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { query, logError } from '../db.js';
import { bt, geminiPrivacy } from './text.js';
import { useWebhook } from './webhook.js';
import { localNow } from '../services/dates.js';
import { isSuspended } from '../services/settings.js';
import { getStats } from '../services/gamification.js';
import { setPublicBot } from './instances.js';
import { botState } from '../services/adminData.js';
import { registerPayments } from '../services/premium.js';
import { isPremium } from '../services/premiumCore.js';

const appKeyboard = (lang) => (config.publicUrl ? new InlineKeyboard().webApp(bt(lang).open, config.publicUrl) : undefined);

async function findUser(ctx) {
  const { rows } = await query('SELECT * FROM users WHERE telegram_id=$1', [ctx.from.id]);
  return rows[0] || null;
}

export async function startPublicBot() {
  const bot = new Bot(config.botToken);
  setPublicBot(bot);

  bot.catch(async (err) => { console.error('Public bot error', err.error); await logError('bot', err.error); });

  // Suspended accounts get no data commands. Payments, terms and support keep working.
  bot.use(async (ctx, next) => {
    const command = ctx.message?.text?.match(/^\/(\w+)/)?.[1];
    if (command && !['paysupport', 'terms', 'privacy'].includes(command) && ctx.from && (await isSuspended(ctx.from.id))) {
      return ctx.reply('This account is suspended. / ይህ መለያ ታግዷል።');
    }
    return next();
  });

  // Registered users only for data commands; /start and /help work for everyone.
  bot.command('start', async (ctx) => {
    const lang = (await findUser(ctx))?.language || 'en';
    await ctx.reply(bt(lang).welcome(ctx.from.first_name || ''), { reply_markup: appKeyboard(lang) });
    if (!config.publicUrl) await ctx.reply(bt(lang).noUrl);
  });
  bot.command('app', async (ctx) => {
    const lang = (await findUser(ctx))?.language || 'en';
    await ctx.reply(config.publicUrl ? bt(lang).openHint : bt(lang).noUrl, { reply_markup: appKeyboard(lang) });
  });
  bot.command('help', async (ctx) => ctx.reply(bt((await findUser(ctx))?.language || 'en').help));

  const withUser = (handler) => async (ctx) => {
    const user = await findUser(ctx);
    if (!user) return ctx.reply(bt('en').needStart + '\n' + bt('am').needStart, { reply_markup: appKeyboard('en') });
    return handler(ctx, user, bt(user.language));
  };

  bot.command('plans', withUser(async (ctx, u, T) => {
    const { rows } = await query(
      `SELECT p.title, COUNT(t.id)::int total, COUNT(t.completed_at)::int done
         FROM plans p LEFT JOIN tasks t ON t.plan_id=p.id WHERE p.user_id=$1 AND p.status='active'
        GROUP BY p.id ORDER BY p.created_at DESC LIMIT 10`, [u.id]);
    if (!rows.length) return ctx.reply(T.noPlans, { reply_markup: appKeyboard(u.language) });
    await ctx.reply(`${T.plansTitle}\n` + rows.map((r) => `- ${r.title} (${r.done}/${r.total})`).join('\n'), { reply_markup: appKeyboard(u.language) });
  }));

  bot.command('today', withUser(async (ctx, u, T) => {
    const today = localNow(u.timezone).date;
    const { rows } = await query(
      `SELECT title, completed_at IS NOT NULL AS done, due_date < $2 AS overdue FROM tasks
        WHERE user_id=$1 AND (due_date=$2 OR (due_date<$2 AND completed_at IS NULL)) ORDER BY due_date, id LIMIT 30`, [u.id, today]);
    if (!rows.length) return ctx.reply(T.noToday, { reply_markup: appKeyboard(u.language) });
    await ctx.reply(`${T.todayTitle}\n` + rows.map((r) => `${r.done ? '[x]' : '[ ]'} ${r.title}${r.overdue ? ` (${T.overdue})` : ''}`).join('\n'), { reply_markup: appKeyboard(u.language) });
  }));

  bot.command('progress', withUser(async (ctx, u, T) => {
    const s = await getStats(u);
    await ctx.reply(T.progress(s.tasksDone, s.tasksTotal, s.streak), { reply_markup: appKeyboard(u.language) });
  }));
  registerPayments(bot);
  bot.command('premium', withUser(async (ctx, u, T) => ctx.reply(T.premiumInfo(isPremium(u), u.premium_until ? new Date(u.premium_until).toISOString().slice(0, 10) : ''), { reply_markup: appKeyboard(u.language) })));
  // Telegram requires every bot that sells things to answer /paysupport and to offer its terms.
  bot.command('paysupport', async (ctx) => ctx.reply(bt((await findUser(ctx))?.language || 'en').paysupport));
  bot.command('privacy', async (ctx) => {
    const user = await findUser(ctx);
    const lang = user?.language || 'en';
    await ctx.reply(bt(lang).privacy + (config.zuri.provider === 'gemini' ? `\n\n${geminiPrivacy(lang, user?.zuri_gender)}` : ''));
  });
  bot.command('terms', async (ctx) => ctx.reply(bt((await findUser(ctx))?.language || 'en').terms));
  bot.command('zuri', withUser(async (ctx, u, T) => ctx.reply(u.zuri_gender === 'male' && T.zuriMale ? T.zuriMale : T.zuri, { reply_markup: appKeyboard(u.language) })));
  bot.command('settings', withUser(async (ctx, u, T) => ctx.reply(T.settings, { reply_markup: appKeyboard(u.language) })));

  // Cosmetic set-up. A failure here must not stop the bot from receiving messages.
  try {
    await bot.api.setMyCommands([
      { command: 'start', description: 'Welcome' }, { command: 'app', description: 'Open PLANORA' },
      { command: 'plans', description: 'Active plans' }, { command: 'today', description: "Today's tasks" },
      { command: 'progress', description: 'Your progress' }, { command: 'zuri', description: 'Talk to ZURI' },
      { command: 'premium', description: 'Premium status' }, { command: 'paysupport', description: 'Payment help' },
      { command: 'terms', description: 'Premium terms' }, { command: 'privacy', description: 'Your data and privacy' }, { command: 'settings', description: 'Settings' }, { command: 'help', description: 'Help' },
    ]);
    if (config.publicUrl) {
      await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'PLANORA', web_app: { url: config.publicUrl } } });
    }
  } catch (e) {
    console.error('Could not set bot commands or menu button:', e.message);
    await logError('bot-setup', e);
  }
  if (config.telegramMode === 'webhook') {
    await useWebhook('public', bot, config.botToken);
    botState.public = true;
    console.log('Public bot ready (webhook)');
  } else {
    // A failed long-poll (for example a second instance polling with the same token) must be reported, not crash the process.
    bot.start({ onStart: (me) => { botState.public = true; console.log(`Public bot @${me.username} running`); } })
      .catch(async (e) => { botState.public = false; console.error('Public bot stopped:', e.message); await logError('bot', e); });
  }
  return bot;
}
