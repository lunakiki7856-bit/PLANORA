import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/error.js';
import { str, ymd, idOf } from '../validate.js';
import { CURRENCIES, parseMoney, progressPercent } from '../services/money.js';
import { limitsFor } from '../services/premiumCore.js';
import { localNow } from '../services/dates.js';
import { checkAchievements } from '../services/gamification.js';

// Personal tracking only: nothing here talks to a bank or verifies a balance.
const router = Router();
const money = z.union([z.string(), z.number()]).transform((v, ctx) => {
  const m = parseMoney(v);
  if (m === null || m <= 0) { ctx.addIssue({ code: 'custom', message: 'Enter an amount like 1250 or 1250.50' }); return z.NEVER; }
  return m;
});

const mapGoal = (g) => ({
  id: g.id, name: g.name, currency: g.currency, targetMinor: g.target_minor, targetDate: g.target_date,
  currentMinor: g.current_minor ?? 0, contributions: g.n ?? 0, percent: progressPercent(g.current_minor ?? 0, g.target_minor), createdAt: g.created_at,
});
const mapContribution = (c) => ({ id: c.id, amountMinor: c.amount_minor, note: c.note, date: c.contributed_on });
const GOAL_SELECT = `SELECT g.*, COALESCE(SUM(c.amount_minor),0)::bigint AS current_minor, COUNT(c.id)::int AS n
  FROM savings_goals g LEFT JOIN savings_contributions c ON c.goal_id=g.id`;

const goalBody = { name: str(60, 1), currency: z.enum(CURRENCIES), target: money, targetDate: ymd.nullable().optional() };

router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await query(`${GOAL_SELECT} WHERE g.user_id=$1 GROUP BY g.id ORDER BY g.created_at DESC LIMIT 100`, [req.user.id]);
  res.json({ goals: rows.map(mapGoal), currencies: CURRENCIES, limit: limitsFor(req.user).savingsGoals });
}));

router.post('/', asyncHandler(async (req, res) => {
  const b = z.object({ ...goalBody, initial: z.union([z.string(), z.number()]).optional() }).parse(req.body);
  const initial = b.initial === undefined || String(b.initial).trim() === '' ? 0 : parseMoney(b.initial);
  if (initial === null) throw new HttpError(400, 'VALIDATION', 'Invalid starting amount.');
  const goal = await tx(async (c) => {
    const { rows: [n] } = await c.query('SELECT COUNT(*)::int AS n FROM savings_goals WHERE user_id=$1', [req.user.id]);
    if (n.n >= limitsFor(req.user).savingsGoals) throw new HttpError(403, 'LIMIT_SAVINGS', 'Goal limit reached.');
    const { rows: [g] } = await c.query(
      'INSERT INTO savings_goals (user_id, name, currency, target_minor, target_date) VALUES ($1,$2,$3,$4,$5) RETURNING *', [req.user.id, b.name, b.currency, b.target, b.targetDate || null]);
    if (initial > 0) await c.query('INSERT INTO savings_contributions (goal_id, user_id, amount_minor, note, contributed_on) VALUES ($1,$2,$3,$4,$5)', [g.id, req.user.id, initial, '', localNow(req.user.timezone).date]);
    return g;
  });
  const { rows: [full] } = await query(`${GOAL_SELECT} WHERE g.id=$1 GROUP BY g.id`, [goal.id]);
  res.status(201).json({ goal: mapGoal(full), newAchievements: initial > 0 ? await checkAchievements(req.user) : [] });
}));

