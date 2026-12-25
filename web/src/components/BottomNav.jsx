import { useApp } from '../context.jsx';
import Icon from './Icon.jsx';
import ZuriAvatar from './ZuriAvatar.jsx';

export const TABS = ['home', 'plans', 'zuri', 'universe', 'more'];

export default function BottomNav({ tab, onChange }) {
  const { t } = useApp();
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav-inner">
        {TABS.map((id) => (
          <button key={id} className={id === 'zuri' ? 'nav-zuri' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => onChange(id)}>
            {id === 'zuri' ? <span className="nav-orb"><ZuriAvatar size={34} face /></span> : <Icon name={id} />}
            <span>{t(`nav.${id}`)}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
