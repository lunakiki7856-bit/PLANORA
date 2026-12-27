import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { query } from '../db.js';
import { config } from '../config.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { limitsFor } from '../services/premiumCore.js';
import { chat, zuriConfigured } from '../services/zuri.js';
import { addMemory, listMemories, updateMemory, removeMemory, removeAllMemories, MemoryError, MAX_MEMORIES } from '../services/zuriMemory.js';
import { getSettings } from '../services/settings.js';
import { idOf, str } from '../validate.js';
import { reserveMessage, releaseMessage, usedToday } from '../services/zuriQuota.js';

const router = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: 10, keyGenerator: (req) => `u${req.user.id}`, standardHeaders: true, legacyHeaders: false, validate: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Please wait a moment before asking again.' } } });

router.get('/status', asyncHandler(async (req, res) => {
  res.json({ configured: zuriConfigured(), provider: config.zuri.provider, usedToday: await usedToday(query, req.user.id), dailyLimit: limitsFor(req.user).zuriPerDay });
}));

router.get('/messages', asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT id, role, content, created_at FROM zuri_messages WHERE user_id=$1 ORDER BY id DESC LIMIT 50', [req.user.id]);
  res.json({ messages: rows.reverse() });
}));

router.post('/chat', limiter, asyncHandler(async (req, res) => {
  const { message } = z.object({ message: str(2000, 1) }).parse(req.body);
  if (!(await getSettings()).zuriEnabled) throw new HttpError(503, 'ZURI_DISABLED', 'ZURI is paused for a short time.');
  if (!(await reserveMessage(query, req.user.id, limitsFor(req.user).zuriPerDay))) throw new HttpError(429, 'ZURI_DAILY_LIMIT', 'Daily ZURI limit reached.');
  try {
    res.json(await chat(req.user, message));
  } catch (e) {
    await releaseMessage(query, req.user.id);
    throw e;
  }
}));

router.delete('/messages', asyncHandler(async (req, res) => {
  await query('DELETE FROM zuri_messages WHERE user_id=$1', [req.user.id]);
  res.json({ ok: true });
}));

// Memories: only ever created after the user agrees (a tap in the app) or types one themselves.
const mapMemory = (m) => ({ id: m.id, content: m.content, sensitive: m.sensitive, source: m.source, updatedAt: m.updated_at });
const guard = (fn) => asyncHandler(async (req, res) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof MemoryError) throw new HttpError(e.code === 'MEMORY_LIMIT' ? 403 : 400, e.code, e.message);
    throw e;
  }
});
const body = z.object({ content: z.string(), sensitive: z.boolean().optional() });

router.get('/memories', guard(async (req, res) => res.json({ memories: (await listMemories(query, req.user.id)).map(mapMemory), limit: MAX_MEMORIES })));
router.post('/memories', guard(async (req, res) => {
  const b = body.parse(req.body);
  res.status(201).json({ memory: mapMemory(await addMemory(query, req.user.id, { content: b.content, sensitive: b.sensitive, source: req.get('x-memory-source') === 'user' ? 'user' : 'zuri' })) });
}));
router.patch('/memories/:id', guard(async (req, res) => {
  const m = await updateMemory(query, req.user.id, idOf(req.params.id), body.pick({ content: true }).parse(req.body).content);
  if (!m) throw new HttpError(404, 'NOT_FOUND', 'Memory not found.');
  res.json({ memory: mapMemory(m) });
}));
router.delete('/memories/:id', guard(async (req, res) => {
  if (!(await removeMemory(query, req.user.id, idOf(req.params.id)))) throw new HttpError(404, 'NOT_FOUND', 'Memory not found.');
  res.json({ ok: true });
}));
router.delete('/memories', guard(async (req, res) => res.json({ ok: true, removed: await removeAllMemories(query, req.user.id) })));

export default router;
