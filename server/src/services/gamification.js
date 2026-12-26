import { query } from '../db.js';
import { addDays, localNow, isValidTimezone } from './dates.js';
import { focusStreak } from './focusCore.js';
import { XP_PER_TASK, XP_PER_PLAN, XP_PER_FOCUS, STAR_FOCUS_SECONDS, levelInfo, ACHIEVEMENTS, UNLOCKS } from './levels.js';

export { levelInfo, ACHIEVEMENTS, UNLOCKS };

export async function getStats(user) {
  const tz = isValidTimezone(user.timezone) ? user.timezone : 'UTC';
  const today = localNow(tz).date;
  const [{ rows: [c] }, { rows: dayRows }, { rows: ach }] = await Promise.all([
    query(
      `SELECT
        (SELECT COUNT(*) FROM tasks WHERE user_id=$1)::int AS tasks_total,
        (SELECT COUNT(*) FROM tasks WHERE user_id=$1 AND completed_at IS NOT NULL)::int AS tasks_done,
        (SELECT COUNT(*) FROM plans WHERE user_id=$1)::int AS plans_total,
        (SELECT COUNT(*) FROM plans WHERE user_id=$1 AND status='active')::int AS plans_active,
        (SELECT COUNT(*) FROM plans WHERE user_id=$1 AND status='completed')::int AS plans_completed,
        (SELECT COUNT(*) FROM focus_sessions WHERE user_id=$1 AND kind='focus' AND completed)::int AS focus_done,
        (SELECT COUNT(*) FROM focus_sessions WHERE user_id=$1 AND kind='focus' AND completed AND actual_seconds >= $2)::int AS focus_stars,
        (SELECT COUNT(*) FROM dreams WHERE user_id=$1 AND achieved_at IS NOT NULL)::int AS dreams_achieved,
        (SELECT COUNT(*) FROM letters WHERE user_id=$1 AND status='delivered')::int AS letters_delivered,
        (SELECT COUNT(*) FROM (SELECT g.id FROM savings_goals g JOIN savings_contributions c ON c.goal_id=g.id
           WHERE g.user_id=$1 GROUP BY g.id, g.target_minor HAVING SUM(c.amount_minor) >= g.target_minor) x)::int AS goals_reached`,
      [user.id, STAR_FOCUS_SECONDS],
    ),
    query(
      `SELECT (completed_at AT TIME ZONE $2)::date::text AS d, COUNT(*)::int AS n
         FROM tasks WHERE user_id=$1 AND completed_at > now() - interval '400 days'
         GROUP BY d`,
      [user.id, tz],
    ),
    query('SELECT code, unlocked_at FROM achievements WHERE user_id=$1 ORDER BY unlocked_at DESC', [user.id]),
  ]);

  const byDay = new Map(dayRows.map((r) => [r.d, r.n]));
  let streak = 0;
  let cursor = byDay.has(today) ? today : addDays(today, -1);
  while (byDay.has(cursor)) { streak += 1; cursor = addDays(cursor, -1); }

  const series = (n) => Array.from({ length: n }, (_, i) => {
    const date = addDays(today, i - (n - 1));
    return { date, count: byDay.get(date) || 0 };
  });

  const stats = {
    today,
    tasksTotal: c.tasks_total, tasksDone: c.tasks_done,
    plansTotal: c.plans_total, plansActive: c.plans_active, plansCompleted: c.plans_completed,
    completionRate: c.tasks_total ? Math.round((c.tasks_done / c.tasks_total) * 100) : null,
    streak,
    focusDone: c.focus_done, focusStars: c.focus_stars, dreamsAchieved: c.dreams_achieved, lettersDelivered: c.letters_delivered, goalsReached: c.goals_reached,
    week: series(7),
    month: series(30),
    achievements: ach.map((a) => ({ code: a.code, unlockedAt: a.unlocked_at })),
  };
  stats.xp = stats.tasksDone * XP_PER_TASK + stats.plansCompleted * XP_PER_PLAN + stats.focusStars * XP_PER_FOCUS;
  stats.level = levelInfo(stats.xp);
  return stats;
}

/** The daily game on the Universe page: today's two quests and the streak of active days (a task or a focus star). */
export async function getGame(user, stats) {
  const tz = isValidTimezone(user.timezone) ? user.timezone : 'UTC';
  const { today } = stats;
  const { rows } = await query(
    `SELECT (completed_at AT TIME ZONE $2)::date::text AS d, 'task' AS kind FROM tasks
       WHERE user_id=$1 AND completed_at > now() - interval '400 days'
     UNION ALL
     SELECT local_date::text, 'focus' FROM focus_sessions
       WHERE user_id=$1 AND kind='focus' AND completed AND actual_seconds >= $3 AND local_date > $4::date - 400`,
    [user.id, tz, STAR_FOCUS_SECONDS, today]);
  const days = new Set(rows.map((r) => r.d));
  const todayHas = (kind) => rows.some((r) => r.d === today && r.kind === kind);
  return { streak: focusStreak([...days], today), quests: { task: todayHas('task'), focus: todayHas('focus') } };
}

/** Unlocks any newly earned achievements and returns their codes. */
export async function checkAchievements(user) {
  const s = await getStats(user);
  const have = new Set(s.achievements.map((a) => a.code));
  const fresh = ACHIEVEMENTS.filter((a) => !have.has(a.code) && a.test(s)).map((a) => a.code);
  for (const code of fresh) {
    await query('INSERT INTO achievements (user_id, code) VALUES ($1,$2) ON CONFLICT DO NOTHING', [user.id, code]);
  }
  return fresh;
}
