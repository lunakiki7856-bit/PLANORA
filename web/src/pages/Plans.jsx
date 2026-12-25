import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { pushCloser } from '../lib/backStack.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import { categoryLabel, dueLabel, percent } from '../format.js';
import Icon from '../components/Icon.jsx';
import TaskSheet from '../components/TaskSheet.jsx';
import { Bar, Check, ConfirmSheet, Empty, ErrorState, Loading, PageHead, Segmented, Sheet } from '../components/ui.jsx';

const CATEGORIES = ['education', 'career', 'finance', 'personal', 'health', 'custom'];

export default function Plans({ initialPlanId, onConsumed }) {
  const [openId, setOpenId] = useState(initialPlanId);
  const [form, setForm] = useState(null); // null | 'new' | plan
  useEffect(() => { if (initialPlanId) onConsumed?.(); }, [initialPlanId, onConsumed]);

  // The plan detail registers with the shared Back handler, so Back closes an open sheet first and then the detail.
  useEffect(() => (openId ? pushCloser(() => setOpenId(null)) : undefined), [openId]);

  if (openId) return <PlanDetail id={openId} onBack={() => setOpenId(null)} onEdit={(p) => setForm(p)} form={form} setForm={setForm} />;
  return <PlanList onOpen={setOpenId} form={form} setForm={setForm} />;
}

