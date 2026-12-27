import { useEffect, useState } from 'react';
import { get, post } from './api.js';
import { useLoad, Load, Tabs, Pill, Row, Empty, Confirm, useAdmin, day, when } from './parts.jsx';

const name = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ') || 'No name';
const isPremium = (u) => u.premium_until && new Date(u.premium_until) > new Date();
const Badges = ({ u }) => (<>{u.suspended && <Pill tone="bad">Suspended</Pill>}{isPremium(u) && <Pill tone="gold">Premium</Pill>}{u.bot_blocked && <Pill>Blocked bot</Pill>}</>);

export default function Users({ go }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => { const id = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(id); }, [text]);
  const state = useLoad(() => get('/users', { q, filter, page }), [q, filter, page]);
  return (
    <>
      <input className="field" type="search" placeholder="Search name, @username or Telegram ID" aria-label="Search users" value={text} maxLength={60} onChange={(e) => setText(e.target.value)} />
      <Tabs value={filter} options={[['all', 'All'], ['active', 'Active'], ['premium', 'Premium'], ['suspended', 'Suspended']]} onChange={(v) => { setFilter(v); setPage(1); }} />
      <Load state={state}>{(d) => (
        <>
          <p className="muted">{d.total} user(s)</p>
          {!d.users.length && <Empty>No users found.</Empty>}
          {d.users.map((u) => (
            <button type="button" className="card item" key={u.id} onClick={() => go('user', u.id)}>
              <strong>{name(u)}</strong>
              <small className="muted">{u.username ? `@${u.username} · ` : ''}joined {day(u.created_at)}</small>
              <span><Badges u={u} /></span>
            </button>
          ))}
          {d.pages > 1 && (
            <div className="pager">
              <button className="btn ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span>{d.page} / {d.pages}</span>
              <button className="btn ghost" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </>
      )}</Load>
    </>
  );
}

export function UserDetail({ id }) {
  const { canEdit, toast } = useAdmin();
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState('');
  const state = useLoad(() => get(`/users/${id}`), [id]);
  return (
    <Load state={state}>{({ user: u, activity: a }) => (
      <>
        <div className="card">
          <h2>{name(u)}</h2>
          <p><Badges u={u} />{!u.suspended && <Pill tone="ok">Active account</Pill>}</p>
          <Row label="Username">{u.username ? `@${u.username}` : '—'}</Row>
          <Row label="Telegram ID">{u.telegram_id}</Row>
          <Row label="Language">{u.language === 'am' ? 'Amharic' : 'English'}</Row>
          <Row label="Registered">{day(u.created_at)}</Row>
          <Row label="Last seen">{when(u.last_seen_at)}</Row>
          <Row label="Premium until">{isPremium(u) ? day(u.premium_until) : 'Not premium'}</Row>
          {u.suspended && <Row label="Suspended">{day(u.suspended_at)}{u.suspend_reason ? ` — ${u.suspend_reason}` : ''}</Row>}
        </div>
        <h2>Activity</h2>
        <div className="card">
          <Row label="Days active (30)">{a.active_days_30}</Row>
          <Row label="Plans">{a.plans}</Row>
          <Row label="Tasks done">{a.tasks_done} of {a.tasks}</Row>
          <Row label="Focus minutes">{a.focus_minutes}</Row>
          <Row label="ZURI questions">{a.zuri_questions}</Row>
        </div>
        <p className="muted">Plans, memories, letters and ZURI chats are private and cannot be opened here.</p>
        {canEdit && <button className={`btn ${u.suspended ? '' : 'danger'}`} onClick={() => setAsk(true)}>{u.suspended ? 'Restore account' : 'Suspend account'}</button>}
        {ask && (
          <Confirm
            title={u.suspended ? 'Restore this account?' : 'Suspend this account?'} danger={!u.suspended} action={u.suspended ? 'Restore' : 'Suspend'}
            body={u.suspended ? `${name(u)} will be able to use PLANORA again.` : (
              <>
                <p>{name(u)} will not be able to use PLANORA. No data is deleted.</p>
                <input className="field" placeholder="Reason (optional)" aria-label="Reason" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
              </>
            )}
            onConfirm={async () => {
              await post(`/users/${id}/${u.suspended ? 'restore' : 'suspend'}`, u.suspended ? { confirm: true } : { confirm: true, reason });
              toast(u.suspended ? 'Account restored' : 'Account suspended');
              state.reload();
            }}
            onClose={() => setAsk(false)}
          />
        )}
      </>
    )}</Load>
  );
}
