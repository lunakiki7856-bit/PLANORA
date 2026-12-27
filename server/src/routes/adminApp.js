// API for the admin Mini App, mounted at /api/admin-app behind adminAuth (see middleware/adminAuth.js).
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { idOf, str } from '../validate.js';
import * as data from '../services/adminQueries.js';
import { adminHealth, recentErrors } from '../services/adminData.js';
import { getSettings, saveSettings, refresh, DEFAULTS } from '../services/settings.js';
import { startBroadcast, countAudience, AUDIENCES } from '../services/broadcast.js';
import { refundPayment } from '../services/premium.js';
import { getPublicBot, getAdminBot } from '../bot/instances.js';
import { checkModel, callModelWithRetry, ownerHint } from '../services/zuriCore.js';
import { redact } from '../services/redact.js';

const router = Router();
const h = asyncHandler;
const perAdmin = (limit, message) => rateLimit({ windowMs: 60_000, limit, keyGenerator: (req) => `a${req.admin.id}`, standardHeaders: true, legacyHeaders: false, validate: false,
  message: { error: { code: 'RATE_LIMITED', message } } });
router.use(perAdmin(120, 'Too many requests. Wait a minute.'));
const careful = perAdmin(5, 'Wait a minute before trying this again.');

export const audit = (adminId, action, target = '', details = {}) =>
  query('INSERT INTO admin_audit_log (admin_id, action, target, details) VALUES ($1,$2,$3,$4)', [adminId, action, String(target).slice(0, 100), JSON.stringify(details)]);

const clean = (rows) => rows.map((r) => ({ ...r, message: redact(r.message) }));

router.get('/me', h(async (req, res) => {
  await audit(req.admin.id, 'opened dashboard');
  res.json({ admin: req.admin });
}));

router.get('/overview', h(async (req, res) => res.json({ ...(await data.overview()), health: await adminHealth() })));
router.get('/analytics', h(async (req, res) => {
  const { days } = z.object({ days: z.coerce.number().int().min(7).max(90).default(30) }).parse(req.query);
  res.json(await data.analytics(days));
}));

/* ---------- Users ---------- */
router.get('/users', h(async (req, res) => {
  const p = z.object({ q: str(60).default(''), filter: z.enum(['all', 'active', 'premium', 'suspended']).default('all'), page: z.coerce.number().int().min(1).max(10000).default(1) }).parse(req.query);
  res.json(await data.searchUsers(p));
}));

async function findUser(req) {
  const found = await data.userDetail(idOf(req.params.id));
  if (!found) throw new HttpError(404, 'NOT_FOUND', 'User not found.');
  return found;
}
router.get('/users/:id', h(async (req, res) => res.json(await findUser(req))));

router.post('/users/:id/suspend', h(async (req, res) => {
  const { reason } = z.object({ reason: str(200).default(''), confirm: z.literal(true) }).parse(req.body);
  const { user } = await findUser(req);
  const tg = String(user.telegram_id);
  if ((config.adminIds.includes(tg) || config.creatorIds.includes(tg))) throw new HttpError(400, 'PROTECTED', 'An administrator or the creator cannot be suspended.');
  await query('INSERT INTO suspensions (telegram_id, reason, suspended_by) VALUES ($1,$2,$3) ON CONFLICT (telegram_id) DO NOTHING', [user.telegram_id, reason, req.admin.id]);
  refresh();
  await audit(req.admin.id, 'suspended user', user.telegram_id, { reason });
  res.json(await findUser(req));
}));

router.post('/users/:id/restore', h(async (req, res) => {
  z.object({ confirm: z.literal(true) }).parse(req.body);
  const { user } = await findUser(req);
  await query('DELETE FROM suspensions WHERE telegram_id=$1', [user.telegram_id]);
  refresh();
  await audit(req.admin.id, 'restored user', user.telegram_id);
  res.json(await findUser(req));
}));

/* ---------- ZURI ---------- */
const activeModel = (s) => s.zuriModel || config.zuri.model;
router.get('/zuri', h(async (req, res) => {
  const s = await getSettings();
  const stats = await data.zuriStats();
  res.json({ ...stats, failures: clean(stats.failures), provider: config.zuri.provider, model: activeModel(s),
    configured: Boolean(config.zuri.apiKey), enabled: s.zuriEnabled, freeDaily: s.zuriFreeDaily, premiumDaily: s.zuriPremiumDaily, modelOverride: s.zuriModel });
}));

// Asks the real AI for a tiny reply, so "working" is never claimed without an actual answer.
router.post('/zuri/test', careful, h(async (req, res) => {
  const s = await getSettings();
  const model = activeModel(s);
  let result;
  if (!config.zuri.apiKey) result = { ok: false, problem: 'No AI key is set on the server.' };
  else {
    const t0 = Date.now();
    try {
      await callModelWithRetry({ ...config.zuri, model, system: 'Reply with one short friendly sentence.', maxTokens: 500, messages: [{ role: 'user', content: 'Say hello.' }] });
      result = { ok: true, ms: Date.now() - t0 };
    } catch (e) {
      result = { ok: false, code: e.code || 'PROVIDER', problem: ownerHint(e.code, config.zuri.provider), ms: Date.now() - t0 };
    }
  }
  await audit(req.admin.id, 'tested ZURI', model, { ok: result.ok });
  res.json({ ...result, model, enabled: s.zuriEnabled });
}));

/* ---------- Premium ---------- */
router.get('/premium', h(async (req, res) => res.json(await data.premiumData())));
router.post('/premium/refund', careful, h(async (req, res) => {
  const { chargeId } = z.object({ chargeId: str(200, 1), confirm: z.literal(true) }).parse(req.body);
  const r = await refundPayment(chargeId);
  await audit(req.admin.id, 'refunded payment', chargeId, { stars: r.stars, alreadyRefunded: Boolean(r.alreadyRefunded) });
  res.json(r);
}));

