import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync, ymd } from '../hooks.js';
import { formatDate } from '../format.js';
import { haptic } from '../lib/tg.js';
import { catLabel } from '../lib/categories.js';
import Icon from '../components/Icon.jsx';
import CategoryPicker from '../components/CategoryPicker.jsx';
import PhotoPicker from '../components/PhotoPicker.jsx';
import { Photo } from '../components/Photo.jsx';
import { Bar, ConfirmSheet, Empty, ErrorState, Loading, PageHead, Segmented, Sheet } from '../components/ui.jsx';

const DEFAULTS = ['personal', 'travel', 'career', 'home', 'health', 'learning', 'family', 'creative', 'money'];
const RATIOS = ['4 / 5', '1 / 1', '3 / 4', '5 / 4'];

function BoardForm({ board, onClose, onSaved }) {
  const { t, notify, errorText } = useApp();
  const [f, setF] = useState({ title: board?.title || '', description: board?.description || '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = board ? await api.updateBoard(board.id, f) : await api.createBoard(f); notify(t('dreams.saved')); onSaved(r.board); } catch (err) { notify(errorText(err), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={t(board ? 'dreams.editBoard' : 'dreams.newBoard')} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="bt">{t('dreams.boardName')}</label><input id="bt" className="input" required maxLength={60} placeholder={t('dreams.boardNamePh')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div className="field"><label htmlFor="bd">{t('dreams.boardDesc')}</label><textarea id="bd" className="textarea" maxLength={300} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <button className="btn block" disabled={busy || !f.title.trim()}>{t('common.save')}</button>
      </form>
    </Sheet>
  );
}

function DreamForm({ boardId, dream, categories, onClose, onSaved }) {
  const { t, notify, errorText } = useApp();
  const [f, setF] = useState({ inspiration: dream?.inspiration || false, title: dream?.title || '', description: dream?.description || '', category: dream?.category || 'personal',
    targetDate: dream?.targetDate || '', progress: dream?.progress || 0, imageId: dream?.imageId || null });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const body = { ...f, targetDate: f.inspiration ? null : f.targetDate || null, progress: Number(f.progress) };
      const r = dream ? await api.updateDream(dream.id, body) : await api.createDream({ ...body, boardId });
      haptic('success'); notify(t('dreams.saved')); onSaved(r);
    } catch (err) { notify(errorText(err), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={t(dream ? 'dreams.edit' : 'dreams.add')} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field"><Segmented label={t('dreams.kind')} value={f.inspiration ? 'i' : 'd'} onChange={(v) => setF({ ...f, inspiration: v === 'i' })}
          options={[{ value: 'd', label: t('dreams.kind.dream') }, { value: 'i', label: t('dreams.kind.inspiration') }]} /></div>
        <div className="field"><span className="label">{t('dreams.picture')}</span>
          <PhotoPicker value={f.imageId} onChange={(imageId) => setF({ ...f, imageId })} addLabel={t('dreams.addPicture')} changeLabel={t('dreams.changePicture')} removeLabel={t('dreams.removePicture')} /></div>
        <div className="field"><label htmlFor="dt">{t('dreams.title.field')}</label><input id="dt" className="input" required maxLength={100} placeholder={t('dreams.titlePh')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div className="field"><label htmlFor="dn">{t('dreams.why')}</label><textarea id="dn" className="textarea" maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div className="field"><span className="label">{t('dreams.category')}</span>
          <CategoryPicker prefix="dcat" defaults={DEFAULTS} extra={categories} value={f.category} onChange={(category) => setF({ ...f, category })} addLabel={t('memories.newCategory')} placeholder={t('memories.categoryPh')} /></div>
        {!f.inspiration && (
          <>
            <div className="field"><label htmlFor="dd">{t('dreams.target')} <span className="muted">({t('common.optional')})</span></label><input id="dd" className="input" type="date" value={f.targetDate} onChange={(e) => setF({ ...f, targetDate: e.target.value })} /></div>
            <div className="field"><label htmlFor="dp">{t('dreams.progress')}: {f.progress}%</label><input id="dp" type="range" min="0" max="100" step="5" value={f.progress} onChange={(e) => setF({ ...f, progress: e.target.value })} /></div>
          </>
        )}
        <button className="btn block" disabled={busy || !f.title.trim() || !f.category}>{t('common.save')}</button>
      </form>
    </Sheet>
  );
}

export default function Dreams({ go }) {
  const { t, locale, notify, errorText } = useApp();
  const boards = useAsync(() => api.boards(), []);
  const [boardId, setBoardId] = useState(null);
  const [kind, setKind] = useState('all'); const [cat, setCat] = useState(null);
  const [st, setSt] = useState({ items: [], next: null, cats: [], loading: false, error: null });
  const [sheet, setSheet] = useState(null); // {type, ...}
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const list = boards.data?.boards || [];
  const current = list.find((b) => b.id === boardId) || list[0];
  const cid = current?.id;

  const seq = useRef(0);
  const load = async (cursor, replace = false) => {
    if (!cid) return;
    const mine = ++seq.current; // a slow answer for an earlier filter must not overwrite a newer one
    setSt((s) => ({ ...s, loading: true, error: null }));
    try {
      const r = await api.dreams({ boardId: cid, category: cat || undefined, inspiration: kind === 'all' ? undefined : kind === 'i' ? '1' : '0', cursor });
      if (alive.current && mine === seq.current) setSt((s) => ({ items: replace ? r.dreams : [...s.items, ...r.dreams], next: r.nextCursor, cats: r.categories || s.cats, loading: false, error: null }));
    } catch (e) { if (alive.current && mine === seq.current) setSt((s) => ({ ...s, loading: false, error: e })); }
  };
  useEffect(() => { load(undefined, true); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [cid, kind, cat]);
  const refresh = () => { boards.reload(); load(undefined, true); };

  if (boards.loading && !boards.data) return <><PageHead title={t('dreams.title')} /><Loading rows={3} /></>;
  if (boards.error && !boards.data) return <><PageHead title={t('dreams.title')} /><ErrorState error={boards.error} onRetry={boards.reload} /></>;

  const setProgress = async (d, progress) => {
    try { const r = await api.updateDream(d.id, { progress }); setSt((s) => ({ ...s, items: s.items.map((x) => (x.id === d.id ? r.dream : x)) })); setSheet({ type: 'view', dream: r.dream }); boards.reload(); if (r.newAchievements?.length) haptic('success'); } catch (e) { notify(errorText(e), 'error'); }
  };
  const newBoard = () => (list.length >= boards.data.limit ? notify(errorText({ code: 'LIMIT_BOARDS' }), 'error') : setSheet({ type: 'board' }));

  if (list.length === 0) {
    return (
      <div className="stack"><PageHead title={t('dreams.title')} sub={t('dreams.sub')} />
        <Empty icon="dreams" title={t('dreams.emptyBoardsTitle')} body={t('dreams.emptyBoardsBody')} action={<button className="btn" onClick={() => setSheet({ type: 'board' })}>{t('dreams.newBoard')}</button>} />
        {sheet?.type === 'board' && <BoardForm onClose={() => setSheet(null)} onSaved={(b) => { setSheet(null); setBoardId(b.id); boards.reload(); }} />}
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHead title={t('dreams.title')} sub={t('dreams.sub')} right={<button className="btn small" onClick={() => setSheet({ type: 'dream' })}><Icon name="plus" />{t('dreams.add')}</button>} />
      <div className="chips scroll-x" role="tablist" aria-label={t('dreams.boards')}>
        {list.map((b) => <button key={b.id} role="tab" className="chip" aria-pressed={b.id === cid} onClick={() => { setBoardId(b.id); setKind('all'); setCat(null); }}>{b.title}</button>)}
        <button className="chip" onClick={newBoard}>+ {t('dreams.newBoard')}</button>
      </div>
      <section className="board-head">
        <div><h2>{current.title}</h2>{current.description && <p className="muted">{current.description}</p>}
          <p className="muted small">{t('dreams.counts', { done: current.achieved, total: current.dreams })}</p></div>
        <button className="icon-btn" aria-label={t('dreams.editBoard')} onClick={() => setSheet({ type: 'board', board: current })}><Icon name="edit" /></button>
      </section>
      <Segmented label={t('dreams.kind')} value={kind} onChange={setKind} options={[{ value: 'all', label: t('dreams.filter.all') }, { value: 'd', label: t('dreams.kind.dream') }, { value: 'i', label: t('dreams.kind.inspiration') }]} />
      {st.cats.length > 1 && <div className="chips scroll-x"><button className="chip" aria-pressed={!cat} onClick={() => setCat(null)}>{t('common.all')}</button>{st.cats.map((c) => <button key={c.category} className="chip" aria-pressed={cat === c.category} onClick={() => setCat(c.category)}>{catLabel('dcat', c.category, t)}</button>)}</div>}

      {st.loading && st.items.length === 0 && <Loading rows={3} />}
      {st.error && st.items.length === 0 && <ErrorState error={st.error} onRetry={() => load(undefined, true)} />}
      {!st.loading && !st.error && st.items.length === 0 && <Empty icon="dreams" title={t('dreams.emptyTitle')} body={t('dreams.emptyBody')} action={<button className="btn" onClick={() => setSheet({ type: 'dream' })}>{t('dreams.add')}</button>} />}
      <div className="masonry">
        {st.items.map((d, i) => (
          <button key={d.id} className={`dream ${d.imageId ? 'pic' : 'txt'} ${d.achievedAt ? 'done' : ''}`} onClick={() => setSheet({ type: 'view', dream: d })}>
            {d.imageId && <Photo id={d.imageId} className="dream-img" style={{ aspectRatio: RATIOS[i % RATIOS.length] }} />}
            <span className="dream-cap"><strong>{d.title}</strong>
              {!d.inspiration && <Bar value={d.progress} />}
              <span className="small">{d.achievedAt ? t('dreams.achieved') : d.targetDate ? t('dreams.by', { date: formatDate(`${d.targetDate}T12:00:00`, locale, { month: 'short', year: 'numeric' }) }) : catLabel('dcat', d.category, t)}</span></span>
          </button>
        ))}
      </div>
      {st.next && <button className="btn ghost block" disabled={st.loading} onClick={() => load(st.next)}>{t('common.loadMore')}</button>}
      <p className="muted small">{t('dreams.slots', { used: list.length, limit: boards.data.limit })}{list.length >= boards.data.limit && <> · <button className="link" onClick={() => go('premium')}>{t('common.upgrade')}</button></>}</p>

      {sheet?.type === 'board' && <BoardForm board={sheet.board} onClose={() => setSheet(null)} onSaved={(b) => { setSheet(null); if (!sheet.board) setBoardId(b.id); boards.reload(); }} />}
      {sheet?.type === 'dream' && <DreamForm boardId={cid} categories={st.cats.map((c) => c.category)} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); refresh(); }} />}
      {sheet?.type === 'edit' && <DreamForm dream={sheet.dream} boardId={cid} categories={st.cats.map((c) => c.category)} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); refresh(); }} />}
      {sheet?.type === 'view' && (
        <Sheet title={sheet.dream.title} onClose={() => setSheet(null)}>
          {sheet.dream.imageId && <Photo id={sheet.dream.imageId} className="view-photo" />}
          <p className="muted small">{catLabel('dcat', sheet.dream.category, t)}{sheet.dream.targetDate && ` · ${t('dreams.by', { date: formatDate(`${sheet.dream.targetDate}T12:00:00`, locale, { dateStyle: 'long' }) })}`}</p>
          {sheet.dream.description && <p className="story">{sheet.dream.description}</p>}
          {!sheet.dream.inspiration && (
            <div className="field" style={{ marginTop: 16 }}><label htmlFor="vp">{t('dreams.progress')}: {sheet.dream.progress}%</label>
              <input id="vp" type="range" min="0" max="100" step="5" value={sheet.dream.progress} onChange={(e) => setSheet({ type: 'view', dream: { ...sheet.dream, progress: Number(e.target.value) } })} onPointerUp={(e) => setProgress(sheet.dream, Number(e.target.value))} onKeyUp={(e) => setProgress(sheet.dream, Number(e.target.value))} />
              {sheet.dream.progress < 100 && <button className="btn ghost small" onClick={() => setProgress(sheet.dream, 100)}><Icon name="check" />{t('dreams.markAchieved')}</button>}</div>
          )}
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button className="btn ghost grow" onClick={() => setSheet({ type: 'edit', dream: sheet.dream })}><Icon name="edit" />{t('common.edit')}</button>
            <button className="btn danger grow" onClick={() => setSheet({ type: 'delete', dream: sheet.dream })}><Icon name="trash" />{t('common.delete')}</button>
          </div>
          <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setSheet({ type: 'delete-board' })}>{t('dreams.deleteBoardTitle')}</button>
        </Sheet>
      )}
      {sheet?.type === 'delete' && <ConfirmSheet title={t('dreams.deleteTitle')} body={t('dreams.deleteBody')} confirmLabel={t('common.delete')} onClose={() => setSheet(null)}
        onConfirm={async () => { try { await api.deleteDream(sheet.dream.id); setSheet(null); notify(t('common.deleted')); refresh(); } catch (e) { notify(errorText(e), 'error'); } }} />}
      {sheet?.type === 'delete-board' && <ConfirmSheet title={t('dreams.deleteBoardTitle')} body={t('dreams.deleteBoardBody')} confirmLabel={t('common.delete')} onClose={() => setSheet(null)}
        onConfirm={async () => { try { await api.deleteBoard(cid); setSheet(null); setBoardId(null); boards.reload(); notify(t('common.deleted')); } catch (e) { notify(errorText(e), 'error'); } }} />}
    </div>
  );
}
