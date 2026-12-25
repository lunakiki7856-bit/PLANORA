// Needs a real, empty PostgreSQL database: TEST_DATABASE_URL=postgres://... npm test
// It proves memory persistence, editing, deletion and isolation between two users. Skipped when no database is given.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.TEST_DATABASE_URL;
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

test('ZURI memory: persistence, edit, delete and privacy between users', { skip: !url && 'set TEST_DATABASE_URL to run' }, async () => {
  const { default: pg } = await import('pg');
  const { addMemory, listMemories, updateMemory, removeMemory, removeAllMemories, MAX_MEMORIES } = await import('../src/services/zuriMemory.js');
  const pool = new pg.Pool({ connectionString: url });
  const q = (sql, p) => pool.query(sql, p);
  try {
    await q('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) await q(fs.readFileSync(path.join(dir, f), 'utf8'));
    const mk = async (tg) => (await q('INSERT INTO users (telegram_id, first_name) VALUES ($1,$2) RETURNING id', [tg, 'U'])).rows[0].id;
    const [a, b] = [await mk(1), await mk(2)];

    const m = await addMemory(q, a, { content: 'Studies at 6am' });
    await addMemory(q, b, { content: 'Loves running', sensitive: true });
    assert.deepEqual((await listMemories(q, a)).map((x) => x.content), ['Studies at 6am']); // persisted
    assert.deepEqual((await listMemories(q, b)).map((x) => x.content), ['Loves running']);

    assert.equal(await updateMemory(q, b, m.id, 'hacked'), null);            // B cannot edit A's memory
    assert.equal(await removeMemory(q, b, m.id), false);                      // B cannot delete A's memory
    assert.equal((await listMemories(q, a))[0].content, 'Studies at 6am');

    assert.equal((await updateMemory(q, a, m.id, 'Studies at 7am')).content, 'Studies at 7am'); // owner can edit
    assert.equal(await removeMemory(q, a, m.id), true);                       // owner can delete
    assert.equal((await listMemories(q, a)).length, 0);
    assert.equal((await listMemories(q, b)).length, 1);                       // B unaffected

    for (let i = 0; i < MAX_MEMORIES; i += 1) await addMemory(q, a, { content: `fact number ${i}` });
    await assert.rejects(addMemory(q, a, { content: 'one too many' }), (e) => e.code === 'MEMORY_LIMIT');
    assert.equal(await removeAllMemories(q, a), MAX_MEMORIES);
    assert.equal((await listMemories(q, b)).length, 1);

    await q('DELETE FROM users WHERE id=$1', [b]);                            // account deletion removes memories too
    assert.equal((await q('SELECT COUNT(*)::int n FROM zuri_memories')).rows[0].n, 0);
  } finally { await pool.end(); }
});
