import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config, assertConfig } from './config.js';
import { pool, query, logError } from './db.js';
import { runMigrations } from './migrate.js';
import { requireAuth, requireAdmin } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/error.js';
import meRoutes from './routes/me.js';
import plansRoutes from './routes/plans.js';
import tasksRoutes from './routes/tasks.js';
import homeRoutes from './routes/home.js';
import statsRoutes from './routes/stats.js';
import zuriRoutes from './routes/zuri.js';
import adminRoutes from './routes/admin.js';
import adminAppRoutes from './routes/adminApp.js';
import { adminAuth } from './middleware/adminAuth.js';
import { markInterrupted } from './services/broadcast.js';
import savingsRoutes from './routes/savings.js';
import focusRoutes from './routes/focus.js';
import memoriesRoutes from './routes/memories.js';
import dreamsRoutes from './routes/dreams.js';
import lettersRoutes from './routes/letters.js';
import premiumRoutes from './routes/premium.js';
import filesRoutes from './routes/files.js';
import { startPublicBot } from './bot/publicBot.js';
import { startAdminBot } from './bot/adminBot.js';
import { checkModel, ownerHint, callModelWithRetry } from './services/zuriCore.js';
import { webhookRoute } from './bot/webhook.js';
import { startNotifier, stopNotifier } from './services/notifier.js';
import { getPublicBot, getAdminBot } from './bot/instances.js';

assertConfig();
await runMigrations();
await markInterrupted();

const app = express();
app.set('trust proxy', 1);
app.use(compression());
app.use(helmet({
  frameguard: false, // Mini Apps are shown inside Telegram's webview
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://telegram.org'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://t.me', 'https://*.telegram.org'],
      connectSrc: ["'self'"],
      frameAncestors: ["'self'", 'https://web.telegram.org', 'https://*.telegram.org'],
    },
  },
}));
app.use(express.json({ limit: '100kb' }));

app.post('/telegram/:name', webhookRoute);

app.get('/health', async (req, res) => {
  try { await query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); }
});

// The admin dashboard has its own sign-in (admin bot), mounted before the public API so it never creates app users.
app.use('/api/admin-app',
  rateLimit({ windowMs: 60_000, limit: 150, standardHeaders: true, legacyHeaders: false }),
  adminAuth({ botToken: config.adminBotToken, ownerIds: config.adminIds, viewerIds: config.viewerIds }),
  adminAppRoutes, notFound);

const api = express.Router();
api.use(rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false }));
api.use(requireAuth);
// Second limit, per logged-in user (the first one above is per IP and runs before login).
api.use(rateLimit({ windowMs: 60_000, limit: 300, keyGenerator: (req) => `u${req.user.id}`, standardHeaders: true, legacyHeaders: false, validate: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Please slow down for a moment.' } } }));
api.use('/me', meRoutes);
api.use('/plans', plansRoutes);
api.use('/tasks', tasksRoutes);
api.use('/home', homeRoutes);
api.use('/', statsRoutes);
api.use('/zuri', zuriRoutes);
api.use('/savings', savingsRoutes);
api.use('/focus', focusRoutes);
api.use('/memories', memoriesRoutes);
api.use('/dreams', dreamsRoutes);
api.use('/letters', lettersRoutes);
api.use('/premium', premiumRoutes);
api.use('/files', filesRoutes);
api.use('/admin', requireAdmin, adminRoutes);
app.use('/api', api, notFound);

// Serve the built Mini App.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'dist');
if (fs.existsSync(dist)) {
  // Vite file names contain a content hash, so /assets can be cached for a year; index.html must always be re-checked.
  app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '1y', immutable: true, index: false }), notFound); // a missing asset is a 404, never the HTML page
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(['/admin', '/admin/'], (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'admin.html')); });
  app.get('*', (req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(dist, 'index.html')); });
}
app.use(errorHandler);

const server = app.listen(config.port, () => console.log(`PLANORA server on :${config.port}`));

// Say in the log whether ZURI is set up, so the owner does not have to guess. Never prints the key.
if (!config.zuri.apiKey) console.warn('ZURI: not connected. Set GEMINI_API_KEY or ANTHROPIC_API_KEY.');
else checkModel(config.zuri).then((code) => (code
  ? console.error(`ZURI check failed [${code}]: ${ownerHint(code, config.zuri.provider)}`)
  : console.log(`ZURI: ${config.zuri.provider} API key accepted, model ${config.zuri.model} is available.`)));

// In production, ask for one tiny real reply at start-up and log the result, so a broken AI is noticed at once.
if (config.isProd && config.zuri.apiKey) {
  const t0 = Date.now();
  callModelWithRetry({ ...config.zuri, system: 'Reply with one short sentence.', maxTokens: 500, messages: [{ role: 'user', content: 'Say hello.' }] })
    .then(() => console.log(`ZURI self-test: real reply received in ${Date.now() - t0} ms`))
    .catch((e) => console.error(`ZURI self-test failed [${e.code}]: ${ownerHint(e.code, config.zuri.provider)}`));
}

if (config.botToken) {
  startPublicBot().catch((e) => { console.error('Public bot failed to start:', e.message); logError('bot-start', e); });
  startNotifier(); // reminders and letters do not depend on the bot having finished its start-up calls (sends are skipped until it is up)
} else console.warn('BOT_TOKEN not set: public bot disabled.');
if (config.adminBotToken) startAdminBot().catch((e) => { console.error('Admin bot failed to start:', e.message); logError('admin-bot-start', e); });
else console.warn('ADMIN_BOT_TOKEN not set: admin bot disabled.');

// Never let a stray rejected promise take the whole server down silently: record it and keep serving.
process.on('unhandledRejection', (reason) => { console.error('Unhandled rejection:', reason); logError('unhandled-rejection', reason); });

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  stopNotifier();
  await Promise.allSettled([getPublicBot()?.stop(), getAdminBot()?.stop()]);
  server.close();
  await pool.end().catch(() => {});
  process.exit(0);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, shutdown);
