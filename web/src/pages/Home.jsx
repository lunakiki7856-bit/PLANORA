import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import { motivationKey } from '../lib/motivation.js';
import { dueLabel, categoryLabel, percent } from '../format.js';
import Icon from '../components/Icon.jsx';
import ZuriAvatar from '../components/ZuriAvatar.jsx';
import { Bar, Check, Empty, ErrorState, Loading, Sheet } from '../components/ui.jsx';

export default function Home({ go }) {
  const { me, t, locale, version, bump, notify, errorText } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.home(), [version]);
  const [bell, setBell] = useState(false);

  const toggle = async (task, completed) => {
    try {
      const r = await api.updateTask(task.id, { completed });
      bump();
      for (const code of r.newAchievements || []) notify(t('ach.unlocked', { name: t(`ach.${code}`) }));
    } catch (e) { notify(errorText(e), 'error'); }
  };

  const hour = new Date().getHours();
  const greetKey = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const dateText = new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());

  let nudge = null;
  if (data) {
    const { progress, tasks } = data;
    const overdue = tasks.filter((x) => x.overdue).length;
    if (!tasks.length) nudge = 'nudge.empty';
    else if (overdue) nudge = 'nudge.overdue';
    else if (progress.total && progress.done === progress.total) nudge = 'nudge.alldone';
    else if (progress.done > 0) nudge = 'nudge.progress';
    else nudge = 'nudge.start';
  }

  const alerts = data ? [
    ...(data.tasks.some((x) => x.overdue) ? [{ key: 'o', text: t('home.overdueCount', { n: data.tasks.filter((x) => x.overdue).length }) }] : []),
    ...data.deadlines.filter((d) => dueLabel(d.deadline, t, data.today).hot).map((d) => ({ key: `d${d.id}`, text: `${d.title}: ${dueLabel(d.deadline, t, data.today).text}` })),
  ] : [];

  return (
    <div className="stack">
      <header className="page-head" style={{ marginBottom: 0 }}>
        <div className="greet">
          <h1>{t(`greeting.${greetKey}`, { name: me.firstName || '' })}</h1>
          <p className="date">{dateText}</p>
          {nudge && <p className="nudge">{t(nudge)}</p>}
        </div>
        <button className="icon-btn" aria-label={t('home.notifications')} onClick={() => setBell(true)}>
          <Icon name="bell" />{alerts.length > 0 && <span className="badge-dot" />}
        </button>
      </header>

      <p className="motivate">{t(motivationKey(), { name: me.firstName || t('motivate.friend') })}</p>

      {loading && !data && <Loading rows={5} />}
      {error && !data && <ErrorState error={error} onRetry={reload} />}

      {data && (
        <>
          <section aria-labelledby="h-today">
            <div className="today-line">
              <h2 id="h-today">{t('home.todayTasks')}</h2>
              <span className="muted small">{data.progress.total > 0 ? t('home.progressOf', { done: data.progress.done, total: data.progress.total }) : ''}</span>
            </div>
            {data.progress.total > 0 && <Bar value={percent(data.progress.done, data.progress.total)} />}
            {data.tasks.length === 0 ? (
              <Empty icon="check" title={t('home.noTasks')} />
            ) : (
              <ul className="rows" style={{ marginTop: 8 }}>
                {data.tasks.map((task) => (
                  <li key={task.id} className={`row ${task.completedAt ? 'done' : ''}`}>
                    <Check checked={Boolean(task.completedAt)} onChange={(v) => toggle(task, v)} label={task.title} />
                    <div className="grow">
                      <div className="title">{task.title}</div>
                      {task.planTitle && <div className="muted small">{task.planTitle}</div>}
                    </div>
                    {task.overdue && <span className="due hot">{t('common.overdue')}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <button className="zuri-link" onClick={() => go('zuri')}>
            <ZuriAvatar size={44} face />
            <span className="grow" style={{ flex: 1 }}>
              <strong>{t('home.zuriCta')}</strong>
              <span className="muted small" style={{ display: 'block' }}>{t('home.zuriPrompt')}</span>
            </span>
            <Icon name="send" />
          </button>

          <section aria-labelledby="h-dl">
            <div className="section-title"><h2 id="h-dl">{t('home.deadlines')}</h2></div>
            {data.deadlines.length === 0 ? <p className="muted">{t('home.noDeadlines')}</p> : (
              <ul className="rows">
                {data.deadlines.map((d) => {
                  const due = dueLabel(d.deadline, t, data.today);
                  return (
                    <li key={d.id} className="row">
                      <span className={`prio ${d.priority}`} />
                      <button className="grow row-btn" onClick={() => go('plans', { planId: d.id })}>{d.title}</button>
                      <span className={`due ${due.hot ? 'hot' : ''}`}>{due.text}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="h-goals">
            <div className="section-title">
              <h2 id="h-goals">{t('home.goals')}</h2>
              {data.goals.length > 0 && <button className="small muted" onClick={() => go('plans')}>{t('home.seeAll')}</button>}
            </div>
            {data.goals.length === 0 ? <p className="muted">{t('home.noGoals')}</p> : (
              <ul className="rows">
                {data.goals.map((g) => (
                  <li key={g.id} className="row">
                    <button className="grow row-btn" onClick={() => go('plans', { planId: g.id })}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                        <span>{g.title}</span><span className="muted small">{percent(g.done, g.total)}%</span>
                      </div>
                      <Bar value={percent(g.done, g.total)} />
                      <div className="muted small" style={{ marginTop: 4 }}>{categoryLabel(g, t)}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {bell && (
        <Sheet title={t('home.notifications')} onClose={() => setBell(false)}>
          {alerts.length === 0 ? <p className="muted">{t('home.noAlerts')}</p> : (
            <ul className="rows">{alerts.map((a) => <li key={a.key} className="row">{a.text}</li>)}</ul>
          )}
          <button className="btn ghost block" style={{ marginTop: 16 }} onClick={() => { setBell(false); go('profile'); }}>{t('home.manageNotifications')}</button>
        </Sheet>
      )}
    </div>
  );
}
