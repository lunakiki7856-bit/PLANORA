import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync, ymd, daysBetween } from '../hooks.js';
import { formatDate } from '../format.js';
import { formatMoney } from '../lib/money.js';
import { haptic } from '../lib/tg.js';
import Icon from '../components/Icon.jsx';
import { Bar, ConfirmSheet, Empty, ErrorState, Loading, PageHead, Segmented, Sheet } from '../components/ui.jsx';

const toMinor = (v) => { const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(v).trim().replace(/,/g, '')); return m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0') || 0) : null; };
const toInput = (minor) => (minor % 100 ? (minor / 100).toFixed(2) : String(minor / 100));

function GoalForm({ goal, currencies, onClose, onSaved }) {
  const { t, notify, errorText } = useApp();
  const [f, setF] = useState({ name: goal?.name || '', currency: goal?.currency || 'ETB', target: goal ? toInput(goal.targetMinor) : '', initial: '', targetDate: goal?.targetDate || '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    if (toMinor(f.target) === null || (f.initial && toMinor(f.initial) === null)) { notify(t('savings.invalidAmount'), 'error'); return; }
    setBusy(true);
    try {
      const body = { name: f.name, currency: f.currency, target: f.target, targetDate: f.targetDate || null };
      if (goal) await api.updateGoal(goal.id, body); else await api.createGoal({ ...body, initial: f.initial || undefined });
      haptic('success'); notify(t(goal ? 'common.saved' : 'savings.created')); onSaved();
    } catch (err) { notify(errorText(err), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={t(goal ? 'savings.edit' : 'savings.new')} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="sg">{t('savings.name')}</label><input id="sg" className="input" required maxLength={60} placeholder={t('savings.namePh')} value={f.name} onChange={set('name')} /></div>
        <div className="field"><label htmlFor="sc">{t('savings.currency')}</label>
          <select id="sc" className="select" value={f.currency} onChange={set('currency')} disabled={goal?.contributions > 0}>{currencies.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div className="field"><label htmlFor="st">{t('savings.target')}</label><input id="st" className="input" required inputMode="decimal" value={f.target} onChange={set('target')} /></div>
        {!goal && <div className="field"><label htmlFor="si">{t('savings.initial')} <span className="muted">({t('common.optional')})</span></label><input id="si" className="input" inputMode="decimal" value={f.initial} onChange={set('initial')} /></div>}
        <div className="field"><label htmlFor="sd">{t('savings.date')} <span className="muted">({t('common.optional')})</span></label><input id="sd" className="input" type="date" min={ymd()} value={f.targetDate} onChange={set('targetDate')} /></div>
        <button className="btn block" disabled={busy}>{t('common.save')}</button>
      </form>
    </Sheet>
  );
}

function EntryForm({ goal, onClose, onSaved }) {
  const { t, notify, errorText } = useApp();
  const [type, setType] = useState('add');
  const [amount, setAmount] = useState(''); const [note, setNote] = useState(''); const [date, setDate] = useState(ymd());
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (toMinor(amount) === null || toMinor(amount) === 0) { notify(t('savings.invalidAmount'), 'error'); return; }
    setBusy(true);
    try { await api.addSaving(goal.id, { amount, type, note, date }); haptic('success'); notify(t('savings.entryAdded')); onSaved(); } catch (err) { notify(errorText(err), 'error'); setBusy(false); }
  };
  return (
    <Sheet title={goal.name} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field"><Segmented label={t('savings.add')} value={type} onChange={setType} options={[{ value: 'add', label: t('savings.add') }, { value: 'withdraw', label: t('savings.withdraw') }]} /></div>
        <div className="field"><label htmlFor="ea">{t('savings.amount')} ({goal.currency})</label><input id="ea" className="input" autoFocus required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="field"><label htmlFor="en">{t('savings.noteField')} <span className="muted">({t('common.optional')})</span></label><input id="en" className="input" maxLength={120} placeholder={t('savings.notePh')} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <div className="field"><label htmlFor="ed">{t('common.date')}</label><input id="ed" className="input" type="date" max={ymd()} value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <button className="btn block" disabled={busy}>{t('common.save')}</button>
      </form>
    </Sheet>
  );
}

function GoalDetail({ id, onClose, onChanged, go }) {
  const { t, locale, notify, errorText } = useApp();
  const { data, error, reload } = useAsync(() => api.savingsGoal(id), [id]);
  const [sheet, setSheet] = useState(null);
  if (error && !data) return <Sheet title={t('savings.title')} onClose={onClose}><ErrorState error={error} onRetry={reload} /></Sheet>;
  if (!data) return <Sheet title={t('savings.title')} onClose={onClose}><Loading rows={3} /></Sheet>;
  const g = data.goal; const cur = g.currentMinor;
  const left = Math.max(0, g.targetMinor - cur);
  const days = g.targetDate ? daysBetween(ymd(), g.targetDate) : null;
  const perMonth = left > 0 && days > 0 ? Math.ceil(left / Math.max(1, days / 30)) : null;
  const refresh = () => { reload(); onChanged(); };
  const removeEntry = async (cid) => { try { await api.deleteSaving(g.id, cid); notify(t('savings.entryRemoved')); refresh(); } catch (e) { notify(errorText(e), 'error'); } };
  return (
    <Sheet title={g.name} onClose={onClose}>
      <div className="big-money"><strong>{formatMoney(cur, g.currency, locale)}</strong><span className="muted">{t('savings.of', { current: '', target: formatMoney(g.targetMinor, g.currency, locale) }).replace(/^\s+/, '')}</span></div>
      <Bar value={g.percent} />
      <p className="muted small" style={{ marginTop: 6 }}>{g.percent}% · {left === 0 ? t('savings.reached') : t('savings.togo', { amount: formatMoney(left, g.currency, locale) })}</p>
      {g.targetDate && <p className="muted small">{days >= 0 ? `${formatDate(`${g.targetDate}T12:00:00`, locale, { dateStyle: 'medium' })} · ${t('savings.daysLeft', { n: days })}` : t('savings.datePassed')}</p>}
      {perMonth && <p className="muted small">{t('savings.perMonth', { amount: formatMoney(perMonth, g.currency, locale) })}</p>}
      <div style={{ display: 'flex', gap: 8, margin: '16px 0' }}>
        <button className="btn grow" onClick={() => setSheet('entry')}><Icon name="plus" />{t('savings.add')} / {t('savings.withdraw')}</button>
        <button className="icon-btn" aria-label={t('common.edit')} onClick={() => setSheet('edit')}><Icon name="edit" /></button>
        <button className="icon-btn" aria-label={t('common.delete')} onClick={() => setSheet('delete')}><Icon name="trash" /></button>
      </div>
      <h3>{t('savings.history')}</h3>
      {data.contributions.length === 0 ? <p className="muted">{t('savings.noHistory')}</p> : (
        <ul className="rows">{data.contributions.map((c) => (
          <li className="row" key={c.id}>
            <div className="grow"><div className="title">{c.note || t(c.amountMinor > 0 ? 'savings.add' : 'savings.withdraw')}</div><div className="muted small">{formatDate(`${c.date}T12:00:00`, locale, { dateStyle: 'medium' })}</div></div>
            <strong className={c.amountMinor < 0 ? 'neg' : 'pos'}>{c.amountMinor > 0 ? '+' : '−'}{formatMoney(Math.abs(c.amountMinor), g.currency, locale)}</strong>
            <button className="icon-btn" aria-label={t('savings.removeEntry')} onClick={() => removeEntry(c.id)}><Icon name="close" /></button>
          </li>))}</ul>
      )}
      {sheet === 'entry' && <EntryForm goal={g} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); refresh(); }} />}
      {sheet === 'edit' && <GoalForm goal={g} currencies={[g.currency]} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); refresh(); }} />}
      {sheet === 'delete' && <ConfirmSheet title={t('savings.deleteTitle')} body={t('savings.deleteBody')} confirmLabel={t('common.delete')} onClose={() => setSheet(null)}
        onConfirm={async () => { try { await api.deleteGoal(g.id); onChanged(); onClose(); } catch (e) { notify(errorText(e), 'error'); } }} />}
    </Sheet>
  );
}

