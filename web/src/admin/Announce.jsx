import { useState } from 'react';
import { get, post } from './api.js';
import { useLoad, Load, Pill, Empty, Confirm, useAdmin, when } from './parts.jsx';

const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export default function Announce() {
  const { canEdit, toast } = useAdmin();
  const state = useLoad(() => get('/announcements'));
  const [text, setText] = useState('');
  const [audience, setAudience] = useState('all');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const act = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast(e.message); }
    setBusy(false);
  };
  return (
    <Load state={state}>{(d) => (
      <>
        {!d.botReady && <p className="card bad">The public bot is not running, so nothing can be sent.</p>}
        {canEdit && (
          <form className="card" onSubmit={(e) => { e.preventDefault(); act(async () => setPreview({ ...(await post('/announcements/preview', { text, audience })), clientKey: newKey() })); }}>
            <label>Message<textarea className="field" rows={5} maxLength={3500} required value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your announcement" /></label>
            <label>Send to
              <select className="field" value={audience} onChange={(e) => setAudience(e.target.value)}>
                {Object.entries(d.audiences).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <button className="btn" disabled={busy || !text.trim()}>Preview</button>
            <button type="button" className="btn ghost" disabled={busy || !text.trim()} onClick={() => act(async () => { await post('/announcements/test', { text }); toast('Test sent to you in the public bot'); })}>Send a test to me</button>
          </form>
        )}
        {preview && (
          <Confirm title="Send this announcement?" action={`Send to ${preview.recipients} user(s)`}
            body={<><p className="bubble">{preview.text}</p><p>Audience: {d.audiences[preview.audience]} — {preview.recipients} user(s). This cannot be undone.</p></>}
            onConfirm={async () => {
              await post('/announcements', { text: preview.text, audience: preview.audience, clientKey: preview.clientKey, confirm: true });
              toast('Sending started'); setText(''); state.reload();
            }}
            onClose={() => setPreview(null)} />
        )}
        <div className="head"><h2>History</h2><button className="btn ghost small" onClick={state.reload}>Refresh</button></div>
        {!d.announcements.length && <Empty>Nothing sent yet.</Empty>}
        {d.announcements.map((a) => (
          <div className="card log" key={a.id}>
            <p className="bubble">{a.text || '(picture)'}</p>
            <small className="muted">{when(a.created_at)} · {d.audiences[a.audience] || a.audience}</small>
            <span><Pill tone={a.status === 'done' ? 'ok' : a.status === 'sending' ? 'gold' : 'bad'}>{a.status}</Pill> Delivered {a.sent}{a.total !== null ? ` of ${a.total}` : ''} · Failed {a.failed}</span>
          </div>
        ))}
      </>
    )}</Load>
  );
}
