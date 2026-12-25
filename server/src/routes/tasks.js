import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { checkAchievements } from '../services/gamification.js';
import { mapTask } from './plans.js';
import { ymd, str } from '../validate.js';

const router = Router();
const createSchema = z.object({ title: str(200, 1), planId: z.number().int().positive().safe().nullable().optional(), dueDate: ymd.nullable().optional() });
const updateSchema = z.object({ title: str(200, 1), dueDate: ymd.nullable(), completed: z.boolean() }).partial().strict();

router.post('/', asyncHandler(async (req, res) => {
  const b = createSchema.parse(req.body);
  if (b.planId) {
    const { rows } = await query('SELECT 1 FROM plans WHERE id=$1 AND user_id=$2', [b.planId, req.user.id]);
    if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Plan not found.');
  }
  const { rows } = await query(
    `INSERT INTO tasks (user_id, plan_id, title, due_date, position)
     VALUES ($1,$2,$3,$4, COALESCE((SELECT MAX(position)+1 FROM tasks WHERE plan_id=$2), 0)) RETURNING *`,
    [req.user.id, b.planId || null, b.title, b.dueDate || null]);
  res.status(201).json({ task: mapTask(rows[0]) });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const id = z.coerce.number().int().positive().safe().parse(req.params.id);
  const b = updateSchema.parse(req.body);
  const sets = []; const vals = [];
  const add = (col, v) => { vals.push(v); sets.push(`${col} = $${vals.length + 2}`); };
  if ('title' in b) add('title', b.title);
  if ('dueDate' in b) add('due_date', b.dueDate);
  if ('completed' in b) sets.push(`completed_at = ${b.completed ? 'COALESCE(completed_at, now())' : 'NULL'}`);
  if (!sets.length) throw new HttpError(400, 'VALIDATION', 'Nothing to update.');
  const { rows } = await query(`UPDATE tasks SET ${sets.join(', ')} WHERE id=$1 AND user_id=$2 RETURNING *`, [id, req.user.id, ...vals]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
  const newAchievements = b.completed ? await checkAchievements(req.user) : [];
  res.json({ task: mapTask(rows[0]), newAchievements });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = z.coerce.number().int().positive().safe().parse(req.params.id);
  const { rowCount } = await query('DELETE FROM tasks WHERE id=$1 AND user_id=$2', [id, req.user.id]);
  if (!rowCount) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
  res.json({ ok: true });
}));

export default router;
