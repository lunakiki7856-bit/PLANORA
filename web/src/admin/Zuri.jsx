import { useState } from 'react';
import { get, post, patch } from './api.js';
import { useLoad, Load, Stat, Chart, Row, Pill, Empty, Confirm, useAdmin, when } from './parts.jsx';

function Controls({ z, reload }) {
  const { toast } = useAdmin();
  const [form, setForm] = useState({ zuriFreeDaily: z.freeDaily, zuriPremiumDaily: z.premiumDaily, zuriModel: z.modelOverride });
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await patch('/settings', { zuriFreeDaily: Number(form.zuriFreeDaily), zuriPremiumDaily: Number(form.zuriPremiumDaily), zuriModel: form.zuriModel.trim() });
      toast('Saved'); reload();
    } catch (err) { toast(err.message); }
    setBusy(false);
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <form className="card" onSubmit={save}>
      <h3>Limits and configuration</h3>
      <label>Free messages per day<input className="field" type="number" min="0" max="1000" required value={form.zuriFreeDaily} onChange={set('zuriFreeDaily')} /></label>
      <label>Premium messages per day<input className="field" type="number" min="0" max="5000" required value={form.zuriPremiumDaily} onChange={set('zuriPremiumDaily')} /></label>
      <label>AI model (leave empty for the server default)<input className="field" value={form.zuriModel} maxLength={60} pattern="[A-Za-z0-9._\-]*" placeholder={z.model} onChange={set('zuriModel')} /></label>
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      <button type="button" className={`btn ${z.enabled ? 'danger' : ''}`} onClick={() => setAsk(true)}>{z.enabled ? 'Pause ZURI for everyone' : 'Turn ZURI back on'}</button>
      {ask && (
        <Confirm title={z.enabled ? 'Pause ZURI?' : 'Turn ZURI on?'} danger={z.enabled} action={z.enabled ? 'Pause' : 'Turn on'}
          body={z.enabled ? 'Users will see that ZURI is paused.' : 'Users can chat with ZURI again.'}
          onConfirm={async () => { await patch('/settings', { zuriEnabled: !z.enabled }); reload(); }} onClose={() => setAsk(false)} />
      )}
    </form>
  );
}

export default function Zuri() {
  const { canEdit } = useAdmin();
  const state = useLoad(() => get('/zuri'));
  const [test, setTest] = useState(null);
  const run = async () => {
    setTest({ running: true });
    try { setTest(await post('/zuri/test')); } catch (e) { setTest({ ok: false, problem: e.message }); }
    state.reload();
  };
  return (
    <Load state={state}>{(z) => (
      <>
        <div className="card">
          <Row label="Status">{!z.configured ? <Pill tone="bad">Not connected</Pill> : !z.enabled ? <Pill>Paused</Pill> : <Pill tone="ok">Switched on</Pill>}</Row>
          <Row label="Provider">{z.provider}</Row>
          <Row label="Model">{z.model}</Row>
          {canEdit && <button className="btn" disabled={test?.running} onClick={run}>{test?.running ? 'Asking ZURI…' : 'Test ZURI now'}</button>}
          {test && !test.running && (
            <p role="status" className={test.ok ? 'good' : 'bad'}>
              {test.ok ? `Working: the AI replied in ${(test.ms / 1000).toFixed(1)} seconds.` : `Not working: ${test.problem}`}
            </p>
          )}
        </div>
        <h2>Last 7 days</h2>
        <div className="grid">
          <Stat label="Requests" value={z.totals.total} />
          <Stat label="Answered" value={z.totals.total ? `${Math.round((z.totals.ok / z.totals.total) * 100)}%` : '—'} />
          <Stat label="Failed" value={z.totals.failed} />
          <Stat label="Average speed" value={z.totals.ok ? `${(z.totals.avg_ms / 1000).toFixed(1)}s` : '—'} />
        </div>
        <p className="muted">Counting started when this dashboard was installed. Today: {z.usage.messages_today} message(s) from {z.usage.users_today} user(s).</p>
        <Chart title="Requests, last 14 days" rows={z.daily} unit="requests" />
        {canEdit && <Controls z={z} reload={state.reload} />}
        <h2>Failure log</h2>
        {!z.failures.length && <Empty>No failures recorded in the last 30 days.</Empty>}
        {z.failures.map((f) => (
          <div className="card log" key={f.id}><strong>{f.source}</strong><small className="muted">{when(f.created_at)}</small><p>{f.message}</p></div>
        ))}
      </>
    )}</Load>
  );
}
