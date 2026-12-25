import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync, ymd } from '../hooks.js';
import { Sheet } from './ui.jsx';

/** Quick-add: a task for today (or any date), optionally attached to an active plan. */
export default function TaskSheet({ planId = null, onClose }) {
  const { t, bump, notify, errorText } = useApp();
  const [title, setTitle] = useState('');
  const [plan, setPlan] = useState(planId ? String(planId) : '');
  const [due, setDue] = useState(ymd());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { data } = useAsync(() => (planId ? Promise.resolve({ plans: [] }) : api.plans('active')), [planId]);

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) { setErr(t('plans.titleRequired')); return; }
    setBusy(true);
    try {
      await api.createTask({ title, planId: plan ? Number(plan) : null, dueDate: due || null });
      bump(); notify(t('task.added')); onClose();
    } catch (ex) { setErr(errorText(ex)); setBusy(false); }
  };

  return (
    <Sheet title={t('task.new')} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="tt">{t('task.title')}</label>
          <input id="tt" className="input" value={title} maxLength={200} autoFocus onChange={(e) => { setTitle(e.target.value); setErr(''); }} />
          {err && <span className="err" role="alert">{err}</span>}
        </div>
        <div className="field">
          <label htmlFor="td">{t('task.due')}</label>
          <input id="td" className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
        {!planId && (data?.plans?.length > 0) && (
          <div className="field">
            <label htmlFor="tp">{t('task.plan')}</label>
            <select id="tp" className="select" value={plan} onChange={(e) => setPlan(e.target.value)}>
              <option value="">{t('task.noPlan')}</option>
              {data.plans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
        )}
        <button className="btn block" disabled={busy}>{t('common.add')}</button>
      </form>
    </Sheet>
  );
}
