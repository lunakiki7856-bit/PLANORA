import { get } from './api.js';
import { useLoad, Load, Stat, Chart, Row, Pill } from './parts.jsx';

export default function Overview({ go }) {
  const state = useLoad(() => get('/overview'));
  return (
    <Load state={state}>{({ totals: t, signups, health }) => (
      <>
        <button type="button" className="card banner" onClick={() => go('system')}>
          <span>System</span>
          {health.ok && health.publicBot ? <Pill tone="ok">Healthy</Pill> : <Pill tone="bad">Needs attention</Pill>}
          <small>{t.errors_day ? `${t.errors_day} error(s) in 24h` : 'No errors in 24h'}</small>
        </button>
        <div className="grid">
          <Stat label="Total users" value={t.users} note={`${t.blocked} blocked the bot`} />
          <Stat label="Active today" value={t.active_day} note={`${t.active_week} week · ${t.active_month} month`} />
          <Stat label="Premium" value={t.premium} />
          <Stat label="Stars revenue" value={t.stars} note="all time, after refunds" />
        </div>
        <h2>Growth</h2>
        <div className="grid three">
          <Stat label="Today" value={t.new_day} />
          <Stat label="7 days" value={t.new_week} />
          <Stat label="30 days" value={t.new_month} />
        </div>
        <Chart title="New users, last 30 days" rows={signups} unit="new" />
        <h2>Activity, last 7 days</h2>
        <div className="card">
          <Row label="Plans created">{t.plans_week}</Row>
          <Row label="Tasks completed">{t.tasks_done_week}</Row>
          <Row label="Focus sessions">{t.focus_week}</Row>
          <Row label="ZURI requests">{t.zuri_week}</Row>
          <Row label="Suspended accounts">{t.suspended}</Row>
        </div>
      </>
    )}</Load>
  );
}
