import { useState } from 'react';
import { get, post, patch } from './api.js';
import { useLoad, Load, Stat, Chart, Row, Pill, Empty, Tabs, Confirm, useAdmin, day, when, num } from './parts.jsx';

export function Premium() {
  const { canEdit, toast } = useAdmin();
  const [refund, setRefund] = useState(null);
  const state = useLoad(() => get('/premium'));
  return (
    <Load state={state}>{({ totals: t, payments }) => (
      <>
        <div className="grid">
          <Stat label="Active premium" value={t.active} note={`${t.expiring_week} end within 7 days`} />
          <Stat label="Expired" value={t.expired} />
          <Stat label="Stars, 30 days" value={t.stars_month} />
          <Stat label="Stars, all time" value={t.stars_all} note={`${t.refunds} refund(s)`} />
        </div>
        {t.unmatched > 0 && <p className="card bad">{t.unmatched} payment(s) arrived without a matching account. Check them below.</p>}
        <h2>Latest transactions</h2>
        {!payments.length && <Empty>No Telegram Stars payments yet.</Empty>}
        {payments.map((p) => (
          <div className="card log" key={p.charge_id}>
            <strong>{num(p.stars)} Stars · {p.plan_code || 'unknown plan'}{p.recurring ? ' (monthly renewal)' : ''}</strong>
            <small className="muted">{when(p.paid_at)} · {p.first_name || `ID ${p.telegram_id}`}{p.username ? ` @${p.username}` : ''}</small>
            <span>
              {p.refunded_at ? <Pill tone="bad">Refunded</Pill> : p.applied ? <Pill tone="ok">Verified</Pill> : <Pill tone="gold">Not matched</Pill>}
              {!p.refunded_at && p.expires_at && <> {new Date(p.expires_at) > new Date() ? 'Ends' : 'Ended'} {day(p.expires_at)}</>}
            </span>
            <small className="muted break">Payment ID: {p.charge_id}</small>
            {canEdit && !p.refunded_at && <button className="btn ghost small" onClick={() => setRefund(p)}>Refund</button>}
          </div>
        ))}
        {refund && (
          <Confirm title="Refund this payment?" danger action={`Refund ${refund.stars} Stars`}
            body="Telegram returns the Stars to the user and the Premium time is removed. This cannot be undone."
            onConfirm={async () => { await post('/premium/refund', { chargeId: refund.charge_id, confirm: true }); toast('Refunded'); state.reload(); }}
            onClose={() => setRefund(null)} />
        )}
      </>
    )}</Load>
  );
}

export function Analytics() {
  const [days, setDays] = useState('30');
  const state = useLoad(() => get('/analytics', { days }), [days]);
  return (
    <>
      <Tabs value={days} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} onChange={setDays} />
      <Load state={state}>{({ signups, active, zuri, stars, features, engagement: e }) => (
        <>
          <div className="grid">
            <Stat label="Active today" value={e.dau} />
            <Stat label="Active, 30 days" value={e.mau} />
            <Stat label="Premium conversion" value={e.users ? `${((e.payers / e.users) * 100).toFixed(1)}%` : '—'} note={`${e.payers} of ${e.users} paid`} />
            <Stat label="Tasks completed" value={e.tasks ? `${Math.round((e.tasks_done / e.tasks) * 100)}%` : '—'} note={`${e.tasks_done} of ${e.tasks}`} />
          </div>
          <Chart title="New users" rows={signups} unit="new" />
          <Chart title="Daily active users" rows={active} unit="active" />
          <Chart title="ZURI requests" rows={zuri} unit="requests" />
          <Chart title="Stars received" rows={stars} unit="Stars" />
          <div className="card">
            <h3>Feature usage (users who have used it)</h3>
            {Object.entries(features).map(([label, n]) => (
              <div className="meter" key={label}>
                <Row label={label}>{n}</Row>
                <div><i style={{ width: `${e.users ? Math.min(100, (n / e.users) * 100) : 0}%` }} /></div>
              </div>
            ))}
          </div>
        </>
      )}</Load>
    </>
  );
}

const Check = ({ ok, children }) => <><Pill tone={ok ? 'ok' : 'bad'}>{ok ? 'OK' : 'Problem'}</Pill> {children}</>;

