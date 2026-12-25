import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { str, ymd, idOf, imageId } from '../validate.js';
import { localNow } from '../services/dates.js';
import { assertOwnsImage, deleteImages } from '../services/uploads.js';

const router = Router();
const body = { title: str(100, 1), body: str(4000).default(''), category: str(30, 1).default('moments'), date: ymd, photoId: imageId.nullable().optional() };
const map = (m) => ({ id: m.id, title: m.title, body: m.body, category: m.category, date: m.memory_date, photoId: m.photo_id });
const PAGE = 20;

// Newest first, keyset pagination: (date, id) cursor keeps pages fast however many memories exist.
router.get('/', asyncHandler(async (req, res) => {
  const q = z.object({ cursor: z.string().regex(/^\d{4}-\d{2}-\d{2}\|\d{1,15}$/).optional(), category: str(30).optional() }).parse(req.query);
  const [cd, cid] = q.cursor ? q.cursor.split('|') : [null, null];
  const { rows } = await query(
    `SELECT * FROM memories WHERE user_id=$1 AND ($2::text IS NULL OR category=$2)
        AND ($3::date IS NULL OR (memory_date, id) < ($3::date, $4::bigint))
      ORDER BY memory_date DESC, id DESC LIMIT ${PAGE + 1}`, [req.user.id, q.category || null, cd, cid]);
  const page = rows.slice(0, PAGE);
  const last = page[page.length - 1];
  const out = { memories: page.map(map), nextCursor: rows.length > PAGE ? `${last.memory_date}|${last.id}` : null };
  if (!q.cursor) out.categories = (await query('SELECT category, COUNT(*)::int AS n FROM memories WHERE user_id=$1 GROUP BY category ORDER BY n DESC', [req.user.id])).rows;
  res.json(out);
}));

router.post('/', asyncHandler(async (req, res) => {
  const b = z.object(body).parse(req.body);
  if (b.date > localNow(req.user.timezone).date) throw new HttpError(400, 'VALIDATION', 'A memory cannot be dated in the future.');
  await assertOwnsImage(req.user.id, b.photoId);
  const { rows } = await query('INSERT INTO memories (user_id, title, body, category, memory_date, photo_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [req.user.id, b.title, b.body, b.category, b.date, b.photoId || null]);
  res.status(201).json({ memory: map(rows[0]) });
}));

async function owned(req) {
  const { rows } = await query('SELECT * FROM memories WHERE id=$1 AND user_id=$2', [idOf(req.params.id), req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Memory not found.');
  return rows[0];
}

router.patch('/:id', asyncHandler(async (req, res) => {
  const m = await owned(req);
  const b = z.object(body).partial().strict().parse(req.body);
  if (b.date && b.date > localNow(req.user.timezone).date) throw new HttpError(400, 'VALIDATION', 'A memory cannot be dated in the future.');
  if ('photoId' in b) await assertOwnsImage(req.user.id, b.photoId);
  const { rows } = await query(
    `UPDATE memories SET title=COALESCE($2,title), body=COALESCE($3,body), category=COALESCE($4,category), memory_date=COALESCE($5,memory_date),
        photo_id = CASE WHEN $6::boolean THEN $7 ELSE photo_id END WHERE id=$1 RETURNING *`,
    [m.id, b.title ?? null, b.body ?? null, b.category ?? null, b.date ?? null, 'photoId' in b, b.photoId || null]);
  if ('photoId' in b && m.photo_id && m.photo_id !== (b.photoId || null)) await deleteImages(req.user.id, [m.photo_id]);
  res.json({ memory: map(rows[0]) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const m = await owned(req);
  await query('DELETE FROM memories WHERE id=$1', [m.id]);
  await deleteImages(req.user.id, [m.photo_id]);
  res.json({ ok: true });
}));

export default router;
