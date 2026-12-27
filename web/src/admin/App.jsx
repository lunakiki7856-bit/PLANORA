import { useCallback, useEffect, useMemo, useState } from 'react';
import { get } from './api.js';
import { Admin, useLoad, Load } from './parts.jsx';
import Overview from './Overview.jsx';
import Users, { UserDetail } from './Users.jsx';
import Zuri from './Zuri.jsx';
import Announce from './Announce.jsx';
import { Premium, Analytics, System, Settings, Audit } from './More.jsx';

const NAV = [['overview', 'Overview', '◈'], ['users', 'Users', '☺'], ['zuri', 'ZURI', '✦'], ['announce', 'Announce', '✉'], ['more', 'More', '≡']];
const MORE = [['premium', 'Premium'], ['analytics', 'Analytics'], ['system', 'System health'], ['settings', 'Settings'], ['audit', 'Audit log']];
const TITLES = { overview: 'Overview', users: 'Users', user: 'User', zuri: 'ZURI AI', announce: 'Announcements', more: 'More', ...Object.fromEntries(MORE) };
const tg = () => window.Telegram?.WebApp;

function useTheme() {
  const stored = () => { try { return localStorage.getItem('planora.admin.theme'); } catch { return null; } };
  const [theme, setTheme] = useState(() => stored() || tg()?.colorScheme || 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    try { tg()?.setHeaderColor?.(bg); tg()?.setBackgroundColor?.(bg); } catch { /* older Telegram */ }
  }, [theme]);
  const toggle = () => setTheme((t) => {
    const next = t === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('planora.admin.theme', next); } catch { /* storage may be blocked */ }
    return next;
  });
  return [theme, toggle];
}

export default function App() {
  const [theme, toggle] = useTheme();
  const [stack, setStack] = useState([{ name: 'overview' }]);
  const [message, setMessage] = useState('');
  const auth = useLoad(() => get('/me'));
  const route = stack[stack.length - 1];

  const go = useCallback((name, id) => {
    setStack((s) => (NAV.some(([n]) => n === name) ? [{ name }] : [...s, { name, id }]));
    window.scrollTo(0, 0);
  }, []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  useEffect(() => { tg()?.ready?.(); tg()?.expand?.(); }, []);
  useEffect(() => {
    const bb = tg()?.BackButton;
    if (!bb) return undefined;
    if (stack.length > 1) { bb.show(); bb.onClick(back); } else bb.hide();
    return () => bb.offClick?.(back);
  }, [stack.length, back]);
  useEffect(() => {
    if (!message) return undefined;
    const id = setTimeout(() => setMessage(''), 3500);
    return () => clearTimeout(id);
  }, [message]);

  const value = useMemo(() => ({ canEdit: auth.data?.admin.role === 'owner', toast: setMessage }), [auth.data]);

  const pages = {
    overview: <Overview go={go} />, users: <Users go={go} />, user: <UserDetail id={route.id} />, zuri: <Zuri />, announce: <Announce />,
    premium: <Premium />, analytics: <Analytics />, system: <System />, settings: <Settings />, audit: <Audit />,
    more: MORE.map(([id, label]) => <button type="button" className="card item link" key={id} onClick={() => go(id)}><strong>{label}</strong><span>›</span></button>),
  };
  const tab = NAV.some(([n]) => n === stack[0].name) ? stack[0].name : 'overview';

  return (
    <Admin.Provider value={value}>
      <header>
        {stack.length > 1 ? <button type="button" className="icon" aria-label="Back" onClick={back}>‹</button> : <span className="mark" aria-hidden="true">P</span>}
        <div><small>PLANORA ADMIN</small><h1>{TITLES[route.name]}</h1></div>
        <button type="button" className="icon" aria-label="Change light or dark theme" onClick={toggle}>{theme === 'dark' ? '☀' : '☾'}</button>
      </header>
      <Load state={auth}>{() => (
        <>
          <main key={`${route.name}-${route.id || ''}`}>{pages[route.name]}</main>
          <nav>
            {NAV.map(([id, label, icon]) => (
              <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}><span aria-hidden="true">{icon}</span>{label}</button>
            ))}
          </nav>
        </>
      )}</Load>
      {message && <div className="toast" role="status">{message}</div>}
    </Admin.Provider>
  );
}
