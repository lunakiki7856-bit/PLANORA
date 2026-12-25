/** Chooses the TLS settings for the database connection. Pure, so it is unit-tested. */
export function sslOptions({ isProd, databaseUrl, mode, caCert }) {
  const local = /localhost|127\.0\.0\.1/.test(databaseUrl || '');
  const m = mode || (isProd && !local ? 'no-verify' : 'off');
  if (m === 'off') return undefined;
  if (m === 'verify') return caCert ? { rejectUnauthorized: true, ca: caCert } : { rejectUnauthorized: true };
  return { rejectUnauthorized: false };
}
