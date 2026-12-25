import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import { formatDate } from '../format.js';
import { Empty, ErrorState, Loading, PageHead, Segmented } from '../components/ui.jsx';

function BarChart({ series, locale, t, today }) {
  const max = Math.max(1, ...series.map((d) => d.count));
  const n = series.length; const W = 320; const H = 130; const gap = n > 10 ? 2 : 10; const bw = (W - gap * (n - 1)) / n;
  const fmt = (iso, o) => formatDate(`${iso}T12:00:00`, locale, o);
  const every = n > 10 ? 7 : 1;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={t('progress.activity')}>
      {series.map((d, i) => {
        const h = d.count ? Math.max(4, (d.count / max) * H) : 2;
        return (
          <g key={d.date}>
            <rect className={`bar-rect ${d.date === today ? 'today' : ''}`} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={Math.min(4, bw / 2)} opacity={d.count ? 1 : 0.25}>
              <title>{`${fmt(d.date, { dateStyle: 'medium' })}: ${t('progress.tasksOnDay', { n: d.count })}`}</title>
            </rect>
            {i % every === 0 && <text x={i * (bw + gap) + bw / 2} y={H + 13} textAnchor="middle">{n > 10 ? fmt(d.date, { day: 'numeric', month: 'short' }) : fmt(d.date, { weekday: 'short' })}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export default function Progress() {
  const { t, locale, version } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.stats(), [version]);
  const [range, setRange] = useState('week');

  if (loading && !data) return <><PageHead title={t('progress.title')} /><Loading rows={4} /></>;
  if (error && !data) return <><PageHead title={t('progress.title')} /><ErrorState error={error} onRetry={reload} /></>;
  const s = data.stats;

  if (s.tasksTotal === 0 && s.plansTotal === 0) {
    return <><PageHead title={t('progress.title')} /><Empty icon="progress" title={t('progress.emptyTitle')} body={t('progress.emptyBody')} /></>;
  }
  const series = range === 'week' ? s.week : s.month;
  const total = series.reduce((a, d) => a + d.count, 0);

  return (
    <div className="stack">
      <PageHead title={t('progress.title')} />
      <div className="facts">
        {[
          [s.tasksDone, t('progress.completed')], [s.plansActive, t('progress.active')],
          [s.completionRate === null ? '–' : `${s.completionRate}%`, t('progress.rate')], [s.streak, t('progress.streak')],
          [s.plansCompleted, t('progress.plansDone')], [s.xp, t('progress.xp')],
        ].map(([v, label]) => <div className="fact" key={label}><b>{v}</b><span>{label}</span></div>)}
      </div>

      <section>
        <div className="section-title"><h2>{t('progress.activity')}</h2></div>
        <Segmented label={t('progress.activity')} value={range} onChange={setRange} options={[{ value: 'week', label: t('progress.week') }, { value: 'month', label: t('progress.month') }]} />
        <p className="muted small" style={{ margin: '12px 0 4px' }}>{range === 'week' ? t('progress.weekLabel') : t('progress.monthLabel')}</p>
        {total === 0 ? <p className="muted">{t('progress.noActivity')}</p> : <BarChart series={series} locale={locale} t={t} today={s.today} />}
      </section>

      <section>
        <div className="section-title"><h2>{t('progress.history')}</h2></div>
        {s.achievements.length === 0 ? <p className="muted">{t('progress.noHistory')}</p> : (
          <ul className="rows">
            {s.achievements.map((a) => (
              <li key={a.code} className="row">
                <div className="grow"><div>{t(`ach.${a.code}`)}</div><div className="muted small">{t(`ach.${a.code}.d`)}</div></div>
                <span className="due">{formatDate(a.unlockedAt, locale, { dateStyle: 'medium' })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
