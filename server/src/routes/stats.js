import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler } from '../middleware/error.js';
import { THEME_LEVELS } from '../services/levels.js';
import { getStats, getGame, UNLOCKS, ACHIEVEMENTS } from '../services/gamification.js';

const router = Router();

router.get('/stats', asyncHandler(async (req, res) => res.json({ stats: await getStats(req.user) })));

router.get('/universe', asyncHandler(async (req, res) => {
  const s = await getStats(req.user);
  const { rows } = await query(
    `SELECT id, title, category FROM plans WHERE user_id=$1 AND status='completed' ORDER BY completed_at LIMIT 24`, [req.user.id]);
  const have = new Map(s.achievements.map((a) => [a.code, a.unlockedAt]));
  res.json({
    name: req.user.universe_name,
    theme: req.user.universe_theme,
    xp: s.xp, level: s.level, stars: s.tasksDone + s.focusStars, beacons: s.dreamsAchieved, seed: req.user.id,
    planets: rows,
    game: await getGame(req.user, s),
    themeLevels: THEME_LEVELS,
    unlocks: UNLOCKS.map((u) => ({ ...u, unlocked: s.level.level >= u.level })),
    badges: ACHIEVEMENTS.map((a) => ({ code: a.code, unlockedAt: have.get(a.code) || null })),
  });
}));

export default router;