/* ---------- Announcements ---------- */
const announcement = z.object({ text: str(3500, 1), audience: z.enum(Object.keys(AUDIENCES)).default('all') });
const AUDIENCE_LABELS = Object.fromEntries(Object.entries(AUDIENCES).map(([k, v]) => [k, v.label]));
router.get('/announcements', h(async (req, res) => {
  const { rows } = await query('SELECT id, text, audience, total, sent, failed, status, created_at FROM broadcasts ORDER BY id DESC LIMIT 30');
  res.json({ announcements: rows, audiences: AUDIENCE_LABELS, botReady: Boolean(getPublicBot()) });
}));

router.post('/announcements/preview', h(async (req, res) => {
  const b = announcement.parse(req.body);
  res.json({ ...b, recipients: await countAudience(b.audience) });
}));

router.post('/announcements/test', careful, h(async (req, res) => {
  const { text } = announcement.parse(req.body);
  const bot = getPublicBot();
  if (!bot) throw new HttpError(503, 'BOT_OFFLINE', 'The public bot is not running.');
  try { await bot.api.sendMessage(req.admin.id, text); } catch { throw new HttpError(400, 'NOT_SENT', 'Could not send. Open the public PLANORA bot and press Start first.'); }
  res.json({ ok: true });
}));

router.post('/announcements', careful, h(async (req, res) => {
  const b = announcement.extend({ clientKey: z.string().regex(/^[A-Za-z0-9-]{8,64}$/), confirm: z.literal(true) }).parse(req.body);
  const dup = await query(
    "SELECT 1 FROM broadcasts WHERE client_key=$1 OR (text=$2 AND audience=$3 AND created_at > now() - interval '10 minutes')", [b.clientKey, b.text, b.audience]);
  if (dup.rowCount) throw new HttpError(409, 'DUPLICATE', 'This announcement was already sent. Change the text or wait 10 minutes.');
  const r = await startBroadcast(b.text, req.admin.id, () => {}, null, { audience: b.audience, clientKey: b.clientKey });
  await audit(req.admin.id, 'sent announcement', r.id, { audience: b.audience, recipients: r.total });
  res.status(202).json(r);
}));

/* ---------- System ---------- */
const migrationsDir = fileURLToPath(new URL('../../migrations', import.meta.url));
const botCheck = async (bot) => {
  if (!bot) return { ok: false, detail: 'not started' };
  try {
    const me = await bot.api.getMe(undefined, AbortSignal.timeout(8000));
    const hook = await bot.api.getWebhookInfo(AbortSignal.timeout(8000));
    return { ok: true, username: me.username, pending: hook.pending_update_count, lastError: hook.last_error_message ? redact(hook.last_error_message) : null };
  } catch (e) {
    return { ok: false, detail: redact(e.message).slice(0, 150) };
  }
};
router.get('/system', h(async (req, res) => {
  const s = await getSettings();
  const [health, publicBot, adminBot, applied, errors] = await Promise.all([
    adminHealth(), botCheck(getPublicBot()), botCheck(getAdminBot()),
    query('SELECT name, applied_at FROM schema_migrations ORDER BY name'), recentErrors(25),
  ]);
  const problem = config.zuri.apiKey ? await checkModel({ ...config.zuri, model: activeModel(s) }) : 'NOT_CONFIGURED';
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'));
  const done = new Set(applied.rows.map((r) => r.name));
  res.json({
    health, publicBot, adminBot,
    zuri: { ok: !problem, detail: problem ? ownerHint(problem, config.zuri.provider) : 'Key and model accepted' },
    version: (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7),
    migrations: { applied: applied.rows, pending: files.filter((f) => !done.has(f)) },
    errors: clean(errors),
  });
}));

/* ---------- Settings and audit log ---------- */
router.get('/settings', h(async (req, res) => res.json({
  settings: await getSettings(),
  admins: [...config.adminIds.map((id) => ({ id, role: 'owner' })), ...config.viewerIds.map((id) => ({ id, role: 'viewer' }))],
  app: { url: config.publicUrl, telegramMode: config.telegramMode, monthlyStars: config.premium.monthlyStars, yearlyStars: config.premium.yearlyStars },
})));

const settingsPatch = z.object({
  maintenanceOn: z.boolean(), maintenanceMessage: str(300),
  zuriEnabled: z.boolean(), zuriModel: z.string().trim().regex(/^[A-Za-z0-9._-]{0,60}$/),
  zuriFreeDaily: z.number().int().min(0).max(1000), zuriPremiumDaily: z.number().int().min(0).max(5000),
  notifyPayments: z.boolean(), notifyZuriFailures: z.boolean(), userReminders: z.boolean(),
}).partial().strict();

router.patch('/settings', h(async (req, res) => {
  const patch = settingsPatch.parse(req.body);
  if (patch.zuriModel && patch.zuriModel !== DEFAULTS.zuriModel) {
    if (!config.zuri.apiKey || (await checkModel({ ...config.zuri, model: patch.zuriModel }))) {
      throw new HttpError(400, 'BAD_MODEL', 'The AI provider did not accept that model. Nothing was changed.');
    }
  }
  const settings = await saveSettings(patch, req.admin.id);
  await audit(req.admin.id, 'changed settings', Object.keys(patch).join(', '), patch);
  res.json({ settings });
}));

router.get('/audit', h(async (req, res) => {
  const { rows } = await query('SELECT id, admin_id, action, target, details, created_at FROM admin_audit_log ORDER BY id DESC LIMIT 100');
  res.json({ entries: rows });
}));

export default router;
