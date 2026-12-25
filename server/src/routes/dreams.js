import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { str, ymd, idOf, imageId } from '../validate.js';
import { limitsFor } from '../services/premiumCore.js';
import { assertOwnsImage, deleteImages } from '../services/uploads.js';
import { checkAchievements } from '../services/gamification.js';

const router = Router();
const PAGE = 24;
const boardBody = { title: str(60, 1), description: str(300).default('') };
const dreamBody = {
  boardId: z.number().int().positive().safe(), title: str(100, 1), description: str(1000).default(''), category: str(30, 1).default('personal'),
  targetDate: ymd.nullable().optional(), progress: z.number().int().min(0).max(100).default(0), inspiration: z.boolean().default(false), imageId: imageId.nullable().optional(),
};
const mapBoard = (b) => ({ id: b.id, title: b.title, description: b.description, dreams: b.n ?? 0, achieved: b.done ?? 0, coverId: b.cover ?? null });
const mapDream = (d) => ({ id: d.id, boardId: d.board_id, title: d.title, description: d.description, category: d.category, targetDate: d.target_date,
  progress: d.progress, inspiration: d.is_inspiration, imageId: d.image_id, achievedAt: d.achieved_at });

const BOARDS = `SELECT b.*, COUNT(d.id)::int AS n, COUNT(d.achieved_at)::int AS done,
    (SELECT d2.image_id FROM dreams d2 WHERE d2.board_id=b.id AND d2.image_id IS NOT NULL ORDER BY d2.id DESC LIMIT 1) AS cover
  FROM dream_boards b LEFT JOIN dreams d ON d.board_id=b.id`;

router.get('/boards', asyncHandler(async (req, res) => {
  const { rows } = await query(`${BOARDS} WHERE b.user_id=$1 GROUP BY b.id ORDER BY b.created_at`, [req.user.id]);
  res.json({ boards: rows.map(mapBoard), limit: limitsFor(req.user).dreamBoards });
}));

router.post('/boards', asyncHandler(async (req, res) => {
  const b = z.object(boardBody).parse(req.body);
  const { rows: [n] } = await query('SELECT COUNT(*)::int AS n FROM dream_boards WHERE user_id=$1', [req.user.id]);
  if (n.n >= limitsFor(req.user).dreamBoards) throw new HttpError(403, 'LIMIT_BOARDS', 'Board limit reached.');
  const { rows } = await query('INSERT INTO dream_boards (user_id, title, description) VALUES ($1,$2,$3) RETURNING *', [req.user.id, b.title, b.description]);
  res.status(201).json({ board: mapBoard(rows[0]) });
}));

