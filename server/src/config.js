import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { parseIds, parseDays } from './services/ids.js';

// The start scripts run inside server/, so point at the project-root .env explicitly (real environment variables win).
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const env = process.env;
const int = (v, d) => { const n = Number.parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : d; };
const isProd = env.NODE_ENV === 'production';
// Values pasted on a phone often pick up spaces, line breaks or quotes.
const secret = (v) => (v || '').trim().replace(/^["']+|["']+$/g, '').trim();

// Telegram only accepts https links for Mini App buttons and webhooks.
function httpsUrl(value) {
  const url = (value || '').trim().replace(/\/+$/, '');
  if (!url || /^https:\/\//i.test(url)) return url;
  console.warn('NOTE: PUBLIC_URL must start with https:// and is being ignored.');
  return '';
}

export const config = {
  isProd,
  port: Number(env.PORT || 3000),
  databaseUrl: env.DATABASE_URL,
  // DATABASE_SSL: 'verify' (check the server certificate; use DATABASE_CA_CERT for a private CA), 'no-verify' (encrypted, certificate not checked) or 'off'.
  // Default: 'no-verify' in production for hosted databases, 'off' locally.
  databaseSsl: (env.DATABASE_SSL || '').toLowerCase(),
  databaseCaCert: (env.DATABASE_CA_CERT || '').replace(/\\n/g, '\n'),
  // How long the minimal payment ledger is kept after the account is deleted. 0 = keep until you remove it yourself.
  paymentRecordDays: parseDays(env.PAYMENT_RECORD_RETENTION_DAYS, 2555),
  publicUrl: httpsUrl(env.PUBLIC_URL || env.RENDER_EXTERNAL_URL),
  // 'polling' (default, works anywhere) or 'webhook' (Telegram calls PUBLIC_URL/telegram/...).
  telegramMode: env.TELEGRAM_MODE === 'webhook' ? 'webhook' : 'polling',
  botToken: env.BOT_TOKEN || '',
  adminBotToken: env.ADMIN_BOT_TOKEN || '',
  // Only numeric Telegram ids count. Anything else in the variable is ignored.
  adminIds: parseIds(env.ADMIN_TELEGRAM_IDS),
  // Optional: these ids can open the admin dashboard but cannot change anything.
  viewerIds: parseIds(env.ADMIN_VIEWER_IDS),
  // Telegram ids of ZURI's creator (Diana Alemayehu). Recognition is based on the verified Telegram login only, never on a typed name.
  creatorIds: parseIds(env.CREATOR_TELEGRAM_IDS),
  // Never active in production.
  devAuthBypass: !isProd && env.DEV_AUTH_BYPASS === 'true',
  premium: { monthlyStars: int(env.PREMIUM_MONTHLY_STARS, 250), yearlyStars: int(env.PREMIUM_YEARLY_STARS, 2000) },
  uploads: { maxBytes: 2 * 1024 * 1024, maxTotalBytes: 80 * 1024 * 1024 },
  // GEMINI_API_KEY switches ZURI to Google Gemini. Remove it to go back to Claude (ANTHROPIC_API_KEY).
  zuri: secret(env.GEMINI_API_KEY)
    ? { provider: 'gemini', apiKey: secret(env.GEMINI_API_KEY), model: secret(env.GEMINI_MODEL) || 'gemini-3.8-flash' }
    : { provider: 'anthropic', apiKey: secret(env.ANTHROPIC_API_KEY), model: secret(env.ZURI_MODEL) || 'claude-sonnet-5-5' },
};

export function assertConfig() {
  const problems = [];
  if (!config.databaseUrl) problems.push('DATABASE_URL is required');
  if (!config.botToken && !config.devAuthBypass) {
    problems.push('BOT_TOKEN is required (it is used to verify Telegram logins). For local browser testing set DEV_AUTH_BYPASS=true');
  }
  if (config.devAuthBypass && /^https:/i.test(config.publicUrl)) {
    problems.push('DEV_AUTH_BYPASS=true cannot be combined with an https PUBLIC_URL: it disables Telegram login checks. Remove it on any real deployment');
  }
  if (config.telegramMode === 'webhook' && !config.publicUrl) problems.push('TELEGRAM_MODE=webhook needs an https PUBLIC_URL');
  if (config.isProd && config.adminIds.length === 0) console.warn('NOTE: ADMIN_TELEGRAM_IDS is empty, so nobody can use the admin bot or admin API.');
  if (config.isProd && !config.creatorIds.length) console.warn('NOTE: CREATOR_TELEGRAM_IDS is empty, so ZURI will not recognise her creator.');
  if (config.devAuthBypass) console.warn('WARNING: DEV_AUTH_BYPASS is on. Anyone who can reach this server is logged in as a test user.');
  if (problems.length) throw new Error('Configuration error:\n - ' + problems.join('\n - '));
}