function PlanList({ onOpen, form, setForm }) {
  const { t, version } = useApp();
  const [status, setStatus] = useState('active');
  const { data, error, loading, reload } = useAsync(() => api.plans(status), [status, version]);

  return (
    <>
      <PageHead title={t('plans.title')} right={<button className="btn small" onClick={() => setForm('new')}><Icon name="plus" />{t('plans.create')}</button>} />
      <Segmented label={t('plans.title')} value={status} onChange={setStatus}
        options={['active', 'completed', 'archived'].map((s) => ({ value: s, label: t(`plans.${s}`) }))} />
      <div style={{ marginTop: 16 }}>
        {loading && !data && <Loading />}
        {error && !data && <ErrorState error={error} onRetry={reload} />}
        {data && data.plans.length === 0 && (
          <Empty icon="plans" title={t(`plans.empty.${status}.title`)} body={t(`plans.empty.${status}.body`)}
            action={status === 'active' && <button className="btn" onClick={() => setForm('new')}>{t('plans.create')}</button>} />
        )}
        {data && data.plans.length > 0 && (
          <ul className="rows">
            {data.plans.map((p) => {
              const pct = percent(p.done, p.total);
              const due = p.deadline ? dueLabel(p.deadline, t) : null;
              return (
                <li key={p.id} className="row" style={{ alignItems: 'stretch' }}>
                  <span className={`prio ${p.priority}`} />
                  <button className="grow row-btn" onClick={() => onOpen(p.id)}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{p.title}</strong>{due && <span className={`due ${due.hot ? 'hot' : ''}`}>{due.text}</span>}
                    </div>
                    <div style={{ margin: '4px 0 8px' }}><span className="tag">{categoryLabel(p, t)}</span></div>
                    <Bar value={pct} />
                    <div className="muted small" style={{ marginTop: 4 }}>{t('plans.progress', { done: p.done, total: p.total })} · {pct}%</div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {form && <PlanForm plan={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={(p) => { setForm(null); if (form === 'new') onOpen(p.id); }} />}
    </>
  );
}

function PlanDetail({ id, onBack, onEdit, form, setForm }) {
  const { t, version, bump, notify, errorText } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.plan(id), [id, version]);
  const [confirmDel, setConfirmDel] = useState(false);
  const [addTask, setAddTask] = useState(false);
  const run = async (fn, okMsg) => {
    try { const r = await fn(); bump(); if (okMsg) notify(okMsg); return r; } catch (e) { notify(errorText(e), 'error'); return null; }
  };

  if (loading && !data) return <><button className="icon-btn" onClick={onBack} aria-label={t('common.close')}><Icon name="back" /></button><Loading /></>;
  if (error && !data) return <><button className="icon-btn" onClick={onBack} aria-label={t('common.close')}><Icon name="back" /></button><ErrorState error={error} onRetry={reload} /></>;
  const { plan, tasks } = data;
  const pct = percent(plan.done, plan.total);
  const due = plan.deadline ? dueLabel(plan.deadline, t) : null;

  const toggle = async (task, completed) => {
    const r = await run(() => api.updateTask(task.id, { completed }));
    for (const code of r?.newAchievements || []) notify(t('ach.unlocked', { name: t(`ach.${code}`) }));
  };
  const setStatus = async (status) => {
    const r = await run(() => api.updatePlan(plan.id, { status }));
    for (const code of r?.newAchievements || []) notify(t('ach.unlocked', { name: t(`ach.${code}`) }));
    if (status === 'archived') onBack();
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '-8px 0 8px' }}>
        <button className="icon-btn" onClick={onBack} aria-label={t('plans.title')}><Icon name="back" /></button>
        <div style={{ display: 'flex' }}>
          <button className="icon-btn" aria-label={t('common.edit')} onClick={() => onEdit(plan)}><Icon name="edit" /></button>
          <button className="icon-btn" aria-label={plan.status === 'archived' ? t('common.unarchive') : t('common.archive')} onClick={() => setStatus(plan.status === 'archived' ? 'active' : 'archived')}><Icon name="archive" /></button>
          <button className="icon-btn" aria-label={t('common.delete')} onClick={() => setConfirmDel(true)}><Icon name="trash" /></button>
        </div>
      </div>

      <div className="stack">
        <div>
          <h1>{plan.title}</h1>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '8px 0' }}>
            <span className="tag">{categoryLabel(plan, t)}</span>
            <span className="small muted">{t(`prio.${plan.priority}`)}</span>
            {due && <span className={`due ${due.hot ? 'hot' : ''}`}>{due.text}</span>}
          </div>
          {plan.description && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{plan.description}</p>}
        </div>

        <div>
          <div className="today-line"><strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem' }}>{pct}%</strong><span className="muted small">{t('plans.progress', { done: plan.done, total: plan.total })}</span></div>
          <Bar value={pct} />
        </div>

        <section>
          <div className="section-title"><h2>{t('plans.tasks')}</h2><button className="btn ghost small" onClick={() => setAddTask(true)}><Icon name="plus" />{t('plans.addTask')}</button></div>
          {tasks.length === 0 ? <p className="muted">{t('plans.noTasks')}</p> : (
            <ul className="rows">
              {tasks.map((task) => {
                const d = task.dueDate && !task.completedAt ? dueLabel(task.dueDate, t) : null;
                return (
                  <li key={task.id} className={`row ${task.completedAt ? 'done' : ''}`}>
                    <Check checked={Boolean(task.completedAt)} onChange={(v) => toggle(task, v)} label={task.title} />
                    <span className="grow title">{task.title}</span>
                    {d && <span className={`due ${d.hot ? 'hot' : ''}`}>{d.text}</span>}
                    <button className="icon-btn" aria-label={t('common.delete')} onClick={() => run(() => api.deleteTask(task.id))}><Icon name="trash" /></button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {plan.status === 'completed'
          ? <button className="btn ghost block" onClick={() => setStatus('active')}>{t('plans.reopen')}</button>
          : plan.status === 'active' && plan.total > 0 && plan.done === plan.total && <button className="btn block" onClick={() => setStatus('completed')}><Icon name="check" />{t('plans.markComplete')}</button>}
      </div>

      {addTask && <TaskSheet planId={plan.id} onClose={() => setAddTask(false)} />}
      {form && form !== 'new' && <PlanForm plan={form} onClose={() => setForm(null)} onSaved={() => setForm(null)} />}
      {confirmDel && (
        <ConfirmSheet title={t('plans.deleteTitle')} body={t('plans.deleteBody')} confirmLabel={t('common.delete')} onClose={() => setConfirmDel(false)}
          onConfirm={async () => { const r = await run(() => api.deletePlan(plan.id), t('common.deleted')); if (r) onBack(); setConfirmDel(false); }} />
      )}
    </>
  );
}

function PlanForm({ plan, onClose, onSaved }) {
  const { t, bump, notify, errorText } = useApp();
  const editing = Boolean(plan);
  const [v, setV] = useState({
    title: plan?.title || '', description: plan?.description || '', category: plan?.category || 'personal', customCategory: plan?.customCategory || '',
    priority: plan?.priority || 'medium', deadline: plan?.deadline || '', tasksText: '',
  });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setV((s) => ({ ...s, [k]: e?.target ? e.target.value : e })); setErr((s) => ({ ...s, [k]: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!v.title.trim()) errs.title = t('plans.titleRequired');
    if (v.category === 'custom' && !v.customCategory.trim()) errs.customCategory = t('plans.customCategory');
    if (Object.keys(errs).length) { setErr(errs); return; }
    setBusy(true);
    const base = { title: v.title, description: v.description, category: v.category, customCategory: v.category === 'custom' ? v.customCategory : null, priority: v.priority, deadline: v.deadline || null };
    try {
      const r = editing
        ? await api.updatePlan(plan.id, base)
        : await api.createPlan({ ...base, tasks: v.tasksText.split('\n').map((s) => s.trim()).filter(Boolean).map((title) => ({ title })) });
      bump(); notify(t('common.saved')); onSaved(r.plan);
    } catch (ex) { notify(errorText(ex), 'error'); setBusy(false); }
  };

  return (
    <Sheet title={editing ? t('plans.edit') : t('plans.create')} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="pt">{t('plans.name')}</label>
          <input id="pt" className="input" value={v.title} maxLength={120} onChange={set('title')} autoFocus />
          {err.title && <span className="err" role="alert">{err.title}</span>}
        </div>
        <div className="field">
          <label htmlFor="pd">{t('plans.description')}</label>
          <textarea id="pd" className="textarea" value={v.description} maxLength={1000} onChange={set('description')} />
        </div>
        <div className="field">
          <span className="label">{t('plans.category')}</span>
          <div className="chips">{CATEGORIES.map((c) => <button type="button" key={c} className="chip" aria-pressed={v.category === c} onClick={() => set('category')(c)}>{t(`cat.${c}`)}</button>)}</div>
          {v.category === 'custom' && <>
            <input className="input" aria-label={t('plans.customCategory')} placeholder={t('plans.customCategory')} value={v.customCategory} maxLength={30} onChange={set('customCategory')} />
            {err.customCategory && <span className="err" role="alert">{err.customCategory}</span>}
          </>}
        </div>
        <div className="field">
          <span className="label">{t('plans.priority')}</span>
          <Segmented label={t('plans.priority')} value={v.priority} onChange={set('priority')} options={['low', 'medium', 'high'].map((p) => ({ value: p, label: t(`prio.${p}`) }))} />
        </div>
        <div className="field">
          <label htmlFor="pdl">{t('plans.deadline')}</label>
          <input id="pdl" className="input" type="date" value={v.deadline} onChange={set('deadline')} />
        </div>
        {!editing && (
          <div className="field">
            <label htmlFor="ptk">{t('plans.tasks')}</label>
            <textarea id="ptk" className="textarea" value={v.tasksText} placeholder={t('plans.tasksHint')} onChange={set('tasksText')} />
          </div>
        )}
        <button className="btn block" disabled={busy}>{t('common.save')}</button>
      </form>
    </Sheet>
  );
}
