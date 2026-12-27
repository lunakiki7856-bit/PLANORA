import pg from 'pg';
import { config } from './config.js';
import { sslOptions } from './services/dbSsl.js';
import { redact } from './services/redact.js';

// Return DATE as 'YYYY-MM-DD' strings and BIGINT as numbers (ids stay far below 2^53).
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(20, (v) => Number(v));

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  ssl: sslOptions({ isProd: config.isProd, databaseUrl: config.databaseUrl, mode: config.databaseSsl, caCert: config.databaseCaCert }),
});

// Hosted databases drop idle connections. Without a listener that 'error' event would crash the server.
pool.on('error', (e) => console.error('Database connection error:', e.message));

export const query = (text, params) => pool.query(text, params);

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function logError(source, err) {
  try {
    await query('INSERT INTO error_log (source, message, stack) VALUES ($1,$2,$3)', [
      source,
      redact(err?.message || err).slice(0, 500),
      redact(err?.stack || '').slice(0, 4000),
    ]);
  } catch {
    console.error('Could not write to error_log');
  }
}
