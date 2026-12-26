import { useEffect, useRef } from 'react';
import { useApp } from '../context.jsx';
import Icon from './Icon.jsx';
import { pushCloser } from '../lib/backStack.js';

export function Sheet({ title, onClose, children }) {
  const { t } = useApp();
  const ref = useRef(null);
  // Always call the latest onClose without re-running the effect: parents often pass a new function on every render,
  // and re-running would pull focus out of the text field the person is typing in (closing the phone keyboard).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement;
    const close = () => closeRef.current();
    const onKey = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    const removeCloser = pushCloser(close); // Telegram / Android Back closes the sheet
    if (ref.current && !ref.current.contains(document.activeElement)) ref.current.focus({ preventScroll: true });
    return () => { document.removeEventListener('keydown', onKey); removeCloser(); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && closeRef.current()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="sheet-grab" />
        <h2>{title}</h2>
        {children}
        <button type="button" className="sr-only" onClick={() => closeRef.current()}>{t('common.close')}</button>
      </div>
    </div>
  );
}

export function ConfirmSheet({ title, body, confirmLabel, onConfirm, onClose, danger = true }) {
  const { t } = useApp();
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="muted" style={{ marginBottom: 20 }}>{body}</p>
      <div style={{ display: 'grid', gap: 8 }}>
        <button className={`btn ${danger ? 'danger' : ''}`} onClick={onConfirm}>{confirmLabel}</button>
        <button className="btn ghost" onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Sheet>
  );
}

export function Empty({ icon = 'star', title, body, action }) {
  return (
    <div className="empty">
      <div className="mark"><Icon name={icon} /></div>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export function Loading({ rows = 3 }) {
  return <div aria-busy="true">{Array.from({ length: rows }, (_, i) => <div className="skeleton" key={i} />)}</div>;
}

export function ErrorState({ error, onRetry }) {
  const { t, errorText } = useApp();
  return (
    <div className="empty">
      <p>{errorText(error)}</p>
      {onRetry && <button className="btn ghost small" onClick={onRetry}>{t('common.retry')}</button>}
    </div>
  );
}

export const Bar = ({ value }) => <div className="bar" role="presentation"><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;

export function Check({ checked, onChange, label }) {
  return (
    <button type="button" className="hit" role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
      <span className="check" aria-checked={checked}><Icon name="check" /></span>
    </button>
  );
}

export function Switch({ checked, onChange, label }) {
  return <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />;
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button type="button" key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Toast() {
  const { toast } = useApp();
  return toast ? <div className={`toast ${toast.type === 'error' ? 'error' : ''}`} role="status" key={toast.id}>{toast.message}</div> : null;
}

export function Orb({ size, thinking, big }) {
  return <span className={`orb ${big ? 'big' : ''} ${thinking ? 'thinking' : ''}`} style={size ? { '--size': `${size}px` } : undefined} aria-hidden="true" />;
}

export function PageHead({ title, sub, right }) {
  return (
    <header className="page-head">
      <div><h1>{title}</h1>{sub && <p className="muted" style={{ marginTop: 2 }}>{sub}</p>}</div>
      {right}
    </header>
  );
}
