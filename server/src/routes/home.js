import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler } from '../middleware/error.js';
import { getStats } from '../services/gamification.js';
import { addDays } from '../services/dates.js';
import { mapTask } from './plans.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const stats = await getStats(req.user);
  const { today } = stats;
  const [tasks, deadlines, goals] = await Promise.all([
    query(
      `SELECT t.*, p.title AS plan_title FROM tasks t LEFT JOIN plans p ON p.id=t.plan_id
        WHERE t.user_id=$1 AND (t.due_date=$2 OR (t.due_date<$2 AND t.completed_at IS NULL))
        ORDER BY (t.completed_at IS NOT NULL), t.due_date, t.id LIMIT 50`, [req.user.id, today]),
    query(
      `SELECT p.id, p.title, p.deadline, p.priority FROM plans p
        WHERE p.user_id=$1 AND p.status='active' AND p.deadline IS NOT NULL AND p.deadline <= $2
        ORDER BY p.deadline LIMIT 6`, [req.user.id, addDays(today, 14)]),
    query(
      `SELECT p.id, p.title, p.category, p.custom_category, COUNT(t.id)::int total, COUNT(t.completed_at)::int done
         FROM plans p LEFT JOIN tasks t ON t.plan_id=p.id
        WHERE p.user_id=$1 AND p.status='active' GROUP BY p.id ORDER BY p.created_at DESC LIMIT 4`, [req.user.id]),
  ]);
  const todays = tasks.rows.map((t) => ({ ...mapTask(t), overdue: t.due_date < today && !t.completed_at }));
  res.json({
    today,
    tasks: todays,
    progress: { done: todays.filter((t) => t.completedAt && t.dueDate === today).length, total: todays.filter((t) => t.dueDate === today).length },
    deadlines: deadlines.rows.map((d) => ({ id: d.id, title: d.title, deadline: d.deadline, priority: d.priority })),
    goals: goals.rows.map((g) => ({ id: g.id, title: g.title, category: g.category, customCategory: g.custom_category, total: g.total, done: g.done })),
    streak: stats.streak,
    level: stats.level,
  });
}));

export default router;
