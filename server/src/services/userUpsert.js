// Finds or creates the user for a verified Telegram login while writing to the database as rarely as possible.
// A normal API call only READS. A write happens for a new user, when the Telegram profile changed, when the
// bot-blocked flag must be cleared, or when last_seen_at is more than a minute old.
export async function upsertUser(run, tg) {
  const vals = [tg.id, tg.first_name || '', tg.last_name || null, tg.username || null, tg.photo_url || null];
  const { rows } = await run(
    `INSERT INTO users (telegram_id, first_name, last_name, username, photo_url)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (telegram_id) DO UPDATE SET
       first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name,
       username = EXCLUDED.username, photo_url = COALESCE(EXCLUDED.photo_url, users.photo_url),
       last_seen_at = now(), bot_blocked = FALSE
     WHERE users.last_seen_at < now() - interval '1 minute'
        OR users.bot_blocked
        OR users.first_name IS DISTINCT FROM EXCLUDED.first_name
        OR users.last_name IS DISTINCT FROM EXCLUDED.last_name
        OR users.username IS DISTINCT FROM EXCLUDED.username
        OR (EXCLUDED.photo_url IS NOT NULL AND users.photo_url IS DISTINCT FROM EXCLUDED.photo_url)
     RETURNING *`, vals);
  if (rows[0]) return rows[0];
  // Nothing needed changing, so the statement returned no row: read the current one.
  const found = await run('SELECT * FROM users WHERE telegram_id=$1', [tg.id]);
  return found.rows[0];
}
