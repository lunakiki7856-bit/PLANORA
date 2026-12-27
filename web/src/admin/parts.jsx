import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export const Admin = createContext({ canEdit: false, toast: () => {} });
export const useAdmin = () => useContext(Admin);

export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => live && setState({ data, error: null, loading: false }))
      .catch((error) => live && setState({ data: null, error, loading: false }));
    return () => { live = false; };
  }, [...deps, n]);
  return { ...state, reload: useCallback(() => setN((v) => v + 1), []) };
}

/** Loading, error and ready states in one place. */
export function Load({ state, children }) {
  if (state.error) {
    return (
      <div className="card center" role="alert">
        <p>{state.error.message}</p>
        <button className="btn" onClick={state.reload}>Try again</button>
      </div>
    );
  }
  if (!state.data) return <div aria-busy="true"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>;
  return children(state.data);
}

export const num = (n) => Number(n || 0).toLocaleString('en-US');
export const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const when = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export const Stat = ({ label, value, note }) => (
  <div className="card stat"><span className="muted">{label}</span><strong>{typeof value === 'number' ? num(value) : value}</strong>{note && <small>{note}</small>}</div>
);
export const Row = ({ label, children }) => <div className="row"><span className="muted">{label}</span><span>{children}</span></div>;
export const Pill = ({ tone = '', children }) => <span className={`pill ${tone}`}>{children}</span>;
export const Empty = ({ children }) => <p className="muted center pad">{children}</p>;

export const Tabs = ({ value, options, onChange }) => (
  <div className="tabs" role="group">
    {options.map(([id, label]) => <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>)}
  </div>
);

/** Bar chart from [{ day, n }]. Tap a bar to read that day. */
export function Chart({ title, rows, unit = '' }) {
  const [picked, setPicked] = useState(null);
  const max = Math.max(1, ...rows.map((r) => r.n));
  const total = rows.reduce((a, r) => a + r.n, 0);
  const shown = picked !== null ? rows[picked] : null;
  return (
    <figure className="card chart">
      <figcaption><h3>{title}</h3><span className="muted">{shown ? `${day(shown.day)}: ${num(shown.n)} ${unit}` : `Highest day: ${num(total ? max : 0)} ${unit}`}</span></figcaption>
      <div className="bars">
        {rows.map((r, i) => (
          <button type="button" key={r.day} aria-label={`${r.day}: ${r.n}`} onClick={() => setPicked(i)} className={picked === i ? 'on' : ''}>
            <i style={{ height: `${r.n ? Math.max(4, (r.n / max) * 100) : 0}%` }} />
          </button>
        ))}
      </div>
      <div className="axis muted"><span>{rows[0] && day(rows[0].day)}</span><span>{rows.length && day(rows[rows.length - 1].day)}</span></div>
    </figure>
  );
}

/** Asks before anything that changes something for users. */
export function Confirm({ title, body, action, danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const { toast } = useAdmin();
  const go = async () => {
    setBusy(true);
    try { await onConfirm(); onClose(); } catch (e) { toast(e.message); setBusy(false); }
  };
  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <div className="muted">{body}</div>
        <button className={`btn ${danger ? 'danger' : ''}`} disabled={busy} onClick={go}>{busy ? 'Please wait…' : action}</button>
        <button className="btn ghost" disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