export default function Savings({ go }) {
  const { t, locale, errorText, notify } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.savings(), []);
  const [form, setForm] = useState(false); const [open, setOpen] = useState(null);
  if (loading && !data) return <><PageHead title={t('savings.title')} /><Loading rows={3} /></>;
  if (error && !data) return <><PageHead title={t('savings.title')} /><ErrorState error={error} onRetry={reload} /></>;
  const atLimit = data.goals.length >= data.limit;
  return (
    <div className="stack">
      <PageHead title={t('savings.title')} sub={t('savings.sub')}
        right={<button className="btn small" onClick={() => (atLimit ? notify(errorText({ code: 'LIMIT_SAVINGS' }), 'error') : setForm(true))}><Icon name="plus" />{t('savings.new')}</button>} />
      <p className="notice small">{t('savings.note')}</p>
      {data.goals.length === 0 ? <Empty icon="savings" title={t('savings.emptyTitle')} body={t('savings.emptyBody')} action={<button className="btn" onClick={() => setForm(true)}>{t('savings.new')}</button>} /> : (
        <ul className="ledger">
          {data.goals.map((g) => (
            <li key={g.id}>
              <button className="ledger-row" onClick={() => setOpen(g.id)}>
                <div className="ledger-top"><h3>{g.name}</h3><span className="muted small">{g.percent}%</span></div>
                <div className="ledger-amt"><strong>{formatMoney(g.currentMinor, g.currency, locale)}</strong><span className="muted"> / {formatMoney(g.targetMinor, g.currency, locale)}</span></div>
                <Bar value={g.percent} />
                {g.currentMinor >= g.targetMinor && <span className="tag" style={{ marginTop: 8 }}>{t('savings.reached')}</span>}
              </button>
            </li>))}
        </ul>
      )}
      {data.goals.length > 0 && <p className="muted small">{t('savings.slots', { used: data.goals.length, limit: data.limit })}{atLimit && <> · <button className="link" onClick={() => go('premium')}>{t('common.upgrade')}</button></>}</p>}
      {form && <GoalForm currencies={data.currencies} onClose={() => setForm(false)} onSaved={() => { setForm(false); reload(); }} />}
      {open && <GoalDetail id={open} go={go} onClose={() => setOpen(null)} onChanged={reload} />}
    </div>
  );
}
