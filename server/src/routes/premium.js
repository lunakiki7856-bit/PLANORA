import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../middleware/error.js';
import { premiumStatus, createInvoice } from '../services/premium.js';

const router = Router();
const invoiceLimit = rateLimit({ windowMs: 60_000, limit: 5, keyGenerator: (req) => `u${req.user.id}`, standardHeaders: true, legacyHeaders: false, validate: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Please wait a moment.' } } });

// Status always comes from the database. The app never decides on its own that a payment succeeded.
router.get('/', asyncHandler(async (req, res) => res.json(await premiumStatus(req.user))));

router.post('/invoice', invoiceLimit, asyncHandler(async (req, res) => {
  const { plan } = z.object({ plan: z.enum(['monthly', 'yearly']) }).parse(req.body);
  res.json(await createInvoice(req.user, plan));
}));

export default router;
