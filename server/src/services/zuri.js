import { config } from '../config.js';
import { query, logError } from '../db.js';
import { parseProposal, parseMemoryProposal } from './zuriBlocks.js';
import { HttpError } from '../middleware/error.js';
import { buildSystemPrompt, buildMessages, extractBlocks, callModelWithRetry, isCreator, isFreshConversation, fallbackReply, ownerHint, ZuriError } from './zuriCore.js';
import { listMemories } from './zuriMemory.js';
import { localNow } from './dates.js';
import { getSettings } from './settings.js';
import { notifyAdmins } from './adminNotify.js';

export const zuriConfigured = () => Boolean(config.zuri.apiKey);

async function buildContext(user) {
  const tz = user.timezone || 'UTC';
  const [plans, today, week, focus] = await Promise.all([
    query(
      `SELECT p.title, p.deadline::text, COUNT(t.id)::int total, COUNT(t.completed_at)::int done
         FROM plans p LEFT JOIN tasks t ON t.plan_id=p.id
        WHERE p.user_id=$1 AND p.status='active' GROUP BY p.id ORDER BY p.created_at DESC LIMIT 10`, [user.id]),
    query(`SELECT title, completed_at IS NOT NULL AS done FROM tasks WHERE user_id=$1 AND due_date = (now() AT TIME ZONE $2)::date LIMIT 20`, [user.id, tz]),
    query(
      `SELECT COUNT(*) FILTER (WHERE completed_at > now() - interval '7 days')::int AS done_7d,
              COUNT(*) FILTER (WHERE completed_at IS NULL AND due_date < (now() AT TIME ZONE $2)::date)::int AS overdue
         FROM tasks WHERE user_id=$1`, [user.id, tz]),
    query(`SELECT COALESCE(SUM(actual_seconds),0)::int AS secs FROM focus_sessions WHERE user_id=$1 AND kind='focus' AND created_at > now() - interval '24 hours'`, [user.id]),
  ]);
  return { plans: plans.rows, today: today.rows, week: week.rows[0], focusMinutes24h: Math.round(focus.rows[0].secs / 60) };
}

// Outcome and speed only, for the admin dashboard. Never blocks or breaks a reply.
const record = (outcome, startedAt) => query('INSERT INTO zuri_events (outcome, latency_ms) VALUES ($1,$2)', [outcome, Date.now() - startedAt]).catch(() => {});
let lastAlert = 0;

const FAILURES = {
  TIMEOUT: [504, 'ZURI_TIMEOUT', 'ZURI took too long to answer.'],
  BUSY: [503, 'ZURI_BUSY', 'ZURI is busy right now.'],
  AUTH: [503, 'ZURI_SETUP', 'ZURI has a setup problem.'],
  BILLING: [503, 'ZURI_SETUP', 'ZURI has a setup problem.'],
  MODEL: [503, 'ZURI_SETUP', 'ZURI has a setup problem.'],
  REGION: [503, 'ZURI_SETUP', 'ZURI has a setup problem.'],
};

export async function chat(user, message) {
  if (!zuriConfigured()) throw new HttpError(503, 'ZURI_NOT_CONFIGURED', 'ZURI is not connected yet.');
  const [ctx, hist, memories] = await Promise.all([
    buildContext(user),
    query('SELECT role, content, created_at FROM zuri_messages WHERE user_id=$1 ORDER BY id DESC LIMIT 24', [user.id]),
    listMemories(query, user.id),
  ]);
  const creator = isCreator(user, config.creatorIds);
  const system = buildSystemPrompt({ user, ctx, memories: memories.slice(0, 40), creator, today: localNow(user.timezone).date, freshConversation: isFreshConversation(hist.rows[0]?.created_at) });

  let raw;
  const { zuriModel, notifyZuriFailures } = await getSettings();
  const startedAt = Date.now();
  try {
    raw = await callModelWithRetry({ ...config.zuri, ...(zuriModel && { model: zuriModel }), system, maxTokens: 4000, messages: buildMessages(hist.rows.reverse(), message) }); // Amharic uses many tokens per word, so the ceiling is generous
  } catch (e) {
    if (!(e instanceof ZuriError)) throw e;
    console.error(`ZURI provider problem [${e.code}]: ${ownerHint(e.code, config.zuri.provider)} ${e.message}`);
    await logError(`zuri-${e.code.toLowerCase()}`, e); // visible to the owner in the admin bot
    await record(e.code, startedAt);
    if (notifyZuriFailures && Date.now() - lastAlert > 3600_000) {
      lastAlert = Date.now();
      notifyAdmins(`ZURI could not answer (${e.code}). ${ownerHint(e.code, config.zuri.provider)}`).catch(() => {});
    }
    const [status, code, text] = FAILURES[e.code] || [502, 'ZURI_PROVIDER_ERROR', 'ZURI could not answer right now.'];
    throw new HttpError(status, code, text);
  }

  await record('ok', startedAt);
  const blocks = extractBlocks(raw);
  const proposal = parseProposal(blocks.proposal);
  const memoryProposal = parseMemoryProposal(blocks.memory);
  const reply = blocks.reply || fallbackReply(user.language);

  await query('INSERT INTO zuri_messages (user_id, role, content) VALUES ($1,$2,$3),($1,$4,$5)', [user.id, 'user', message, 'assistant', reply]);
  return { reply, proposal, memoryProposal };
}
