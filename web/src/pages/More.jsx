import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import { formatDate } from '../format.js';
import Icon from '../components/Icon.jsx';
import { PageHead } from '../components/ui.jsx';

const SPACES = [['focus', 'focus'], ['savings', 'savings'], ['memories', 'memories'], ['dreams', 'dreams'], ['letters', 'letters']];
const YOU = [['progress', 'progress'], ['profile', 'profile']];

export default function More({ go }) {
  const { t, me, locale } = useApp();
  const unread = useAsync(() => api.lettersUnread(), []);
  const n = unread.data?.unread || 0;
  const Row = ({ id, icon }) => (
    <li>
      <button className="room" onClick={() => go(id)}>
        <span className="room-ico"><Icon name={icon} /></span>
        <span className="room-text"><strong>{t(`room.${id}`)}</strong><span>{t(`room.${id}.d`)}</span></span>
        {id === 'letters' && n > 0 && <span className="pill">{t('more.unread', { n })}</span>}
        <Icon name="chevron" className="icon room-go" />
      </button>
    </li>
  );
  return (
    <div className="stack">
      <PageHead title={t('more.title')} sub={t('more.sub')} />
      <button className="premium-banner" onClick={() => go('premium')}>
        <Icon name="premium" />
        <span><strong>{t('room.premium')}</strong>
          <span>{me.premium ? t('room.premium.on', { date: formatDate(me.premiumUntil, locale, { dateStyle: 'medium' }) }) : t('room.premium.d')}</span></span>
        <Icon name="chevron" className="icon room-go" />
      </button>
      <ul className="rooms">{SPACES.map(([id, icon]) => <Row key={id} id={id} icon={icon} />)}</ul>
      <section>
        <div className="section-title"><h2>{t('more.you')}</h2></div>
        <ul className="rooms">{YOU.map(([id, icon]) => <Row key={id} id={id} icon={icon} />)}</ul>
      </section>
    </div>
  );
}
