import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { str, ymd, idOf } from '../validate.js';
import { limitsFor } from '../services/premiumCore.js';
import { earliestDelivery } from '../services/letterCore.js';

// Letters are strictly private: every query filters on user_id, and a scheduled letter's text is never sent back until it is delivered.
const router = Router();
const fields = { title: str(100, 1), body: str(10000), deliverOn: ymd.nullable() };
const summary = (l) => ({ id: l.id, title: l.title, status: l.status, deliverOn: l.deliver_on, deliveredAt: l.delivered_at, opened: Boolean(l.opened_at), createdAt: l.created_at, updatedAt: l.updated_at });
const full = (l) => ({ ...summary(l), body: l.status === 'scheduled' ? null : l.body, sealed: l.status === 'scheduled' });

router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT id, title, status, deliver_on, delivered_at, opened_at, created_at, updated_at FROM letters WHERE user_id=$1 ORDER BY (status=\'delivered\') DESC, COALESCE(delivered_at, deliver_on::timestamptz, updated_at) DESC LIMIT 200', [req.user.id]);
  res.json({ letters: rows.map(summary), earliest: earliestDelivery(req.user.timezone), limit: limitsFor(req.user).scheduledLetters });
}));

router.get('/unread', asyncHandler(async (req, res) => {
  const { rows: [r] } = await query("SELECT COUNT(*)::int AS n FROM letters WHERE user_id=$1 AND status='delivered' AND opened_at IS NULL", [req.user.id]);
  res.json({ unread: r.n });
}));

async function ownedLetter(req) {
  const { rows } = await query('SELECT * FROM letters WHERE id=$1 AND user_id=$2', [idOf(req.params.id), req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Letter not found.');
  return rows[0];
}

async function assertCanSchedule(req, deliverOn, body, ignoreId = 0) {
  if (!deliverOn) throw new HttpError(400, 'VALIDATION', 'Choose a delivery date.');
  if (deliverOn < earliestDelivery(req.user.timezone)) throw new HttpError(400, 'DATE_TOO_SOON', 'Choose a date from tomorrow onward.');
  if (!body.trim()) throw new HttpError(400, 'VALIDATION', 'Write something first.');
  const { rows: [n] } = await query("SELECT COUNT(*)::int AS n FROM letters WHERE user_id=$1 AND status='scheduled' AND id <> $2", [req.user.id, ignoreId]);
  if (n.n >= limitsFor(req.user).scheduledLetters) throw new HttpError(403, 'LIMIT_LETTERS', 'Scheduled letter limit reached.');
}

router.post('/', asyncHandler(async (req, res) => {
  const b = z.object({ title: fields.title, body: fields.body.default(''), deliverOn: fields.deliverOn.optional(), status: z.enum(['draft', 'scheduled']).default('draft') }).parse(req.body);
  if (b.status === 'scheduled') await assertCanSchedule(req, b.deliverOn, b.body);
  const { rows } = await query('INSERT INTO letters (user_id, title, body, deliver_on, status) VALUES ($1,$2,$3,$4,$5) RETURNING *', [req.user.id, b.title, b.body, b.deliverOn || null, b.status]);
  res.status(201).json({ letter: full(rows[0]) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  let l = await ownedLetter(req);
  if (l.status === 'delivered' && !l.opened_at) {
    l = (await query('UPDATE letters SET opened_at=now() WHERE id=$1 RETURNING *', [l.id])).rows[0];
  }
  res.json({ letter: full(l) });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const l = await ownedLetter(req);
  const b = z.object({ title: fields.title, body: fields.body, deliverOn: fields.deliverOn, status: z.enum(['draft', 'scheduled']) }).partial().strict().parse(req.body);
  if (l.status === 'delivered') throw new HttpError(409, 'LETTER_DELIVERED', 'A delivered letter cannot be changed.');
  if (l.status === 'scheduled' && (b.title !== undefined || b.body !== undefined)) throw new HttpError(409, 'LETTER_SEALED', 'Unseal the letter to edit it.');
  const next = { title: b.title ?? l.title, body: b.body ?? l.body, deliverOn: 'deliverOn' in b ? b.deliverOn : l.deliver_on, status: b.status ?? l.status };
  if (next.status === 'scheduled') await assertCanSchedule(req, next.deliverOn, next.body, l.id);
  const { rows } = await query('UPDATE letters SET title=$2, body=$3, deliver_on=$4, status=$5, updated_at=now() WHERE id=$1 AND status <> \'delivered\' RETURNING *', [l.id, next.title, next.body, next.deliverOn, next.status]);
  if (!rows[0]) throw new HttpError(409, 'LETTER_DELIVERED', 'A delivered letter cannot be changed.');
  res.json({ letter: full(rows[0]) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const l = await ownedLetter(req);
  await query('DELETE FROM letters WHERE id=$1', [l.id]);
  res.json({ ok: true });
}));

export default router;
