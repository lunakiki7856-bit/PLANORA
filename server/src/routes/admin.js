import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error.js';
import { adminStats, adminHealth, recentErrors } from '../services/adminData.js';
import { str } from '../validate.js';
import { startBroadcast } from '../services/broadcast.js';

const router = Router();
router.get('/stats', asyncHandler(async (req, res) => res.json({ stats: await adminStats() })));
router.get('/health', asyncHandler(async (req, res) => res.json({ health: await adminHealth() })));
router.get('/errors', asyncHandler(async (req, res) => res.json({ errors: await recentErrors(25) })));
router.post('/broadcast', asyncHandler(async (req, res) => {
  const { text } = z.object({ text: str(3500, 1) }).parse(req.body);
  res.status(202).json(await startBroadcast(text, req.user.telegram_id));
}));
export default router;
