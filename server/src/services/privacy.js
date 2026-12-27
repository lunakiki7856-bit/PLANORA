// What "Delete my data" and "Delete my account" remove, and what is kept. This file is the single source of truth:
// the Profile screen text, the README and test/privacy.test.js all follow it.

/** Personal content removed by BOTH actions, in dependency-safe order (images last: memories and dreams point at them). */
export const CONTENT_TABLES = [
  'zuri_messages', 'zuri_memories', 'achievements', 'notification_log',
  'letters', 'focus_sessions',
  'savings_contributions', 'savings_goals',
  'dreams', 'dream_boards', 'memories',
  'tasks', 'plans',
  'user_activity_days',
  'uploads',
];

/** Kept when only the DATA is deleted (the account stays): identity, settings, and Premium access with its payment records. */
export const RETAINED_ON_DATA_DELETE = ['users', 'premium_orders', 'premium_payments', 'payment_ledger', 'data_deletion_log'];

/** Removed with the account, in addition to CONTENT_TABLES. */
export const ACCOUNT_TABLES = ['premium_payments', 'premium_orders'];

/** Kept even after the account is deleted: payment and legal records only. No content, no link to a user row. */
export const RETAINED_ON_ACCOUNT_DELETE = ['payment_ledger', 'data_deletion_log', 'suspensions']; // a suspension must survive re-registering

const count = async (client, sql, params) => (await client.query(sql, params)).rowCount;

/**
 * Deletes a user's content inside the caller's transaction. `client` needs a `.query(sql, params)` method.
 * Returns the number of rows removed per table, so the app can show a truthful summary.
 */
export async function deleteUserContent(client, userId) {
  const removed = {};
  for (const table of CONTENT_TABLES) {
    removed[table] = await count(client, `DELETE FROM ${table} WHERE user_id=$1`, [userId]); // table names are constants above
  }
  return removed;
}

export async function deleteMyData(client, user) {
  const removed = await deleteUserContent(client, user.id);
  await client.query("UPDATE users SET universe_name=NULL, universe_theme='amethyst' WHERE id=$1", [user.id]);
  await client.query("INSERT INTO data_deletion_log (telegram_id, scope) VALUES ($1,'data')", [user.telegram_id]);
  return { removed, retained: RETAINED_ON_DATA_DELETE };
}

export async function deleteMyAccount(client, user) {
  // Cancelling a monthly Stars subscription happens inside Telegram, so the app can only warn about it.
  const { rows: [sub] } = await client.query(
    'SELECT EXISTS (SELECT 1 FROM premium_payments WHERE user_id=$1 AND recurring AND refunded_at IS NULL AND expires_at > now()) AS active', [user.id]);
  const removed = await deleteUserContent(client, user.id);
  for (const table of ACCOUNT_TABLES) removed[table] = await count(client, `DELETE FROM ${table} WHERE user_id=$1`, [user.id]);
  await client.query("INSERT INTO data_deletion_log (telegram_id, scope) VALUES ($1,'account')", [user.telegram_id]);
  removed.users = await count(client, 'DELETE FROM users WHERE id=$1', [user.id]);
  return { removed, retained: RETAINED_ON_ACCOUNT_DELETE, subscriptionMayRenew: Boolean(sub.active) };
}
