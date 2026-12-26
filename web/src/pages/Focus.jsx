import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import { formatDate } from '../format.js';
import { haptic, store } from '../lib/tg.js';
import Icon from '../components/Icon.jsx';
import { ConfirmSheet, Empty, PageHead, Segmented } from '../components/ui.jsx';

const KEY = 'planora.focus.v1'; const PENDING = 'planora.focus.pending';
const DEFAULTS = { focus: 25, break: 5, long: 15, sound: 'off' };
const PRESETS = { focus: [15, 25, 45, 60], break: [3, 5, 10], long: [10, 15, 30] };

/* Background sound is generated on the phone (no audio files to download). It starts only after a tap. */
function useSound(kind, active) {
  const ref = useRef(null);
  useEffect(() => {
    if (!active || kind === 'off') return undefined;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return undefined;
    const ctx = new Ctx();
    const len = ctx.sampleRate * 2; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) { const w = Math.random() * 2 - 1; if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w * 0.5; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter();
    if (kind === 'rain') { filter.type = 'bandpass'; filter.frequency.value = 1800; filter.Q.value = 0.4; } else { filter.type = 'lowpass'; filter.frequency.value = 600; }
    const gain = ctx.createGain(); gain.gain.value = 0.0001; gain.gain.exponentialRampToValueAtTime(kind === 'rain' ? 0.18 : 0.3, ctx.currentTime + 1.5);
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination); src.start();
    ctx.resume?.();
    ref.current = ctx;
    return () => { try { src.stop(); } catch { /* already stopped */ } ctx.close().catch(() => {}); ref.current = null; };
  }, [kind, active]);
}

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function Focus() {
  const { t, locale, notify, errorText } = useApp();
  const [cfg, setCfg] = useState(() => ({ ...DEFAULTS, ...store.get(KEY + '.cfg', {}) }));
  const [kind, setKind] = useState('focus'); // focus | break | long
  const [custom, setCustom] = useState(false);
  const [label, setLabel] = useState('');
  const [cycle, setCycle] = useState(1);
  // run: null (idle) or { kind, planned, endAt, paused, remaining, label }
  const [run, setRun] = useState(() => store.get(KEY, null));
  const [now, setNow] = useState(Date.now());
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [banner, setBanner] = useState(null);
  const [pending, setPending] = useState(() => store.get(PENDING, []).length);
  const summary = useAsync(() => api.focusSummary(), []);
  const [history, setHistory] = useState({ items: [], next: null, loaded: false });

  const secondsLeft = run ? (run.paused ? run.remaining : Math.max(0, Math.ceil((run.endAt - now) / 1000))) : 0;
  const minutes = cfg[kind];
  useSound(cfg.sound, Boolean(run && !run.paused && run.kind === 'focus'));

  const persist = (r) => { setRun(r); if (r) store.set(KEY, r); else store.del(KEY); };
  const saveCfg = (patch) => { const n = { ...cfg, ...patch }; setCfg(n); store.set(KEY + '.cfg', n); };

  const flush = useCallback(async () => {
    const q = store.get(PENDING, []);
    const left = [];
    for (const s of q) { try { await api.saveFocus(s); } catch (e) { if (e.code === 'NETWORK') left.push(s); } }
    store.set(PENDING, left); setPending(left.length);
  }, []);

  const record = useCallback(async (r, actual, completed) => {
    const body = { kind: r.kind === 'focus' ? 'focus' : 'break', plannedSeconds: r.planned, actualSeconds: Math.min(actual, r.planned + 120), completed, label: r.label || '' };
    try {
      const res = await api.saveFocus(body);
      if (res.saved && r.kind === 'focus') { summary.reload(); setHistory({ items: [], next: null, loaded: false }); }
    } catch (e) {
      if (e.code === 'NETWORK') { const q = [...store.get(PENDING, []), body]; store.set(PENDING, q); setPending(q.length); } else notify(errorText(e), 'error');
    }
  }, [summary, notify, errorText]);

  const finishing = useRef(0);
  const finish = useCallback((r) => {
    if (finishing.current === r.endAt) return; // the timer tick and a visibility event can both fire: record a session once
    finishing.current = r.endAt;
    persist(null); haptic('success');
    record(r, r.planned, true);
    if (r.kind === 'focus') { setBanner({ title: t('focus.done'), body: t('focus.doneBody') }); setKind(cycle % 4 === 0 ? 'long' : 'break'); setCycle((c) => (cycle % 4 === 0 ? 1 : c)); }
    else { setBanner({ title: t('focus.breakDone'), body: t('focus.breakDoneBody') }); setKind('focus'); if (r.kind === 'break') setCycle((c) => c + 1); }
  }, [record, t, cycle]);

  // Kept in a ref so the timer below is not restarted on every screen update (that loop could overload slow phones).
  const latest = useRef({});
  latest.current = { finish, notify, t };

  // One tick per second while running; time is computed from the end timestamp so it stays right if the phone sleeps.
  useEffect(() => {
    if (!run || run.paused) return undefined;
    const tick = () => {
      const n = Date.now(); setNow(n);
      if (n < run.endAt) return;
      // Closed for a long time (for example a session left over from yesterday): do not count it as focus time.
      if (n - run.endAt > 30 * 60_000) { persist(null); latest.current.notify(latest.current.t('focus.expired')); return; }
      latest.current.finish(run);
    };
    tick();
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [run]);
  useEffect(() => { if (store.get(PENDING, []).length) flush(); }, [flush]);

  const start = () => { setBanner(null); persist({ kind, planned: minutes * 60, endAt: Date.now() + minutes * 60000, paused: false, remaining: minutes * 60, label: kind === 'focus' ? label.trim() : '' }); };
  const pause = () => persist({ ...run, paused: true, remaining: Math.max(0, Math.ceil((run.endAt - Date.now()) / 1000)) });
  const resume = () => persist({ ...run, paused: false, endAt: Date.now() + run.remaining * 1000 });
  const endNow = () => { const done = run.planned - secondsLeft; persist(null); setConfirmEnd(false); if (done >= 30) record(run, done, false); };

  const loadHistory = async () => {
    try { const r = await api.focusHistory(history.next || undefined); setHistory((h) => ({ items: [...h.items, ...r.sessions], next: r.nextBefore, loaded: true })); } catch (e) { notify(errorText(e), 'error'); }
  };
  useEffect(() => { if (!history.loaded) loadHistory(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [history.loaded]);

  const removeSession = async (id) => {
    try {
      await api.deleteFocus(id);
      setHistory((x) => ({ ...x, items: x.items.filter((i) => i.id !== id) }));
      summary.reload(); notify(t('focus.removed'));
    } catch (e) { notify(errorText(e), 'error'); }
  };

  const total = run ? run.planned : minutes * 60;
  const R = 104; const C = 2 * Math.PI * R;
  const progress = run ? 1 - secondsLeft / total : 0;
  const s = summary.data;
  const maxWeek = useMemo(() => Math.max(60, ...(s?.week || []).map((d) => d.seconds)), [s]);
  const activeKind = run ? run.kind : kind;

  return (
    <div className={`stack focus-room ${run && !run.paused ? 'running' : ''}`}>
      <PageHead title={t('focus.title')} sub={t('focus.sub')} />

      <section className="timer">
        {!run && (
          <Segmented label={t('focus.title')} value={kind} onChange={setKind} options={['focus', 'break', 'long'].map((k) => ({ value: k, label: t(`focus.kind.${k}`) }))} />
        )}
        <div className="ring" role="timer" aria-label={t(`focus.kind.${activeKind}`)}>
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r={R} className="ring-track" />
            <circle cx="120" cy="120" r={R} className="ring-fill" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
          </svg>
          <div className="ring-text"><strong>{fmt(run ? secondsLeft : minutes * 60)}</strong><span>{t(`focus.kind.${activeKind}`)}{activeKind === 'focus' && ` · ${t('focus.cycle', { n: cycle })}`}</span></div>
        </div>
        {run?.label && <p className="timer-label">{run.label}</p>}

        {!run && (
          <>
            {kind === 'focus' && (
              <div className="field"><label htmlFor="fl">{t('focus.label')} <span className="muted">({t('focus.labelHint')})</span></label>
                <input id="fl" className="input" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} /></div>
            )}
            <div className="field"><span className="label">{t('focus.length')}</span>
              <div className="chips">
                {PRESETS[kind].map((m) => <button key={m} className="chip" aria-pressed={!custom && minutes === m} onClick={() => { setCustom(false); saveCfg({ [kind]: m }); }}>{t('focus.min', { n: m })}</button>)}
                <button className="chip" aria-pressed={custom} onClick={() => setCustom(true)}>{t('focus.custom')}</button>
              </div>
              {custom && <input className="input" type="number" inputMode="numeric" min="1" max="180" aria-label={t('focus.customMin')} placeholder={t('focus.customMin')} value={minutes}
                onChange={(e) => saveCfg({ [kind]: Math.max(1, Math.min(180, Number(e.target.value) || 1)) })} />}
            </div>
            <div className="field"><span className="label">{t('focus.sound')}</span>
              <Segmented label={t('focus.sound')} value={cfg.sound} onChange={(v) => saveCfg({ sound: v })} options={['off', 'brown', 'rain'].map((v) => ({ value: v, label: t(`focus.sound.${v}`) }))} /></div>
            <button className="btn block big" onClick={start}><Icon name="play" />{t('focus.start')}</button>
          </>
        )}
        {run && (
          <div className="timer-actions">
            {run.paused ? <button className="btn" onClick={resume}><Icon name="play" />{t('focus.resume')}</button> : <button className="btn" onClick={pause}><Icon name="pause" />{t('focus.pause')}</button>}
            {run.kind !== 'focus' && <button className="btn ghost" onClick={() => { persist(null); setKind('focus'); }}><Icon name="skip" />{t('focus.skip')}</button>}
            <button className="btn ghost" onClick={() => (run.kind === 'focus' ? setConfirmEnd(true) : persist(null))}>{t('focus.end')}</button>
          </div>
        )}
        {banner && !run && <div className="notice" role="status"><h3>{banner.title}</h3><p>{banner.body}</p></div>}
        {pending > 0 && <p className="muted small">{t('focus.pending')}</p>}
      </section>

      {s && (
        <section>
          <div className="section-title"><h2>{t('focus.today')}</h2></div>
          <div className="facts">
            <div className="fact"><b>{Math.round(s.today.seconds / 60)}</b><span>{t('focus.minLabel')}</span></div>
            <div className="fact"><b>{s.today.sessions}</b><span>{t('focus.sessionsLabel')}</span></div>
          </div>
          <p className="muted" style={{ marginTop: 12 }}>{t('focus.streak', { n: s.streak })}</p>
          <div className="week" aria-label={t('focus.week')}>
            {s.week.map((d) => (
              <div key={d.date} className="week-col"><i style={{ height: `${Math.max(4, (d.seconds / maxWeek) * 100)}%` }} className={d.date === s.week[6].date ? 'today' : ''} />
                <span>{formatDate(`${d.date}T12:00:00`, locale, { weekday: 'narrow' })}</span></div>
            ))}
          </div>
          <p className="muted small">{t('focus.total')}: {t('focus.totalLine', { sessions: s.total.sessions, hours: Math.floor(s.total.seconds / 3600), min: Math.floor((s.total.seconds % 3600) / 60) })}</p>
        </section>
      )}

      <section>
        <div className="section-title"><h2>{t('focus.history')}</h2></div>
        {history.loaded && history.items.length === 0 ? <Empty icon="focus" title={t('focus.noHistory')} body={t('focus.noHistoryBody')} /> : (
          <ul className="rows">
            {history.items.map((h) => (
              <li className="row" key={h.id}>
                <div className="grow"><div className="title">{h.label || t('focus.noLabel')}</div>
                  <div className="muted small">{formatDate(h.at, locale, { dateStyle: 'medium', timeStyle: 'short' })} · {h.completed ? t('focus.finished') : t('focus.unfinished')}</div></div>
                <strong>{t('focus.min', { n: Math.max(1, Math.round(h.actualSeconds / 60)) })}</strong>
                <button className="icon-btn" aria-label={t('common.delete')} onClick={() => removeSession(h.id)}><Icon name="trash" /></button>
              </li>
            ))}
          </ul>
        )}
        {history.next && <button className="btn ghost block" onClick={loadHistory}>{t('common.loadMore')}</button>}
      </section>

      {confirmEnd && <ConfirmSheet title={t('focus.endTitle')} body={t('focus.endBody')} confirmLabel={t('focus.end')} onConfirm={endNow} onClose={() => setConfirmEnd(false)} danger={false} />}
    </div>
  );
}
