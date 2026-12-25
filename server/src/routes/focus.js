import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { str, idOf } from '../validate.js';
import { addDays, localNow } from '../services/dates.js';
import { focusStreak, validSession } from '../services/focusCore.js';
import { checkAchievements } from '../services/gamification.js';

const router = Router();
const sessionSchema = z.object({
  kind: z.enum(['focus', 'break']), plannedSeconds: z.number().int(), actualSeconds: z.number().int(),
  completed: z.boolean(), label: str(60).default(''),
});
const map = (s) => ({ id: s.id, kind: s.kind, plannedSeconds: s.planned_seconds, actualSeconds: s.actual_seconds, completed: s.completed, label: s.label, date: s.local_date, at: s.created_at });

// The timer runs on the phone; the server stores what really happened, after checking it is plausible.
router.post('/sessions', asyncHandler(async (req, res) => {
  const b = sessionSchema.parse(req.body);
  if (!validSession(b)) throw new HttpError(400, 'VALIDATION', 'Invalid session.');
  if (b.actualSeconds < 30) return res.json({ saved: false });
  const { date } = localNow(req.user.timezone);
  const { rows } = await query(
    `INSERT INTO focus_sessions (user_id, kind, planned_seconds, actual_seconds, completed, label, local_date) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [req.user.id, b.kind, b.plannedSeconds, b.actualSeconds, b.completed, b.label, date]);
  res.status(201).json({ saved: true, session: map(rows[0]), newAchievements: b.kind === 'focus' && b.completed ? await checkAchievements(req.user) : [] });
}));

router.get('/summary', asyncHandler(async (req, res) => {
  const today = localNow(req.user.timezone).date;
  const [{ rows: days }, { rows: [all] }] = await Promise.all([
    query(
      `SELECT local_date::text AS d, COALESCE(SUM(actual_seconds) FILTER (WHERE kind='focus'),0)::int AS secs,
              (COUNT(*) FILTER (WHERE kind='focus' AND completed))::int AS done
         FROM focus_sessions WHERE user_id=$1 AND local_date >= $2 GROUP BY local_date`, [req.user.id, addDays(today, -120)]),
    query(`SELECT COUNT(*) FILTER (WHERE kind='focus' AND completed)::int AS sessions, COALESCE(SUM(actual_seconds) FILTER (WHERE kind='focus'),0)::bigint AS secs
             FROM focus_sessions WHERE user_id=$1`, [req.user.id]),
  ]);
  const by = new Map(days.map((r) => [r.d, r]));
  const week = Array.from({ length: 7 }, (_, i) => { const date = addDays(today, i - 6); return { date, seconds: by.get(date)?.secs || 0 }; });
  res.json({
    today: { seconds: by.get(today)?.secs || 0, sessions: by.get(today)?.done || 0 },
    week, streak: focusStreak(days.filter((r) => r.done > 0).map((r) => r.d), today),
    total: { sessions: all.sessions, seconds: all.secs },
  });
}));

router.get('/history', asyncHandler(async (req, res) => {
  const before = req.query.before ? idOf(req.query.before) : null;
  const { rows } = await query(
    `SELECT * FROM focus_sessions WHERE user_id=$1 AND kind='focus' AND ($2::bigint IS NULL OR id < $2) ORDER BY id DESC LIMIT 21`, [req.user.id, before]);
  const page = rows.slice(0, 20);
  res.json({ sessions: page.map(map), nextBefore: rows.length > 20 ? page[page.length - 1].id : null });
}));

router.delete('/sessions/:id', asyncHandler(async (req, res) => {
  const { rowCount } = await query('DELETE FROM focus_sessions WHERE id=$1 AND user_id=$2', [idOf(req.params.id), req.user.id]);
  if (!rowCount) throw new HttpError(404, 'NOT_FOUND', 'Session not found.');
  res.json({ ok: true });
}));

export default router;
