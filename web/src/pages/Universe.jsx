import { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../context.jsx';
import { useAsync } from '../hooks.js';
import { formatDate } from '../format.js';
import Icon from '../components/Icon.jsx';
import UniverseScene from '../components/UniverseScene.jsx';
import { Bar, ErrorState, Loading, PageHead } from '../components/ui.jsx';

export default function Universe({ go }) {
  const { t, me, locale, version, updateMe } = useApp();
  const { data, error, loading, reload } = useAsync(() => api.universe(), [version, me.universeTheme]);
  const [name, setName] = useState(me.universeName || '');

  if (loading && !data) return <><PageHead title={t('universe.title')} /><Loading rows={4} /></>;
  if (error && !data) return <><PageHead title={t('universe.title')} /><ErrorState error={error} onRetry={reload} /></>;
  const lv = data.level;
  const title = me.universeName || t('universe.title');

  return (
    <div className="stack">
      <PageHead title={title} sub={t('universe.level', { n: lv.level })} />

      <div>
        <div className="scene"><UniverseScene data={{ ...data, theme: me.universeTheme, beaconTitle: t('universe.beacons', { n: data.beacons }) }} /></div>
        {data.stars === 0 && <p className="muted" style={{ marginTop: 12 }}><strong>{t('universe.emptyTitle')}.</strong> {t('universe.emptyBody')}</p>}
        <p className="muted small" style={{ marginTop: 8 }}>{t('universe.starsNote')} {t('universe.planetsNote')} {t('universe.beaconsNote')}</p>
        {data.stars > 160 && <p className="muted small">{t('universe.moreStars', { n: 160, total: data.stars })}</p>}
        {data.beacons > 0 && <p className="muted small">{t('universe.beacons', { n: data.beacons })}</p>}
      </div>

      {data.game && (
        <section>
          <div className="section-title"><h2>{t('game.today')}</h2><span className="muted small">{t('game.streak', { n: data.game.streak })}</span></div>
          <ul className="rows">
            {['task', 'focus'].map((q) => (
              <li className="row" key={q}>
                <span className="check" aria-checked={data.game.quests[q]}><Icon name="check" /></span>
                <button type="button" className="grow row-btn" onClick={() => go(q === 'task' ? 'plans' : 'focus')}>{t(`game.quest.${q}`)}</button>
              </li>
            ))}
          </ul>
          <p className="muted small">{data.game.quests.task && data.game.quests.focus ? t('game.shining') : t('game.hint')}</p>
        </section>
      )}

      <section>
        <div className="xp">
          <span className="level-n">{t('universe.level', { n: lv.level })}</span>
          <span className="muted">{t('universe.xp', { xp: lv.xp })}</span>
        </div>
        <Bar value={lv.progress * 100} />
        <p className="muted small" style={{ marginTop: 6 }}>{t('universe.toNext', { n: lv.next - lv.xp, level: lv.level + 1 })}</p>
      </section>

      {data.planets.length > 0 && (
        <section>
          <div className="section-title"><h2>{t('universe.planets')}</h2></div>
          <ul className="rows">{data.planets.map((p) => <li className="row" key={p.id}><span className={`dot cat-${p.category}`} aria-hidden="true" /><span className="grow title">{p.title}</span></li>)}</ul>
        </section>
      )}

      <section>
        <div className="section-title"><h2>{t('universe.unlocks')}</h2></div>
        <div className="unlock-grid">
          {data.unlocks.map((u) => (
            <div key={u.code} className={`tile ${u.unlocked ? 'got' : 'locked'}`}>
              <h3>{u.unlocked ? t(`unlock.${u.code}`) : <><Icon name="lock" className="icon" style={{ width: 14, height: 14, verticalAlign: '-2px' }} /> {t(`unlock.${u.code}`)}</>}</h3>
              <p>{u.unlocked ? t(`unlock.${u.code}.d`) : t('universe.lockedAt', { n: u.level })}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="section-title"><h2>{t('universe.badges')}</h2></div>
        <div className="badge-grid">
          {data.badges.map((b) => (
            <div key={b.code} className={`tile ${b.unlockedAt ? 'got' : 'locked'}`}>
              <h3>{t(`ach.${b.code}`)}</h3>
              <p>{t(`ach.${b.code}.d`)}</p>
              {b.unlockedAt && <p style={{ marginTop: 4 }}>{formatDate(b.unlockedAt, locale, { dateStyle: 'medium' })}</p>}
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="section-title"><h2>{t('universe.customize')}</h2></div>
        <div className="field">
          <label htmlFor="un">{t('universe.name')}</label>
          <input id="un" className="input" value={name} maxLength={40} placeholder={t('universe.namePlaceholder')}
            onChange={(e) => setName(e.target.value)} onBlur={() => name !== (me.universeName || '') && updateMe({ universeName: name.trim() || null })} />
        </div>
        <div className="field">
          <span className="label">{t('universe.theme')}</span>
          <div className="chips" role="group" aria-label={t('universe.theme')}>
            {['amethyst', 'midnight', 'dawn', 'ember', 'ocean', 'rose', 'emerald'].map((v) => {
              const need = data.themeLevels?.[v] || 1;
              const locked = lv.level < need && me.universeTheme !== v;
              return <button type="button" key={v} className="chip" disabled={locked} aria-pressed={me.universeTheme === v} onClick={() => updateMe({ universeTheme: v })}>{locked && '🔒 '}{t(`theme.${v}`)}{locked && ` · ${t('universe.atLevel', { n: need })}`}</button>;
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
