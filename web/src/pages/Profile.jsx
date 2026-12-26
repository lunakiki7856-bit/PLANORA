import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { formatDate } from '../format.js';
import { LANGUAGES } from '../i18n/index.js';
import { ConfirmSheet, PageHead, Segmented, Sheet, Switch } from '../components/ui.jsx';

function Setting({ title, hint, children }) {
  return (
    <div className="setting">
      <div style={{ minWidth: 0 }}><div style={{ fontWeight: 700 }}>{title}</div>{hint && <div className="muted small">{hint}</div>}</div>
      {children}
    </div>
  );
}

export default function Profile() {
  const { me, t, locale, updateMe, refreshMe, bump, notify, errorText } = useApp();
  const [done, setDone] = useState(null); // { account: bool, warnSub: bool }
  const [confirm, setConfirm] = useState(null); // 'zuri' | 'data' | 'account'
  const fullName = [me.firstName, me.lastName].filter(Boolean).join(' ');

  const doConfirm = async () => {
    try {
      if (confirm === 'zuri') await api.zuriClear();
      if (confirm === 'data') { await api.deleteMyData(); await refreshMe(); bump(); setConfirm(null); setDone({ account: false }); return; }
      if (confirm === 'account') {
        const r = await api.deleteAccount();
        setConfirm(null); setDone({ account: true, warnSub: Boolean(r.subscriptionMayRenew) }); // the app closes only after the person has read this
        return;
      }
      bump(); notify(t('common.deleted'));
    } catch (e) { notify(errorText(e), 'error'); }
    setConfirm(null);
  };
  const confirmCopy = {
    zuri: [t('privacy.clearZuri'), t('zuri.clearBody')],
    data: [t('privacy.clearData'), t('privacy.confirmData')],
    account: [t('privacy.deleteAccount'), t('privacy.confirmAccount')],
  };

  return (
    <div className="stack">
      <PageHead title={t('profile.title')} />

      <section style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {me.photoUrl ? <img className="avatar" src={me.photoUrl} alt="" /> : <div className="avatar" aria-hidden="true">{(me.firstName || '?').slice(0, 1).toUpperCase()}</div>}
        <div style={{ minWidth: 0 }}>
          <h2>{fullName}</h2>
          {me.username && <p className="muted">@{me.username}</p>}
          <p className="muted small">{t('profile.memberSince', { date: formatDate(me.createdAt, locale, { dateStyle: 'medium' }) })}</p>
        </div>
      </section>

      <section className="group" style={{ marginBottom: 0 }}>
        <h2>{t('profile.settings')}</h2>
        <div className="field" style={{ marginTop: 12 }}>
          <span className="label">{t('profile.language')}</span>
          <Segmented label={t('profile.language')} value={me.language} onChange={(v) => updateMe({ language: v })} options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))} />
        </div>
        <div className="field">
          <span className="label">{t('profile.theme')}</span>
          <Segmented label={t('profile.theme')} value={me.theme} onChange={(v) => updateMe({ theme: v })} options={['system', 'light', 'dark'].map((v) => ({ value: v, label: t(`theme.${v}`) }))} />
        </div>
        <div className="field">
          <span className="label">{t('profile.zuriGender')}</span>
          <Segmented label={t('profile.zuriGender')} value={me.zuriGender || 'female'} onChange={(v) => updateMe({ zuriGender: v })} options={['female', 'male'].map((v) => ({ value: v, label: t(`zuri.${v}`) }))} />
        </div>
      </section>

      <section id="notifications" className="group" style={{ marginBottom: 0 }}>
        <h2>{t('profile.notifications')}</h2>
        <Setting title={t('notif.reminders')} hint={t('notif.reminders.d')}><Switch checked={me.notifyReminders} label={t('notif.reminders')} onChange={(v) => updateMe({ notifyReminders: v })} /></Setting>
        <Setting title={t('notif.deadlines')} hint={t('notif.deadlines.d')}><Switch checked={me.notifyDeadlines} label={t('notif.deadlines')} onChange={(v) => updateMe({ notifyDeadlines: v })} /></Setting>
        <Setting title={t('notif.summary')} hint={t('notif.summary.d')}><Switch checked={me.notifySummary} label={t('notif.summary')} onChange={(v) => updateMe({ notifySummary: v })} /></Setting>
        {(me.notifySummary || me.notifyDeadlines) && (
          <Setting title={t('notif.hour')}>
            <select className="select" style={{ width: 110 }} aria-label={t('notif.hour')} value={me.summaryHour} onChange={(e) => updateMe({ summaryHour: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
            </select>
          </Setting>
        )}
      </section>

      <section className="group" style={{ marginBottom: 0 }}>
        <h2>{t('profile.privacy')}</h2>
        <p className="muted" style={{ margin: '4px 0 12px' }}>{t('privacy.body')}</p>
        <div style={{ display: 'grid', gap: 8 }}>
          <button className="btn ghost" onClick={() => setConfirm('zuri')}>{t('privacy.clearZuri')}</button>
          <button className="btn ghost" onClick={() => setConfirm('data')}>{t('privacy.clearData')}</button>
        </div>
      </section>

      <section className="group" style={{ marginBottom: 0 }}>
        <h2>{t('profile.account')}</h2>
        <button className="btn danger block" style={{ marginTop: 8 }} onClick={() => setConfirm('account')}>{t('privacy.deleteAccount')}</button>
      </section>

      <p className="muted small" style={{ textAlign: 'center' }}>PLANORA · {t('tagline')}<br />{t('profile.createdBy')}</p>

      {done && (
        <Sheet title={t('privacy.doneTitle')} onClose={() => { if (done.account) { if (window.Telegram?.WebApp?.close) window.Telegram.WebApp.close(); else window.location.reload(); } else setDone(null); }}>
          <p>{done.account ? t('privacy.doneAccount') : t('privacy.doneData')}</p>
          {done.warnSub && <p className="notice" style={{ marginTop: 12 }}>{t('privacy.cancelSub')}</p>}
          <button className="btn block" style={{ marginTop: 16 }} onClick={() => { if (done.account) { if (window.Telegram?.WebApp?.close) window.Telegram.WebApp.close(); else window.location.reload(); } else setDone(null); }}>{t('privacy.close')}</button>
        </Sheet>
      )}
      {confirm && <ConfirmSheet title={confirmCopy[confirm][0]} body={confirmCopy[confirm][1]} confirmLabel={confirmCopy[confirm][0]} onConfirm={doConfirm} onClose={() => setConfirm(null)} />}
    </div>
  );
}
