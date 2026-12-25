// Daily ZURI allowance, kept on the user row so clearing the chat cannot reset it. `run(sql, params)` is a database call.
const EXPIRED = "(zuri_window_start IS NULL OR zuri_window_start < now() - interval '24 hours')";

/** Takes one message from the allowance in a single statement, so parallel requests cannot overshoot. False = limit reached. */
export async function reserveMessage(run, userId, limit) {
  const { rowCount } = await run(
    `UPDATE users SET zuri_used = CASE WHEN ${EXPIRED} THEN 1 ELSE zuri_used + 1 END,
        zuri_window_start = CASE WHEN ${EXPIRED} THEN now() ELSE zuri_window_start END
      WHERE id=$1 AND (${EXPIRED} OR zuri_used < $2)`, [userId, limit]);
  return rowCount === 1;
}

/** Gives the message back when ZURI failed to answer. */
export const releaseMessage = (run, userId) => run('UPDATE users SET zuri_used = GREATEST(zuri_used - 1, 0) WHERE id=$1', [userId]);

export async function usedToday(run, userId) {
  const { rows } = await run(`SELECT CASE WHEN ${EXPIRED} THEN 0 ELSE zuri_used END AS n FROM users WHERE id=$1`, [userId]);
  return rows[0]?.n ?? 0;
}
