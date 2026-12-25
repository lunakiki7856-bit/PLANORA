import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync, daysBetween, ymd } from '../hooks.js';
import { formatDate } from '../format.js';
import { haptic } from '../lib/tg.js';
import Icon from '../components/Icon.jsx';
import { ConfirmSheet, Empty, ErrorState, Loading, PageHead, Sheet } from '../components/ui.jsx';

function Editor({ letter, earliest, onClose, onSaved }) {
  const { t, locale, notify, errorText } = useApp();
  const [f, setF] = useState({ title: letter?.title || '', body: letter?.body || '', deliverOn: letter?.deliverOn || '' });
  const [busy, setBusy] = useState(false);
  const save = async (status) => {
    if (status === 'scheduled' && !f.deliverOn) { notify(t('letters.needDate'), 'error'); return; }
    if (status === 'scheduled' && !f.body.trim()) { notify(t('letters.needBody'), 'error'); return; }
    setBusy(true);
    try {
      const body = { title: f.title, body: f.body, deliverOn: f.deliverOn || null, status };
      if (letter) await api.updateLetter(letter.id, body); else await api.createLetter(body);
      haptic('success');
      notify(status === 'scheduled' ? t('letters.scheduled', { date: formatDate(`${f.deliverOn}T12:00:00`, locale, { dateStyle: 'long' }) }) : t('letters.draftSaved'));
      onSaved();
    } catch (e) { notify(errorText(e), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={t('letters.new')} onClose={onClose}>
      <div className="paper">
        <input className="paper-title" aria-label={t('letters.titleField')} required maxLength={100} placeholder={t('letters.titlePh')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <textarea className="paper-body" aria-label={t('letters.bodyPh')} maxLength={10000} placeholder={t('letters.bodyPh')} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
      </div>
      <div className="field" style={{ marginTop: 16 }}><label htmlFor="ld">{t('letters.deliverOn')}</label>
        <input id="ld" className="input" type="date" min={earliest} value={f.deliverOn} onChange={(e) => setF({ ...f, deliverOn: e.target.value })} /></div>
      <div style={{ display: 'grid', gap: 8 }}>
        <button className="btn" disabled={busy || !f.title.trim()} onClick={() => save('scheduled')}><Icon name="lock" />{t('letters.seal')}</button>
        <button className="btn ghost" disabled={busy || !f.title.trim()} onClick={() => save('draft')}>{t('letters.saveDraft')}</button>
      </div>
      <p className="muted small" style={{ marginTop: 12 }}>{t('letters.private')}</p>
    </Sheet>
  );
}

function Reader({ id, earliest, onClose, onChanged }) {
  const { t, locale, notify, errorText } = useApp();
  const { data, error, reload } = useAsync(() => api.letter(id), [id]);
  const [mode, setMode] = useState(null);
  if (error && !data) return <Sheet title={t('letters.title')} onClose={onClose}><ErrorState error={error} onRetry={reload} /></Sheet>;
  if (!data) return <Sheet title={t('letters.title')} onClose={onClose}><Loading rows={3} /></Sheet>;
  const l = data.letter;
  const d = (iso, o = { dateStyle: 'long' }) => formatDate(iso.length === 10 ? `${iso}T12:00:00` : iso, locale, o);
  const unseal = async () => {
    try { await api.updateLetter(data.letter.id, { status: 'draft' }); notify(t('letters.unsealed')); onChanged(); onClose(); } catch (e) { notify(errorText(e), 'error'); }
  };
  if (mode === 'edit') return <Editor letter={l} earliest={earliest} onClose={() => setMode(null)} onSaved={() => { setMode(null); reload(); onChanged(); }} />;
  return (
    <Sheet title={l.title} onClose={onClose}>
      {l.sealed ? (
        <div className="paper sealed"><span className="wax" aria-hidden="true" /><h3>{t('letters.sealed', { date: d(l.deliverOn) })}</h3><p className="muted">{t('letters.sealedBody')}</p></div>
      ) : (
        <article className="paper"><p className="paper-meta">{t('letters.written', { date: d(l.createdAt) })}{l.deliveredAt && ` · ${t('letters.arrivedOn', { date: d(l.deliveredAt) })}`}</p><p className="story letter-text">{l.body}</p></article>
      )}
      <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
        {l.status === 'scheduled' && <button className="btn ghost" onClick={unseal}>{t('letters.unseal')}</button>}
        {l.status === 'draft' && <button className="btn ghost" onClick={() => setMode('edit')}><Icon name="edit" />{t('common.edit')}</button>}
        <button className="btn danger" onClick={() => setMode('delete')}><Icon name="trash" />{t('common.delete')}</button>
      </div>
      {mode === 'delete' && <ConfirmSheet title={t('letters.deleteTitle')} body={t('letters.deleteBody')} confirmLabel={t('common.delete')} onClose={() => setMode(null)}
        onConfirm={async () => { try { await api.deleteLetter(l.id); onChanged(); onClose(); } catch (e) { notify(errorText(e), 'error'); } }} />}
    </Sheet>
  );
}

export default function Letters({ go }) {
  const { t, locale, notify, errorText } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.letters(), []);
  const [editor, setEditor] = useState(false); const [open, setOpen] = useState(null);
  if (loading && !data) return <><PageHead title={t('letters.title')} /><Loading rows={3} /></>;
  if (error && !data) return <><PageHead title={t('letters.title')} /><ErrorState error={error} onRetry={reload} /></>;
  const by = (s) => data.letters.filter((l) => l.status === s);
  const Item = ({ l, children }) => (
    <li><button className={`letter-row ${l.status}`} onClick={() => setOpen(l.id)}>
      <span className={`letter-ico ${l.status === 'delivered' && !l.opened ? 'new' : ''}`}><Icon name={l.status === 'scheduled' ? 'lock' : 'letters'} /></span>
      <span className="grow"><strong>{l.title}</strong><span className="muted small">{children}</span></span>
      {l.status === 'delivered' && !l.opened && <span className="pill">{t('letters.new.badge')}</span>}
    </button></li>
  );
  const day = (s) => formatDate(s.length === 10 ? `${s}T12:00:00` : s, locale, { dateStyle: 'medium' });
  const empty = data.letters.length === 0;
  const Section = ({ title, items, line }) => items.length > 0 && <section><div className="section-title"><h2>{title}</h2></div><ul className="rooms">{items.map((l) => <Item key={l.id} l={l}>{line(l)}</Item>)}</ul></section>;
  return (
    <div className="stack">
      <PageHead title={t('letters.title')} sub={t('letters.sub')} right={<button className="btn small" onClick={() => setEditor(true)}><Icon name="plus" />{t('letters.new')}</button>} />
      {empty && <Empty icon="letters" title={t('letters.emptyTitle')} body={t('letters.emptyBody')} action={<button className="btn" onClick={() => setEditor(true)}>{t('letters.new')}</button>} />}
      <Section title={t('letters.arrived')} items={by('delivered')} line={(l) => t('letters.arrivedOn', { date: day(l.deliveredAt) })} />
      <Section title={t('letters.waiting')} items={by('scheduled')} line={(l) => `${day(l.deliverOn)} · ${t('letters.daysTo', { n: Math.max(0, daysBetween(ymd(), l.deliverOn)) })}`} />
      <Section title={t('letters.drafts')} items={by('draft')} line={(l) => t('letters.written', { date: day(l.createdAt) })} />
      {editor && <Editor earliest={data.earliest} onClose={() => setEditor(false)} onSaved={() => { setEditor(false); reload(); }} />}
      {open && <Reader id={open} earliest={data.earliest} onClose={() => setOpen(null)} onChanged={reload} />}
    </div>
  );
}