export function System() {
  const state = useLoad(() => get('/system'));
  return (
    <Load state={state}>{({ health: h, publicBot, adminBot, zuri, version, migrations, errors }) => (
      <>
        <button className="btn ghost" disabled={state.loading} onClick={state.reload}>{state.loading ? 'Checking…' : 'Check again'}</button>
        <div className="card">
          <Row label="Backend"><Check ok>up {Math.round(h.uptimeSeconds / 60)} min · {h.memoryMb} MB</Check></Row>
          <Row label="Database"><Check ok={h.ok}>{h.dbLatencyMs} ms</Check></Row>
          {[['Public bot', publicBot], ['Admin bot', adminBot]].map(([label, b]) => (
            <Row label={label} key={label}><Check ok={b.ok && !b.lastError}>{b.ok ? `@${b.username}` : b.detail}</Check>{b.lastError && <small className="bad"> {b.lastError}</small>}</Row>
          ))}
          <Row label="ZURI provider"><Check ok={zuri.ok}>{zuri.detail}</Check></Row>
          <Row label="Version">{version}</Row>
          <Row label="Database updates"><Check ok={!migrations.pending.length}>{migrations.applied.length} applied{migrations.pending.length ? `, ${migrations.pending.length} waiting` : ''}</Check></Row>
        </div>
        <h2>Error log</h2>
        {!errors.length && <Empty>No errors recorded.</Empty>}
        {errors.map((x) => <div className="card log" key={x.id}><strong>{x.source}</strong><small className="muted">{when(x.created_at)}</small><p>{x.message}</p></div>)}
      </>
    )}</Load>
  );
}

const SWITCHES = [
  ['notifyPayments', 'Tell me about new payments', 'A message from the admin bot.'],
  ['notifyZuriFailures', 'Tell me when ZURI fails', 'At most once an hour.'],
  ['userReminders', 'Send reminders to users', 'Daily summary, deadlines and task reminders.'],
];

export function Settings() {
  const { canEdit, toast } = useAdmin();
  const state = useLoad(() => get('/settings'));
  const [message, setMessage] = useState(null);
  const [ask, setAsk] = useState(false);
  const save = async (body) => {
    try { await patch('/settings', body); toast('Saved'); state.reload(); } catch (e) { toast(e.message); }
  };
  return (
    <Load state={state}>{({ settings: s, admins, app }) => (
      <>
        <h2>Maintenance mode</h2>
        <div className="card">
          <Row label="Now">{s.maintenanceOn ? <Pill tone="bad">On: users are locked out</Pill> : <Pill tone="ok">Off</Pill>}</Row>
          <label>Message for users<input className="field" maxLength={300} disabled={!canEdit} placeholder="PLANORA is being updated. Please come back soon." value={message ?? s.maintenanceMessage} onChange={(e) => setMessage(e.target.value)} /></label>
          {canEdit && <button className={`btn ${s.maintenanceOn ? '' : 'danger'}`} onClick={() => setAsk(true)}>{s.maintenanceOn ? 'Turn maintenance off' : 'Turn maintenance on'}</button>}
        </div>
        <h2>Notifications</h2>
        <div className="card">
          {SWITCHES.map(([key, label, hint]) => (
            <label className="switch" key={key}>
              <span>{label}<small className="muted">{hint}</small></span>
              <input type="checkbox" disabled={!canEdit} checked={s[key]} onChange={(e) => save({ [key]: e.target.checked })} />
            </label>
          ))}
        </div>
        <h2>Administrators</h2>
        <div className="card">
          {admins.map((a) => <Row label={a.id} key={a.id}><Pill tone="gold">{a.role}</Pill></Row>)}
          <p className="muted">Owners can change things, viewers can only look. The list is set in Render, not here, so nobody can add themselves.</p>
        </div>
        <h2>App configuration</h2>
        <div className="card">
          <Row label="Address"><span className="break">{app.url || '—'}</span></Row>
          <Row label="Telegram mode">{app.telegramMode}</Row>
          <Row label="Monthly price">{app.monthlyStars} Stars</Row>
          <Row label="Yearly price">{app.yearlyStars} Stars</Row>
        </div>
        {ask && (
          <Confirm title={s.maintenanceOn ? 'Open PLANORA again?' : 'Lock PLANORA for maintenance?'} danger={!s.maintenanceOn} action={s.maintenanceOn ? 'Turn off' : 'Turn on'}
            body={s.maintenanceOn ? 'Users can use the app again.' : 'Users cannot use the app until you turn this off. Administrators still can.'}
            onConfirm={async () => { await patch('/settings', { maintenanceOn: !s.maintenanceOn, maintenanceMessage: message ?? s.maintenanceMessage }); state.reload(); }}
            onClose={() => setAsk(false)} />
        )}
      </>
    )}</Load>
  );
}

export function Audit() {
  const state = useLoad(() => get('/audit'));
  return (
    <Load state={state}>{({ entries }) => (
      <>
        {!entries.length && <Empty>No actions recorded yet.</Empty>}
        {entries.map((e) => (
          <div className="card log" key={e.id}>
            <strong>{e.action}{e.target ? `: ${e.target}` : ''}</strong>
            <small className="muted">{when(e.created_at)} · admin {e.admin_id}</small>
          </div>
        ))}
      </>
    )}</Load>
  );
}
