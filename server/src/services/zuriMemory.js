// ZURI's long-term memory. Every function takes the user id and filters on it: one user can never read or change another's.
export const MAX_MEMORIES = 60;
export const MAX_LENGTH = 300;

export class MemoryError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** Refuses obvious secrets (card numbers, passwords, long ID-like numbers) even if the user or the AI proposes them. */
export const looksSecret = (text) => /\b(?:\d[ -]?){13,19}\b/.test(text) || /\b\d{9,}\b/.test(text) || /\b(password|passcode|passphrase|pin code|cvv|otp|secret key|api key)\b/i.test(text);

export function cleanContent(input) {
  const text = String(input ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (text.length < 2) throw new MemoryError('VALIDATION', 'Memory is too short.');
  if (text.length > MAX_LENGTH) throw new MemoryError('VALIDATION', 'Memory is too long.');
  if (looksSecret(text)) throw new MemoryError('MEMORY_SECRET', 'Secrets are not saved.');
  return text;
}

export const listMemories = async (q, userId) =>
  (await q('SELECT id, content, sensitive, source, created_at, updated_at FROM zuri_memories WHERE user_id=$1 ORDER BY id DESC', [userId])).rows;

export async function addMemory(q, userId, { content, sensitive = false, source = 'zuri' }) {
  const text = cleanContent(content);
  const { rows: [n] } = await q('SELECT COUNT(*)::int AS n FROM zuri_memories WHERE user_id=$1', [userId]);
  if (n.n >= MAX_MEMORIES) throw new MemoryError('MEMORY_LIMIT', 'Memory is full.');
  return (await q('INSERT INTO zuri_memories (user_id, content, sensitive, source) VALUES ($1,$2,$3,$4) RETURNING id, content, sensitive, source, created_at, updated_at',
    [userId, text, Boolean(sensitive), source === 'user' ? 'user' : 'zuri'])).rows[0];
}

export async function updateMemory(q, userId, id, content) {
  const text = cleanContent(content);
  return (await q('UPDATE zuri_memories SET content=$3, updated_at=now() WHERE id=$2 AND user_id=$1 RETURNING id, content, sensitive, source, created_at, updated_at', [userId, id, text])).rows[0] || null;
}

export const removeMemory = async (q, userId, id) => (await q('DELETE FROM zuri_memories WHERE id=$2 AND user_id=$1', [userId, id])).rowCount > 0;
export const removeAllMemories = async (q, userId) => (await q('DELETE FROM zuri_memories WHERE user_id=$1', [userId])).rowCount;
