import { useMemo } from 'react';

const SKIES = {
  amethyst: { a: '#2B1650', b: '#120726', star: '#EBDDFF', accent: '#D4AF5A', neb: ['#8A63D2', '#C9A6F5'] },
  midnight: { a: '#0F1F4A', b: '#050B1E', star: '#DCE8FF', accent: '#9FC3FF', neb: ['#3E6BD6', '#7FD0E8'] },
  dawn: { a: '#5A2A5E', b: '#1E0B2E', star: '#FFE9D6', accent: '#F2B880', neb: ['#D9739A', '#F2B880'] },
  ember: { a: '#4A1B22', b: '#1A0709', star: '#FFE3D0', accent: '#F28C5B', neb: ['#C4452F', '#F2B880'] },
  rose: { a: '#5B1E45', b: '#20081A', star: '#FFE3F1', accent: '#F59AC4', neb: ['#C2477E', '#F59AC4'] },
  emerald: { a: '#0E3D2B', b: '#04160F', star: '#E2FBEA', accent: '#8FE0A8', neb: ['#23905F', '#8FE0A8'] },
  ocean: { a: '#0B3340', b: '#031319', star: '#DDF6F4', accent: '#6FD3C8', neb: ['#1F8A9C', '#7FD0E8'] },
};
const PLANET_COLORS = { education: '#7FB1F2', career: '#E0A25B', finance: '#7CC59C', personal: '#C9A6F5', health: '#F29AA6', custom: '#E8D27A' };

function rng(seed) {
  let a = seed >>> 0;
  return () => { a += 0x6d2b79f5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Draws the user's universe from real data: stars = completed tasks, planets = completed plans, decorations = unlocked level rewards. */
export default function UniverseScene({ data }) {
  const sky = SKIES[data.theme] || SKIES.amethyst;
  const level = data.level.level;
  const W = 360; const H = 300;

  const stars = useMemo(() => {
    const r = rng(data.seed * 7919 + 13);
    return Array.from({ length: Math.min(data.stars, 160) }, () => ({ x: 14 + r() * (W - 28), y: 14 + r() * (H - 28), s: 0.9 + r() * 1.7, tw: r() > 0.7 }));
  }, [data.stars, data.seed]);

  const planets = useMemo(() => {
    const r = rng(data.seed * 104729 + 7);
    return data.planets.map((p, i) => ({ ...p, x: 50 + ((i * 97 + r() * 40) % (W - 100)), y: 200 + ((i * 37 + r() * 30) % 70), r: 9 + r() * 7 }));
  }, [data.planets, data.seed]);

  const line = level >= 2 ? stars.slice(0, 8).map((s) => `${s.x},${s.y}`).join(' ') : '';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={data.name || ''}>
      <defs>
        <radialGradient id="bg" cx="50%" cy="30%" r="90%"><stop offset="0" stopColor={sky.a} /><stop offset="1" stopColor={sky.b} /></radialGradient>
        <radialGradient id="neb1"><stop offset="0" stopColor={sky.neb[0]} stopOpacity=".55" /><stop offset="1" stopColor={sky.neb[0]} stopOpacity="0" /></radialGradient>
        <radialGradient id="neb2"><stop offset="0" stopColor={sky.neb[1]} stopOpacity=".4" /><stop offset="1" stopColor={sky.neb[1]} stopOpacity="0" /></radialGradient>
        <linearGradient id="aur" x1="0" x2="1"><stop offset="0" stopColor={sky.accent} stopOpacity="0" /><stop offset=".5" stopColor={sky.accent} stopOpacity=".8" /><stop offset="1" stopColor={sky.neb[1]} stopOpacity="0" /></linearGradient>
        <linearGradient id="comet" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity=".95" /></linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#bg)" />
      {level >= 3 && <><ellipse cx="110" cy="90" rx="120" ry="60" fill="url(#neb1)" /><ellipse cx="270" cy="140" rx="100" ry="55" fill="url(#neb2)" /></>}
      {level >= 5 && <path d="M-10 250 Q180 90 370 230" fill="none" stroke="url(#aur)" strokeWidth="10" strokeLinecap="round" opacity=".7" />}
      {level >= 7 && <g><circle cx="302" cy="52" r="20" fill="#F4EBD8" opacity=".95" /><circle cx="310" cy="48" r="18" fill={sky.b} opacity=".88" /></g>}
      {level >= 10 && <g><line x1="40" y1="30" x2="120" y2="64" stroke="url(#comet)" strokeWidth="2.2" strokeLinecap="round" /><circle cx="121" cy="64.5" r="3" fill="#fff" /></g>}
      {level >= 4 && <g opacity=".9"><ellipse cx="62" cy="62" rx="26" ry="7" fill="none" stroke={sky.accent} strokeOpacity=".7" strokeWidth="2" transform="rotate(-18 62 62)" /><circle cx="62" cy="62" r="12" fill={sky.neb[1]} /><circle cx="58" cy="58" r="5" fill="#fff" opacity=".25" /></g>}
      {level >= 15 && <g opacity=".55" transform="rotate(-25 290 220)"><ellipse cx="290" cy="220" rx="46" ry="14" fill="url(#neb2)" /><ellipse cx="290" cy="220" rx="30" ry="9" fill={sky.accent} opacity=".25" /><circle cx="290" cy="220" r="4" fill="#fff" /></g>}
      {Array.from({ length: Math.min(data.beacons || 0, 8) }, (_, i) => (
        <g key={`b${i}`} transform={`translate(${30 + i * 42} ${24 + (i % 2) * 14})`}><path d="M0-7L2 0 0 7-2 0Z M-7 0L0-2 7 0 0 2Z" fill={sky.accent} /><title>{data.beaconTitle || ''}</title></g>
      ))}
      {data.game?.streak > 0 && <ellipse cx={W / 2} cy={H / 2} rx={W * 0.55} ry={H * 0.55} fill="url(#neb2)" opacity={Math.min(1, 0.3 + data.game.streak * 0.1)} />}
      {Array.from({ length: Math.min(level - 1, 6) }, (_, i) => (
        <g key={`g${i}`} transform={`translate(${36 + i * 58} ${150 + (i % 2) * 24})`}>
          <circle r={6 + (i % 3) * 2} fill={i % 2 ? sky.accent : sky.neb[0]} />
          <circle cx="-2" cy="-2" r="2.5" fill="#fff" opacity=".35" />
        </g>
      ))}
      {line && <polyline points={line} fill="none" stroke={sky.accent} strokeOpacity=".5" strokeWidth=".8" />}
      {planets.map((p) => (
        <g key={p.id}>
          <ellipse cx={p.x} cy={p.y} rx={p.r * 1.9} ry={p.r * 0.5} fill="none" stroke="#fff" strokeOpacity=".2" />
          <circle cx={p.x} cy={p.y} r={p.r} fill={PLANET_COLORS[p.category] || PLANET_COLORS.custom} />
          <circle cx={p.x - p.r * 0.3} cy={p.y - p.r * 0.3} r={p.r * 0.45} fill="#fff" opacity=".25" />
          <title>{p.title}</title>
        </g>
      ))}
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.s} fill={i % 5 === 0 ? sky.accent : sky.star} className={s.tw ? 'twinkle' : undefined} style={s.tw ? { animationDelay: `${(i % 7) * 0.5}s` } : undefined} />)}
    </svg>
  );
}
