import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { makeT, localeOf } from './i18n/index.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const tg = () => window.Telegram?.WebApp;
const storedLang = () => { try { return localStorage.getItem('planora.lang'); } catch { return null; } };

export function AppProvider({ children }) {
  const [me, setMe] = useState(null);
  const [bootError, setBootError] = useState(null);
  const [lang, setLang] = useState(storedLang() || 'en'); // English is the default
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState(null);

  const t = useMemo(() => makeT(lang, me?.zuriGender), [lang, me?.zuriGender]);
  const locale = localeOf(lang);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const notify = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
  }, []);
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(null), 3200); return () => clearTimeout(id); }, [toast]);

  const errorText = useCallback((e) => (e?.code === 'NETWORK' ? t('error.network') : t(`error.${e?.code}`) !== `error.${e?.code}` ? t(`error.${e.code}`) : t('error.generic')), [t]);

  useEffect(() => {
    tg()?.ready?.(); tg()?.expand?.(); tg()?.disableVerticalSwipes?.();
    api.me().then(async ({ user }) => {
      setMe(user);
      const stored = storedLang();
      if (!stored) setLang(user.language); // first run: use the saved account language
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && tz !== user.timezone) api.updateMe({ timezone: tz }).then((r) => { setMe(r.user); bump(); }).catch(() => {});
    }).catch(setBootError);
  }, []);

  // Theme: user choice, or Telegram / system preference when set to "system".
  useEffect(() => {
    const apply = () => {
      const pref = me?.theme || 'system';
      const sys = tg()?.colorScheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const mode = pref === 'system' ? sys : pref;
      document.documentElement.dataset.theme = mode;
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      tg()?.setHeaderColor?.(bg); tg()?.setBackgroundColor?.(bg);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [me?.theme]);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // Coming back to the app after a while (a new day, a notification, another app): refresh what is on screen.
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > 5 * 60_000) bump();
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [bump]);

  const refreshMe = useCallback(() => api.me().then((r) => setMe(r.user)).catch(() => {}), []);

  const updateMe = useCallback(async (patch) => {
    if (patch.language) { setLang(patch.language); try { localStorage.setItem('planora.lang', patch.language); } catch { /* storage may be blocked */ } }
    setMe((m) => ({ ...m, ...patch })); // optimistic
    try { const r = await api.updateMe(patch); setMe(r.user); } catch (e) { notify(errorText(e), 'error'); api.me().then((r) => setMe(r.user)).catch(() => {}); }
  }, [notify, errorText]);

  const value = useMemo(() => ({ me, bootError, lang, t, locale, version, bump, toast, notify, errorText, updateMe, refreshMe }),
    [me, bootError, lang, t, locale, version, bump, toast, notify, errorText, updateMe, refreshMe]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
