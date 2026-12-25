import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import { formatDate } from '../format.js';
import { haptic, tg } from '../lib/tg.js';
import Icon from '../components/Icon.jsx';
import { ErrorState, Loading, PageHead } from '../components/ui.jsx';

const LIMIT_KEYS = ['zuriPerDay', 'savingsGoals', 'dreamBoards', 'scheduledLetters', 'images'];

export default function Premium() {
  const { t, locale, notify, errorText, updateMe } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.premium(), []);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  if (loading && !data) return <><PageHead title={t('premium.title')} /><Loading rows={4} /></>;
  if (error && !data) return <><PageHead title={t('premium.title')} /><ErrorState error={error} onRetry={reload} /></>;

  // Only the server decides that Premium is active. We ask it again after Telegram closes the invoice.
  const confirm = async () => {
    setMessage(t('premium.waiting'));
    for (let i = 0; i < 8 && alive.current; i += 1) {
      try {
        const s = await api.premium();
        if (s.active) { haptic('success'); setMessage(''); notify(t('premium.thanks')); reload(); updateMe({}); return true; }
      } catch { /* try again */ }
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (alive.current) setMessage(t('premium.pendingCheck'));
    return null;
  };

  const buy = async (plan) => {
    if (!tg()?.openInvoice) { notify(t('premium.needTelegram'), 'error'); return; }
    setBusy(plan);
    try {
      const { link } = await api.premiumInvoice(plan);
      tg().openInvoice(link, (status) => {
        if (status === 'paid') confirm(); else if (status === 'cancelled' || status === 'failed') setMessage(t('premium.cancelled'));
      });
    } catch (e) { notify(errorText(e), 'error'); } finally { setBusy(null); }
  };

  return (
    <div className="stack">
      <PageHead title={t('premium.title')} sub={t('premium.sub')} />
      <section className={`status-card ${data.active ? 'on' : ''}`}>
        <Icon name="premium" />
        <div>
          <h2>{data.active ? t('premium.active') : t('premium.inactive')}</h2>
          <p className="muted">{data.active ? `${t('premium.until', { date: formatDate(data.until, locale, { dateStyle: 'long' }) })}. ${data.autoRenews ? t('premium.renews') : t('premium.ends')}` : t('premium.inactiveBody')}</p>
        </div>
      </section>
      {message && <p className="notice" role="status">{message}</p>}

      <section>
        <div className="section-title"><h2>{t('premium.compare')}</h2></div>
        <table className="compare">
          <thead><tr><th /><th>{t('premium.free')}</th><th className="plus">{t('premium.plus')}</th></tr></thead>
          <tbody>{LIMIT_KEYS.map((k) => <tr key={k}><td>{t(`premium.l.${k}`)}</td><td>{data.limits.free[k]}</td><td className="plus">{data.limits.premium[k]}</td></tr>)}</tbody>
        </table>
        <p className="muted small" style={{ marginTop: 8 }}>{t('premium.keepNote')}</p>
      </section>

      <section className="plan-list">
        {data.plans.map((p) => (
          <div className="plan-row" key={p.code}>
            <div><h3>{t(`premium.plan.${p.code}`)}</h3><p className="muted small">{t(`premium.plan.${p.code}.d`)}</p></div>
            <div className="plan-price"><strong>{t('premium.stars', { n: p.stars })}</strong>
              <button className="btn small" disabled={Boolean(busy) || !data.paymentsReady} onClick={() => buy(p.code)}>{busy === p.code ? t('common.working') : t('premium.buy')}</button></div>
          </div>
        ))}
      </section>
      <p className="muted small">{t('premium.terms')}</p>
    </div>
  );
}
