import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { saveImage, getOwnedImage } from '../services/uploads.js';
import { imageId } from '../validate.js';

const router = Router();
const limiter = rateLimit({ windowMs: 60_000, limit: 20, keyGenerator: (req) => `u${req.user.id}`, standardHeaders: true, legacyHeaders: false, validate: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Please wait a moment.' } } });

// The app resizes photos on the phone first; the server still checks size and the real file signature.
router.post('/', limiter, express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: config.uploads.maxBytes }), asyncHandler(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(415, 'BAD_IMAGE', 'Only JPEG, PNG or WebP images are accepted.');
  res.status(201).json({ id: await saveImage(req.user, req.body) });
}));

// Images need the Authorization header, so the app fetches them as blobs. Other users get a 404.
router.get('/:id', asyncHandler(async (req, res) => {
  const id = imageId.safeParse(req.params.id);
  const img = id.success ? await getOwnedImage(req.user.id, id.data) : null;
  if (!img) throw new HttpError(404, 'NOT_FOUND', 'Image not found.');
  res.set({ 'Content-Type': img.mime, 'Cache-Control': 'private, max-age=31536000, immutable', 'Content-Disposition': 'inline' });
  res.send(img.data);
}));

export default router;
