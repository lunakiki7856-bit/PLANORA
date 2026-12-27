import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { checkAchievements } from '../services/gamification.js';
import { ymd, str } from '../validate.js';

const router = Router();
const CATEGORIES = ['education', 'career', 'finance', 'personal', 'health', 'custom'];

const planBase = {
  title: str(120, 1),
  description: str(1000).default(''),
  category: z.enum(CATEGORIES).default('personal'),
  customCategory: str(30).nullable().optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  deadline: ymd.nullable().optional(),
};
const createSchema = z.object({ ...planBase, tasks: z.array(z.object({ title: str(200, 1), dueDate: ymd.nullable().optional() })).max(40).default([]) })
  .refine((v) => v.category !== 'custom' || v.customCategory, { path: ['customCategory'], message: 'Name your category' });
const updateSchema = z.object({
  ...planBase, status: z.enum(['active', 'completed', 'archived']),
}).partial().strict();

const mapPlan = (p) => ({
  id: p.id, title: p.title, description: p.description, category: p.category, customCategory: p.custom_category,
  priority: p.priority, deadline: p.deadline, status: p.status, createdAt: p.created_at, completedAt: p.completed_at,
  total: p.total ?? 0, done: p.done ?? 0,
});
export const mapTask = (t) => ({ id: t.id, planId: t.plan_id, title: t.title, dueDate: t.due_date, completedAt: t.completed_at, planTitle: t.plan_title });

const PLAN_SELECT = `SELECT p.*, COUNT(t.id)::int AS total, COUNT(t.completed_at)::int AS done
  FROM plans p LEFT JOIN tasks t ON t.plan_id = p.id`;

router.get('/', asyncHandler(async (req, res) => {
  const status = z.enum(['active', 'completed', 'archived']).default('active').parse(req.query.status);
  const { rows } = await query(
    `${PLAN_SELECT} WHERE p.user_id=$1 AND p.status=$2 GROUP BY p.id
     ORDER BY (p.deadline IS NULL), p.deadline, p.created_at DESC`, [req.user.id, status]);
  res.json({ plans: rows.map(mapPlan) });
}));

router.post('/', asyncHandler(async (req, res) => {
  const b = createSchema.parse(req.body);
  const plan = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO plans (user_id, title, description, category, custom_category, priority, deadline)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.user.id, b.title, b.description, b.category, b.category === 'custom' ? b.customCategory : null, b.priority, b.deadline || null]);
    for (const [i, t] of b.tasks.entries()) {
      await c.query('INSERT INTO tasks (user_id, plan_id, title, due_date, position) VALUES ($1,$2,$3,$4,$5)', [req.user.id, rows[0].id, t.title, t.dueDate || null, i]);
    }
    return rows[0];
  });
  const full = await query(`${PLAN_SELECT} WHERE p.id=$1 GROUP BY p.id`, [plan.id]);
  const newAchievements = await checkAchievements(req.user);
  res.status(201).json({ plan: mapPlan(full.rows[0]), newAchievements });
}));

async function ownedPlan(req) {
  const id = z.coerce.number().int().positive().safe().parse(req.params.id);
  const { rows } = await query('SELECT * FROM plans WHERE id=$1 AND user_id=$2', [id, req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Plan not found.');
  return rows[0];
}

router.get('/:id', asyncHandler(async (req, res) => {
  const p = await ownedPlan(req);
  const [{ rows: tasks }, { rows: [full] }] = await Promise.all([
    query('SELECT * FROM tasks WHERE plan_id=$1 ORDER BY position, id', [p.id]),
    query(`${PLAN_SELECT} WHERE p.id=$1 GROUP BY p.id`, [p.id]),
  ]);
  res.json({ plan: mapPlan(full), tasks: tasks.map(mapTask) });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const p = await ownedPlan(req);
  const b = updateSchema.parse(req.body);
  const map = { title: 'title', description: 'description', category: 'category', customCategory: 'custom_category', priority: 'priority', deadline: 'deadline', status: 'status' };
  if (b.category === 'custom' && !(b.customCategory || p.custom_category)) throw new HttpError(400, 'VALIDATION', 'Name your category.');
  const keys = Object.keys(b);
  const sets = keys.map((k, i) => `${map[k]} = $${i + 2}`);
  // The description may be empty text (the column does not accept NULL); other empty fields are cleared.
  const vals = keys.map((k) => (b[k] === '' && k !== 'description' ? null : b[k]));
  // Leaving the 'custom' category must not leave a stale custom name behind.
  if (b.category && b.category !== 'custom' && !keys.includes('customCategory')) { sets.push('custom_category = NULL'); }
  if (b.status) sets.push(`completed_at = ${b.status === 'completed' ? 'now()' : 'NULL'}`);
  if (sets.length) await query(`UPDATE plans SET ${sets.join(', ')} WHERE id=$1`, [p.id, ...vals]);
  const { rows: [full] } = await query(`${PLAN_SELECT} WHERE p.id=$1 GROUP BY p.id`, [p.id]);
  const newAchievements = b.status === 'completed' ? await checkAchievements(req.user) : [];
  res.json({ plan: mapPlan(full), newAchievements });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const p = await ownedPlan(req);
  await query('DELETE FROM plans WHERE id=$1', [p.id]);
  res.json({ ok: true });
}));

export default router;
