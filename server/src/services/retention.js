// Retention rules, as SQL the maintenance job runs. Kept free of imports so it can be tested with a recording client.
export const RETENTION = {
  errorLogDays: 30,
  notificationLogDays: 60,
  pendingOrderDays: 7,
  deletionLogDays: 730,
  zuriMessagesPerUser: 1000,
  zuriEventDays: 90,
  auditLogDays: 365,
};

/** `run(sql, params)` executes a statement. `paymentRecordDays` comes from PAYMENT_RECORD_RETENTION_DAYS. */
export async function runRetention(run, { paymentRecordDays }) {
  const r = RETENTION;
  const out = {};
  const exec = async (key, sql, params = []) => { out[key] = (await run(sql, params)).rowCount; };
  await exec('error_log', "DELETE FROM error_log WHERE created_at < now() - make_interval(days => $1)", [r.errorLogDays]);
  await exec('notification_log', "DELETE FROM notification_log WHERE sent_on < (now() - make_interval(days => $1))::date", [r.notificationLogDays]);
  await exec('premium_orders', `DELETE FROM premium_orders o WHERE o.status='pending' AND o.created_at < now() - make_interval(days => $1)
      AND NOT EXISTS (SELECT 1 FROM premium_payments p WHERE p.order_id = o.id)`, [r.pendingOrderDays]);
  await exec('data_deletion_log', "DELETE FROM data_deletion_log WHERE deleted_at < now() - make_interval(days => $1)", [r.deletionLogDays]);
  // Chat history: keep each person's newest N messages. ZURI only ever reads the last 24, so nothing the user sees as "recent" is lost.
  await exec('zuri_messages', `DELETE FROM zuri_messages m USING (
      SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY id DESC) AS rn FROM zuri_messages) x WHERE x.rn > $1
    ) old WHERE m.id = old.id`, [r.zuriMessagesPerUser]);
  await exec('zuri_events', 'DELETE FROM zuri_events WHERE created_at < now() - make_interval(days => $1)', [r.zuriEventDays]);
  await exec('admin_audit_log', 'DELETE FROM admin_audit_log WHERE created_at < now() - make_interval(days => $1)', [r.auditLogDays]);
  if (paymentRecordDays > 0) {
    await exec('payment_ledger', 'DELETE FROM payment_ledger WHERE paid_at < now() - make_interval(days => $1)', [paymentRecordDays]);
  }
  return out;
}
