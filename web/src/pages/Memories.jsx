import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { ymd } from '../hooks.js';
import { formatDate } from '../format.js';
import { haptic } from '../lib/tg.js';
import { catLabel } from '../lib/categories.js';
import Icon from '../components/Icon.jsx';
import CategoryPicker from '../components/CategoryPicker.jsx';
import PhotoPicker from '../components/PhotoPicker.jsx';
import { Photo } from '../components/Photo.jsx';
import { ConfirmSheet, Empty, ErrorState, Loading, PageHead, Sheet } from '../components/ui.jsx';

const DEFAULTS = ['moments', 'family', 'friends', 'travel', 'milestones', 'gratitude'];

function MemoryForm({ memory, categories, onClose, onSaved }) {
  const { t, notify, errorText } = useApp();
  const [f, setF] = useState({ title: memory?.title || '', body: memory?.body || '', category: memory?.category || 'moments', date: memory?.date || ymd(), photoId: memory?.photoId || null });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      if (memory) await api.updateMemory(memory.id, f); else await api.createMemory(f);
      haptic('success'); notify(t('memories.saved')); onSaved();
    } catch (err) { notify(errorText(err), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={t(memory ? 'memories.edit' : 'memories.new')} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="mt">{t('memories.titleField')}</label><input id="mt" className="input" required maxLength={100} placeholder={t('memories.titlePh')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div className="field"><label htmlFor="mb">{t('memories.story')}</label><textarea id="mb" className="textarea" maxLength={4000} placeholder={t('memories.storyPh')} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
        <div className="field"><label htmlFor="md">{t('common.date')}</label><input id="md" className="input" type="date" max={ymd()} required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div className="field"><span className="label">{t('memories.category')}</span>
          <CategoryPicker prefix="mcat" defaults={DEFAULTS} extra={categories} value={f.category} onChange={(category) => setF({ ...f, category })} addLabel={t('memories.newCategory')} placeholder={t('memories.categoryPh')} /></div>
        <div className="field"><span className="label">{t('memories.photo')}</span>
          <PhotoPicker value={f.photoId} onChange={(photoId) => setF({ ...f, photoId })} addLabel={t('memories.addPhoto')} changeLabel={t('memories.changePhoto')} removeLabel={t('memories.removePhoto')} /></div>
        <button className="btn block" disabled={busy || !f.title.trim() || !f.category}>{t('common.save')}</button>
      </form>
    </Sheet>
  );
}

export default function Memories() {
  const { t, locale, notify, errorText } = useApp();
  const [state, setState] = useState({ items: [], next: null, cats: [], loading: true, error: null });
  const [filter, setFilter] = useState(null);
  const [form, setForm] = useState(null); // null | {} | memory
  const [view, setView] = useState(null); const [del, setDel] = useState(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const seq = useRef(0);
  const load = async (cursor, cat = filter, replace = false) => {
    const mine = ++seq.current; // a slow answer for an earlier filter must not overwrite a newer one
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const r = await api.memories({ cursor, category: cat || undefined });
      if (!alive.current || mine !== seq.current) return;
      setState((s) => ({ items: replace ? r.memories : [...s.items, ...r.memories], next: r.nextCursor, cats: r.categories || s.cats, loading: false, error: null }));
    } catch (e) { if (alive.current && mine === seq.current) setState((s) => ({ ...s, loading: false, error: e })); }
  };
  useEffect(() => { load(undefined, filter, true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filter]);
  const reloadAll = () => load(undefined, filter, true);

  const groups = [];
  for (const m of state.items) {
    const key = m.date.slice(0, 7);
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, items: [] });
    groups[groups.length - 1].items.push(m);
  }
  const catNames = state.cats.map((c) => c.category);

  return (
    <div className="stack">
      <PageHead title={t('memories.title')} sub={t('memories.sub')} right={<button className="btn small" onClick={() => setForm({})}><Icon name="plus" />{t('memories.new')}</button>} />
      {state.cats.length > 1 && (
        <div className="chips scroll-x">
          <button className="chip" aria-pressed={!filter} onClick={() => setFilter(null)}>{t('common.all')}</button>
          {state.cats.map((c) => <button key={c.category} className="chip" aria-pressed={filter === c.category} onClick={() => setFilter(c.category)}>{catLabel('mcat', c.category, t)} · {c.n}</button>)}
        </div>
      )}
      {state.loading && state.items.length === 0 && <Loading rows={3} />}
      {state.error && state.items.length === 0 && <ErrorState error={state.error} onRetry={reloadAll} />}
      {!state.loading && !state.error && state.items.length === 0 && (
        filter ? <p className="muted">{t('memories.noneInCategory')}</p>
          : <Empty icon="memories" title={t('memories.emptyTitle')} body={t('memories.emptyBody')} action={<button className="btn" onClick={() => setForm({})}>{t('memories.new')}</button>} />
      )}
      <div className="timeline">
        {groups.map((g) => (
          <section key={g.key}>
            <h2 className="tl-month">{formatDate(`${g.key}-15T12:00:00`, locale, { month: 'long', year: 'numeric' })}</h2>
            {g.items.map((m) => (
              <button key={m.id} className="tl-item" onClick={() => setView(m)}>
                <span className="tl-day">{formatDate(`${m.date}T12:00:00`, locale, { day: 'numeric' })}</span>
                <span className="tl-body">
                  {m.photoId && <Photo id={m.photoId} className="tl-photo" />}
                  <strong>{m.title}</strong>
                  {m.body && <span className="tl-text">{m.body}</span>}
                  <span className="tag">{catLabel('mcat', m.category, t)}</span>
                </span>
              </button>
            ))}
          </section>
        ))}
      </div>
      {state.next && <button className="btn ghost block" disabled={state.loading} onClick={() => load(state.next)}>{t('memories.earlier')}</button>}

      {view && (
        <Sheet title={view.title} onClose={() => setView(null)}>
          <p className="muted small">{formatDate(`${view.date}T12:00:00`, locale, { dateStyle: 'full' })} · {catLabel('mcat', view.category, t)}</p>
          {view.photoId && <Photo id={view.photoId} className="view-photo" />}
          {view.body && <p className="story">{view.body}</p>}
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button className="btn ghost grow" onClick={() => { setForm(view); setView(null); }}><Icon name="edit" />{t('common.edit')}</button>
            <button className="btn danger grow" onClick={() => { setDel(view); setView(null); }}><Icon name="trash" />{t('common.delete')}</button>
          </div>
        </Sheet>
      )}
      {form && <MemoryForm memory={form.id ? form : null} categories={catNames} onClose={() => setForm(null)} onSaved={() => { setForm(null); reloadAll(); }} />}
      {del && <ConfirmSheet title={t('memories.deleteTitle')} body={t('memories.deleteBody')} confirmLabel={t('common.delete')} onClose={() => setDel(null)}
        onConfirm={async () => { try { await api.deleteMemory(del.id); setDel(null); notify(t('common.deleted')); reloadAll(); } catch (e) { notify(errorText(e), 'error'); } }} />}
    </div>
  );
}