async function ownedBoard(req) {
  const { rows } = await query('SELECT * FROM dream_boards WHERE id=$1 AND user_id=$2', [idOf(req.params.id), req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Board not found.');
  return rows[0];
}

router.patch('/boards/:id', asyncHandler(async (req, res) => {
  const board = await ownedBoard(req);
  const b = z.object(boardBody).partial().strict().parse(req.body);
  await query('UPDATE dream_boards SET title=COALESCE($2,title), description=COALESCE($3,description) WHERE id=$1', [board.id, b.title ?? null, b.description ?? null]);
  const { rows: [full] } = await query(`${BOARDS} WHERE b.id=$1 GROUP BY b.id`, [board.id]);
  res.json({ board: mapBoard(full) });
}));

router.delete('/boards/:id', asyncHandler(async (req, res) => {
  const board = await ownedBoard(req);
  const { rows } = await query('SELECT image_id FROM dreams WHERE board_id=$1 AND image_id IS NOT NULL', [board.id]);
  await query('DELETE FROM dream_boards WHERE id=$1', [board.id]);
  await deleteImages(req.user.id, rows.map((r) => r.image_id));
  res.json({ ok: true });
}));

router.get('/', asyncHandler(async (req, res) => {
  const q = z.object({ boardId: z.coerce.number().int().positive().safe(), category: str(30).optional(), inspiration: z.enum(['0', '1']).optional(), cursor: z.coerce.number().int().positive().safe().optional() }).parse(req.query);
  const { rows } = await query(
    `SELECT * FROM dreams WHERE user_id=$1 AND board_id=$2 AND ($3::text IS NULL OR category=$3)
        AND ($4::boolean IS NULL OR is_inspiration=$4) AND ($5::bigint IS NULL OR id < $5) ORDER BY id DESC LIMIT ${PAGE + 1}`,
    [req.user.id, q.boardId, q.category || null, q.inspiration === undefined ? null : q.inspiration === '1', q.cursor || null]);
  const page = rows.slice(0, PAGE);
  const out = { dreams: page.map(mapDream), nextCursor: rows.length > PAGE ? page[page.length - 1].id : null };
  if (!q.cursor) out.categories = (await query('SELECT category, COUNT(*)::int AS n FROM dreams WHERE user_id=$1 AND board_id=$2 GROUP BY category ORDER BY n DESC', [req.user.id, q.boardId])).rows;
  res.json(out);
}));

async function boardOwned(userId, boardId) {
  const { rowCount } = await query('SELECT 1 FROM dream_boards WHERE id=$1 AND user_id=$2', [boardId, userId]);
  if (!rowCount) throw new HttpError(404, 'NOT_FOUND', 'Board not found.');
}

router.post('/', asyncHandler(async (req, res) => {
  const b = z.object(dreamBody).parse(req.body);
  await boardOwned(req.user.id, b.boardId);
  await assertOwnsImage(req.user.id, b.imageId);
  const { rows } = await query(
    `INSERT INTO dreams (user_id, board_id, title, description, category, target_date, progress, is_inspiration, image_id, achieved_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, CASE WHEN $7::smallint = 100 THEN now() END) RETURNING *`,
    [req.user.id, b.boardId, b.title, b.description, b.category, b.inspiration ? null : b.targetDate || null, b.inspiration ? 0 : b.progress, b.inspiration, b.imageId || null]);
  res.status(201).json({ dream: mapDream(rows[0]), newAchievements: rows[0].achieved_at ? await checkAchievements(req.user) : [] });
}));

async function ownedDream(req) {
  const { rows } = await query('SELECT * FROM dreams WHERE id=$1 AND user_id=$2', [idOf(req.params.id), req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Dream not found.');
  return rows[0];
}

router.patch('/:id', asyncHandler(async (req, res) => {
  const d = await ownedDream(req);
  const b = z.object(dreamBody).partial().strict().parse(req.body);
  if (b.boardId) await boardOwned(req.user.id, b.boardId);
  if ('imageId' in b) await assertOwnsImage(req.user.id, b.imageId);
  const { rows } = await query(
    `UPDATE dreams SET board_id=COALESCE($2,board_id), title=COALESCE($3,title), description=COALESCE($4,description), category=COALESCE($5,category),
        target_date = CASE WHEN $6::boolean THEN $7::date ELSE target_date END, progress=COALESCE($8,progress),
        is_inspiration=COALESCE($9,is_inspiration), image_id = CASE WHEN $10::boolean THEN $11 ELSE image_id END,
        achieved_at = CASE WHEN COALESCE($8,progress) = 100 THEN COALESCE(achieved_at, now()) ELSE NULL END
      WHERE id=$1 RETURNING *`,
    [d.id, b.boardId ?? null, b.title ?? null, b.description ?? null, b.category ?? null, 'targetDate' in b, b.targetDate || null,
      b.progress ?? null, b.inspiration ?? null, 'imageId' in b, b.imageId || null]);
  if ('imageId' in b && d.image_id && d.image_id !== (b.imageId || null)) await deleteImages(req.user.id, [d.image_id]);
  res.json({ dream: mapDream(rows[0]), newAchievements: rows[0].achieved_at && !d.achieved_at ? await checkAchievements(req.user) : [] });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const d = await ownedDream(req);
  await query('DELETE FROM dreams WHERE id=$1', [d.id]);
  await deleteImages(req.user.id, [d.image_id]);
  res.json({ ok: true });
}));

export default router;
