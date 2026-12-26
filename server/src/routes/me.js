import { Router } from 'express';
import { getStats } from '../services/gamification.js';
import { THEME_LEVELS } from '../services/levels.js';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { str } from '../validate.js';
import { isValidTimezone } from '../services/dates.js';
import { isPremium } from '../services/premiumCore.js';
import { CONTENT_TABLES, ACCOUNT_TABLES, RETAINED_ON_DATA_DELETE, RETAINED_ON_ACCOUNT_DELETE, deleteMyData, deleteMyAccount } from '../services/privacy.js';

export const SUPPORTED_LANGUAGES = ['en', 'am'];
const router = Router();

export const publicUser = (u) => ({
  id: u.id, firstName: u.first_name, lastName: u.last_name, username: u.username, photoUrl: u.photo_url,
  language: u.language, theme: u.theme, timezone: u.timezone,
  notifyReminders: u.notify_reminders, notifyDeadlines: u.notify_deadlines, notifySummary: u.notify_summary,
  summaryHour: u.summary_hour, universeName: u.universe_name, universeTheme: u.universe_theme, zuriGender: u.zuri_gender, createdAt: u.created_at,
  premium: isPremium(u), premiumUntil: u.premium_until,
});

router.get('/', (req, res) => res.json({ user: publicUser(req.user) }));

const patchSchema = z.object({
  language: z.enum(SUPPORTED_LANGUAGES),
  theme: z.enum(['system', 'light', 'dark']),
  timezone: z.string().refine(isValidTimezone, 'Invalid time zone'),
  notifyReminders: z.boolean(), notifyDeadlines: z.boolean(), notifySummary: z.boolean(),
  summaryHour: z.number().int().min(0).max(23),
  zuriGender: z.enum(['female', 'male']),
  universeName: str(40).nullable(),
  universeTheme: z.enum(['amethyst', 'midnight', 'dawn', 'ember', 'ocean', 'rose', 'emerald']),
}).partial().strict();

const COLUMNS = {
  language: 'language', theme: 'theme', timezone: 'timezone', notifyReminders: 'notify_reminders',
  notifyDeadlines: 'notify_deadlines', notifySummary: 'notify_summary', summaryHour: 'summary_hour',
  universeName: 'universe_name', universeTheme: 'universe_theme', zuriGender: 'zuri_gender',
};

router.patch('/', asyncHandler(async (req, res) => {
  const body = patchSchema.parse(req.body);
  const keys = Object.keys(body);
  if (!keys.length) return res.json({ user: publicUser(req.user) });
  const need = THEME_LEVELS[body.universeTheme];
  if (need && (await getStats(req.user)).level.level < need) throw new HttpError(403, 'LOCKED', `This sky opens at level ${need}.`);
  const sets = keys.map((k, i) => `${COLUMNS[k]} = $${i + 2}`).join(', ');
  const { rows } = await query(`UPDATE users SET ${sets} WHERE id=$1 RETURNING *`, [req.user.id, ...keys.map((k) => body[k] === '' ? null : body[k])]);
  res.json({ user: publicUser(rows[0]) });
}));

// Privacy controls. What is deleted and what is kept is defined in services/privacy.js.
router.get('/privacy', (req, res) => res.json({
  data: { deletes: CONTENT_TABLES, keeps: RETAINED_ON_DATA_DELETE },
  account: { deletes: [...CONTENT_TABLES, ...ACCOUNT_TABLES, 'users'], keeps: RETAINED_ON_ACCOUNT_DELETE },
}));

router.delete('/data', asyncHandler(async (req, res) => {
  if (req.get('x-confirm') !== 'delete-my-data') throw new HttpError(400, 'CONFIRM_REQUIRED', 'Confirmation required.');
  res.json({ ok: true, ...(await tx((c) => deleteMyData(c, req.user))) });
}));

router.delete('/', asyncHandler(async (req, res) => {
  if (req.get('x-confirm') !== 'delete-my-account') throw new HttpError(400, 'CONFIRM_REQUIRED', 'Confirmation required.');
  res.json({ ok: true, ...(await tx((c) => deleteMyAccount(c, req.user))) });
}));

export default router;