async function ownedGoal(req, client = null) {
  const id = idOf(req.params.id);
  const run = client ? client.query.bind(client) : query;
  const { rows } = await run(`SELECT * FROM savings_goals WHERE id=$1 AND user_id=$2${client ? ' FOR UPDATE' : ''}`, [id, req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'NOT_FOUND', 'Goal not found.');
  return rows[0];
}

router.get('/:id', asyncHandler(async (req, res) => {
  const g = await ownedGoal(req);
  const [{ rows: [full] }, { rows: list }] = await Promise.all([
    query(`${GOAL_SELECT} WHERE g.id=$1 GROUP BY g.id`, [g.id]),
    query('SELECT * FROM savings_contributions WHERE goal_id=$1 ORDER BY contributed_on DESC, id DESC LIMIT 200', [g.id]),
  ]);
  res.json({ goal: mapGoal(full), contributions: list.map(mapContribution) });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const g = await ownedGoal(req);
  const b = z.object(goalBody).partial().strict().parse(req.body);
  if (b.currency && b.currency !== g.currency) {
    const { rowCount } = await query('SELECT 1 FROM savings_contributions WHERE goal_id=$1 LIMIT 1', [g.id]);
    if (rowCount) throw new HttpError(409, 'CURRENCY_LOCKED', 'Currency cannot change after contributions exist.');
  }
  await query(
    `UPDATE savings_goals SET name=COALESCE($2,name), currency=COALESCE($3,currency), target_minor=COALESCE($4,target_minor),
       target_date = CASE WHEN $5::boolean THEN $6::date ELSE target_date END WHERE id=$1`,
    [g.id, b.name ?? null, b.currency ?? null, b.target ?? null, 'targetDate' in b, b.targetDate || null]);
  const { rows: [full] } = await query(`${GOAL_SELECT} WHERE g.id=$1 GROUP BY g.id`, [g.id]);
  res.json({ goal: mapGoal(full) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const g = await ownedGoal(req);
  await query('DELETE FROM savings_goals WHERE id=$1', [g.id]);
  res.json({ ok: true });
}));

router.post('/:id/contributions', asyncHandler(async (req, res) => {
  const b = z.object({ amount: money, type: z.enum(['add', 'withdraw']).default('add'), note: str(120).default(''), date: ymd.optional() }).parse(req.body);
  const today = localNow(req.user.timezone).date;
  if (b.date && b.date > today) throw new HttpError(400, 'VALIDATION', 'Date cannot be in the future.');
  await tx(async (c) => {
    const g = await ownedGoal(req, c); // row lock: two quick withdrawals cannot overdraw
    const { rows: [s] } = await c.query('SELECT COALESCE(SUM(amount_minor),0)::bigint AS cur FROM savings_contributions WHERE goal_id=$1', [g.id]);
    const signed = b.type === 'withdraw' ? -b.amount : b.amount;
    if (s.cur + signed < 0) throw new HttpError(409, 'INSUFFICIENT_SAVED', 'You cannot withdraw more than you have saved.');
    await c.query('INSERT INTO savings_contributions (goal_id, user_id, amount_minor, note, contributed_on) VALUES ($1,$2,$3,$4,$5)', [g.id, req.user.id, signed, b.note, b.date || today]);
  });
  const { rows: [full] } = await query(`${GOAL_SELECT} WHERE g.id=$1 GROUP BY g.id`, [idOf(req.params.id)]);
  res.status(201).json({ goal: mapGoal(full), newAchievements: await checkAchievements(req.user) });
}));

router.delete('/:id/contributions/:cid', asyncHandler(async (req, res) => {
  await tx(async (c) => {
    const g = await ownedGoal(req, c);
    const { rows: [row] } = await c.query('SELECT amount_minor FROM savings_contributions WHERE id=$1 AND goal_id=$2', [idOf(req.params.cid), g.id]);
    if (!row) throw new HttpError(404, 'NOT_FOUND', 'Entry not found.');
    const { rows: [s] } = await c.query('SELECT COALESCE(SUM(amount_minor),0)::bigint AS cur FROM savings_contributions WHERE goal_id=$1', [g.id]);
    if (s.cur - row.amount_minor < 0) throw new HttpError(409, 'INSUFFICIENT_SAVED', 'Removing this entry would make the total negative.');
    await c.query('DELETE FROM savings_contributions WHERE id=$1', [idOf(req.params.cid)]);
  });
  res.json({ ok: true });
}));

export default router;
