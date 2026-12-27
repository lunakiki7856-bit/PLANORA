import { lazy, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useApp } from './context.jsx';
import BottomNav, { TABS } from './components/BottomNav.jsx';
import TaskSheet from './components/TaskSheet.jsx';
import Icon from './components/Icon.jsx';
import { Empty, Loading, Toast } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import { tg } from './lib/tg.js';
import { handleBack, subscribe, openCount } from './lib/backStack.js';

// Everything except Home loads on demand, so the first screen stays small on slow connections.
const lazyPage = (loader) => { const C = lazy(loader); C.preload = loader; return C; };
const PAGES = {
  plans: lazyPage(() => import('./pages/Plans.jsx')),
  zuri: lazyPage(() => import('./pages/Zuri.jsx')),
  universe: lazyPage(() => import('./pages/Universe.jsx')),
  more: lazyPage(() => import('./pages/More.jsx')),
  progress: lazyPage(() => import('./pages/Progress.jsx')),
  profile: lazyPage(() => import('./pages/Profile.jsx')),
  focus: lazyPage(() => import('./pages/Focus.jsx')),
  savings: lazyPage(() => import('./pages/Savings.jsx')),
  memories: lazyPage(() => import('./pages/Memories.jsx')),
  dreams: lazyPage(() => import('./pages/Dreams.jsx')),
  letters: lazyPage(() => import('./pages/Letters.jsx')),
  premium: lazyPage(() => import('./pages/Premium.jsx')),
};

export default function App() {
  const { me, bootError, t, errorText } = useApp();
  const [stack, setStack] = useState([{ name: 'home' }]);
  const [quickAdd, setQuickAdd] = useState(false);
  const [planOpen, setPlanOpen] = useState(null);
  const route = stack[stack.length - 1].name;
  const isTab = TABS.includes(route);

  const go = useCallback((next, opts = {}) => {
    setPlanOpen(opts.planId ?? null);
    setStack((s) => (TABS.includes(next) ? [{ name: next }] : [...s, { name: next }]));
    window.scrollTo(0, 0);
  }, []);
  // Back closes an open sheet first; only then does it leave the page.
  const back = useCallback(() => { if (!handleBack()) setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)); }, []);
  const sheetsOpen = useSyncExternalStore(subscribe, openCount);

  // Telegram's own back button mirrors the in-app one (and is shown while a sheet is open).
  useEffect(() => {
    const bb = tg()?.BackButton;
    if (!bb) return undefined;
    if (stack.length > 1 || sheetsOpen > 0) { bb.show(); bb.onClick(back); } else bb.hide();
    return () => bb.offClick?.(back);
  }, [stack.length, sheetsOpen, back]);

  // While the on-screen keyboard is up (a text field has focus) hide the bottom bar so the field and the keyboard get the room.
  useEffect(() => {
    const typing = (el) => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit', 'date', 'file'].includes(el.type)));
    const on = (e) => { if (typing(e.target)) document.documentElement.dataset.kbd = '1'; };
    const off = () => { setTimeout(() => { if (!typing(document.activeElement)) delete document.documentElement.dataset.kbd; }, 50); };
    document.addEventListener('focusin', on); document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);

  // After the first screen is up, quietly fetch the main tabs so switching feels instant (skipped on Data Saver).
  useEffect(() => {
    if (navigator.connection?.saveData) return undefined;
    const run = () => ['plans', 'zuri', 'more'].forEach((k) => PAGES[k]?.preload?.());
    const id = 'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 2500);
    return () => ('cancelIdleCallback' in window ? cancelIdleCallback(id) : clearTimeout(id));
  }, []);

  if (bootError) {
    return (
      <main className="page">
        <Empty icon="lock" title={bootError.code === 'UNAUTHORIZED' ? t('auth.title') : ['MAINTENANCE', 'SUSPENDED'].includes(bootError.code) ? errorText(bootError) : t('error.generic')}
          body={bootError.code === 'UNAUTHORIZED' ? t('auth.body') : bootError.code === 'MAINTENANCE' ? bootError.message : bootError.code === 'SUSPENDED' ? '' : errorText(bootError)} />
      </main>
    );
  }
  if (!me) return <main className="page"><Loading rows={4} /></main>;

  const Page = PAGES[route];
  const props = route === 'plans' ? { initialPlanId: planOpen, onConsumed: () => setPlanOpen(null) } : { go, back };
  return (
    <div className="shell">
      <main className="page" key={route}>
        {!isTab && <button className="subback" onClick={back}><Icon name="back" />{t('back')}</button>}
        <Suspense fallback={<Loading rows={4} />}>
          {route === 'home' ? <Home go={go} /> : <Page {...props} />}
        </Suspense>
      </main>
      {route === 'home' && <button className="fab" aria-label={t('home.quickAdd')} onClick={() => setQuickAdd(true)}><Icon name="plus" /></button>}
      <BottomNav tab={isTab ? route : 'more'} onChange={(id) => go(id)} />
      {quickAdd && <TaskSheet onClose={() => setQuickAdd(false)} />}
      <Toast />
    </div>
  );
}
