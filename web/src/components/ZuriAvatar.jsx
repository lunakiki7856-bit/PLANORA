import { memo, useId } from 'react';
import { useApp } from '../context.jsx';

/**
 * ZURI: an illustrated character drawn in SVG (no image download, no 3D library, so it stays light on low-end phones).
 * Depth comes from layered gradients, soft shading and a rim light. Motion is CSS transforms only.
 * Hairstyle: a high curly puff with a gold band and a lavender gem. state: 'idle' | 'listening' | 'thinking' | 'speaking'.
 * face: crops to the face for small sizes (navigation, chat bubbles).
 * The person can choose a male ZURI in Profile: short curls, no earrings or lashes, a collared tunic.
 */
function ZuriAvatar({ size = 96, state = 'idle', face = false, className = '' }) {
  const male = useApp()?.me?.zuriGender === 'male';
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = (n) => `${n}${uid}`;
  const u = (n) => `url(#${g(n)})`;
  return (
    <svg className={`zav ${state} ${face ? 'face' : ''} ${className}`} width={size} height={size} viewBox={face ? '44 30 112 112' : '0 0 200 200'} role="img" aria-label="ZURI">
      <defs>
        <radialGradient id={g('skin')} cx=".38" cy=".3" r=".85"><stop offset="0" stopColor="#E9BA90" /><stop offset=".5" stopColor="#CB8E60" /><stop offset="1" stopColor="#8F5A3B" /></radialGradient>
        <linearGradient id={g('hair')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4A2A7C" /><stop offset=".6" stopColor="#25113F" /><stop offset="1" stopColor="#120726" /></linearGradient>
        <linearGradient id={g('shawl')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9266DB" /><stop offset="1" stopColor="#3A1C66" /></linearGradient>
        <linearGradient id={g('neck')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#B77B4F" /><stop offset="1" stopColor="#85502F" /></linearGradient>
        <linearGradient id={g('gold')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F7DE96" /><stop offset=".5" stopColor="#D4AF5A" /><stop offset="1" stopColor="#A57A25" /></linearGradient>
        <radialGradient id={g('iris')} cx=".4" cy=".35" r=".8"><stop offset="0" stopColor="#8A5FD0" /><stop offset=".6" stopColor="#4B2A7B" /><stop offset="1" stopColor="#1E0F36" /></radialGradient>
        <radialGradient id={g('gem')} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#F3EAFF" /><stop offset=".5" stopColor="#B99AF0" /><stop offset="1" stopColor="#6B3FB8" /></radialGradient>
        <linearGradient id={g('lip')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#C4566A" /><stop offset="1" stopColor="#9A3250" /></linearGradient>
        <radialGradient id={g('chin')} cx=".5" cy=".1" r=".9"><stop offset="0" stopColor="#5E3420" stopOpacity="0" /><stop offset="1" stopColor="#5E3420" stopOpacity=".28" /></radialGradient>
      </defs>
      {!face && <ellipse cx="100" cy="197" rx="64" ry="5" fill="#000" opacity=".12" />}
      <g className="zav-body">
        <g className="zav-head">
          {male ? (
            <g fill={u('hair')}>
              <circle cx="100" cy="82" r="40" />
              <circle cx="70" cy="62" r="13" /><circle cx="86" cy="49" r="14" /><circle cx="105" cy="45" r="15" /><circle cx="123" cy="51" r="14" /><circle cx="135" cy="66" r="12" />
              <circle cx="63" cy="79" r="10" /><circle cx="139" cy="82" r="10" />
            </g>
          ) : (<>
          {/* hair: a high curly puff behind the head, curls around the face */}
          <g fill={u('hair')}>
            <circle cx="100" cy="24" r="21" /><circle cx="78" cy="31" r="15" /><circle cx="122" cy="31" r="15" />
            <circle cx="100" cy="88" r="56" />
            <circle cx="52" cy="70" r="16" /><circle cx="46" cy="92" r="15" /><circle cx="54" cy="114" r="14" />
            <circle cx="70" cy="50" r="17" /><circle cx="92" cy="40" r="18" /><circle cx="116" cy="42" r="18" />
            <circle cx="138" cy="52" r="17" /><circle cx="152" cy="72" r="16" /><circle cx="155" cy="95" r="15" /><circle cx="146" cy="116" r="14" />
            <circle cx="60" cy="130" r="14" /><circle cx="140" cy="130" r="14" />
          </g>
          <g fill="none" stroke="#9A78E0" strokeWidth="2" strokeLinecap="round" opacity=".45"><path d="M84 14c8-4 18-4 26 0" /><path d="M58 52c4-8 12-14 22-17" /><path d="M142 50c-4-8-10-12-18-15" /></g>
          </>)}
          <path d="M84 120 L84 148 C88 162 112 162 116 148 L116 120 Z" fill={u('neck')} />
          <ellipse cx="100" cy="139" rx="21" ry="8" fill="#5E3420" opacity=".32" />
          {male ? (
            <g fill={u('skin')}><ellipse cx="64" cy="101" rx="6" ry="9" /><ellipse cx="136" cy="101" rx="6" ry="9" /></g>
          ) : (<>
          <g fill="none" stroke={u('gold')} strokeWidth="2.2"><circle cx="63" cy="109" r="6" /><circle cx="137" cy="109" r="6" /></g>
          <circle className="zav-ear" cx="63" cy="116" r="2.6" fill={u('gem')} /><circle className="zav-ear" cx="137" cy="116" r="2.6" fill={u('gem')} />
          </>)}
          {/* face */}
          {male
            ? <path d="M64 92C64 66 80 56 100 56C120 56 136 66 136 92C136 112 130 128 116 137C106 142 94 142 84 137C70 128 64 112 64 92Z" fill={u('skin')} />
            : <ellipse cx="100" cy="98" rx="36" ry="42" fill={u('skin')} />}
          <ellipse cx="100" cy="124" rx="30" ry="18" fill={u('chin')} />
          <ellipse cx="88" cy="74" rx="14" ry="8" fill="#fff" opacity=".15" transform="rotate(-18 88 74)" />
          {!male && <><circle cx="78" cy="113" r="8" fill="#D96A6A" opacity=".2" /><circle cx="122" cy="113" r="8" fill="#D96A6A" opacity=".2" /></>}
          {male ? (
            <path d="M64 87C62 62 80 52 100 52C120 52 138 62 136 87C132 74 124 68 112 67C106 70 94 70 88 67C76 68 68 74 64 87Z" fill={u('hair')} />
          ) : (<>
          {/* front hair, curls framing the face, gold band and gem */}
          <path d="M62 86 C58 56 82 43 102 43 C124 43 144 58 138 86 C130 71 116 62 100 62 C84 62 70 71 62 86Z" fill={u('hair')} />
          <g fill="none" stroke={u('hair')} strokeWidth="6" strokeLinecap="round"><path d="M64 92c-5 8-4 18 2 24" /><path d="M136 92c5 8 4 18-2 24" /></g>
          <path d="M65 68 C80 56 120 56 135 68" fill="none" stroke={u('gold')} strokeWidth="4" strokeLinecap="round" />
          <circle cx="100" cy="59" r="5.5" fill={u('gem')} stroke={u('gold')} strokeWidth="1.5" /><circle cx="98.3" cy="57.2" r="1.5" fill="#fff" opacity=".9" />
          </>)}
          {/* brows, eyes */}
          <g fill="none" stroke="#1B0F2E" strokeWidth={male ? 3.4 : 2.2} strokeLinecap="round"><path className="zav-brow" d="M75 85 Q84 79 93 84" /><path className="zav-brow" d="M107 84 Q116 79 125 85" /></g>
          <g className="zav-eyes">
            <ellipse cx="84" cy="97" rx="6.4" ry="5.8" fill="#FBF6FF" /><ellipse cx="116" cy="97" rx="6.4" ry="5.8" fill="#FBF6FF" />
            <g className="zav-iris"><circle cx="84" cy="97" r="4.6" fill={u('iris')} /><circle cx="116" cy="97" r="4.6" fill={u('iris')} />
              <circle cx="84" cy="97" r="2" fill="#12081F" /><circle cx="116" cy="97" r="2" fill="#12081F" />
              <circle cx="85.9" cy="94.9" r="1.6" fill="#fff" /><circle cx="117.9" cy="94.9" r="1.6" fill="#fff" />
              <circle cx="82.6" cy="99.2" r=".8" fill="#fff" opacity=".8" /><circle cx="114.6" cy="99.2" r=".8" fill="#fff" opacity=".8" /></g>
            <g fill="none" stroke="#1B0F2E" strokeWidth="2.2" strokeLinecap="round"><path d="M77.2 96.5 Q84 90.5 90.8 96.5" /><path d="M109.2 96.5 Q116 90.5 122.8 96.5" />{!male && <><path d="M77.5 95l-3-2.4" /><path d="M122.5 95l3-2.4" /></>}</g>
          </g>
          {/* nose, lips */}
          <path d="M100 100c-1.4 6-2 9.5 1.6 10.6" fill="none" stroke="#7A4528" strokeWidth="1.6" strokeLinecap="round" opacity=".5" />
          <ellipse cx="100" cy="112.5" rx="5" ry="1.8" fill="#6B3E26" opacity=".18" />
          <g className="zav-mouth">
            <path d="M90 122.5 Q95 120.5 100 122 Q105 120.5 110 122.5 Q100 132 90 122.5Z" fill={male ? '#8E4E45' : u('lip')} />
            <path d="M90.5 122.4 Q100 125 109.5 122.4" fill="none" stroke={male ? '#5E2F2A' : '#7E263F'} strokeWidth="1.1" strokeLinecap="round" opacity=".7" />
            <ellipse cx="98" cy="125.6" rx="3.4" ry="1" fill="#fff" opacity=".28" />
          </g>
          <path d="M64 82 C60 102 66 126 86 138" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".1" />
          <path className="zav-spark" d="M148 40L151 49 160 52 151 55 148 64 145 55 136 52 145 49Z" fill={u('gold')} />
        </g>
        {/* shoulders: lavender shawl with gold trim and a pendant */}
        <path d="M22 200 C26 164 56 150 84 148 C90 162 110 162 116 148 C144 150 174 164 178 200Z" fill={u('shawl')} />
        <path d="M30 196 C40 172 62 160 84 156" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".12" />
        <path d="M44 184 C60 168 80 162 100 162 C120 162 140 168 156 184" fill="none" stroke={u('gold')} strokeWidth="2.4" strokeLinecap="round" />
        {male ? (
          <g fill="none" stroke={u('gold')} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M84 150 L100 166 L116 150" /><path d="M100 166 L100 184" /><circle cx="100" cy="174" r="2.6" fill={u('gem')} /></g>
        ) : (<>
        <path d="M86 150 Q100 176 114 150" fill="none" stroke={u('gold')} strokeWidth="1.3" strokeLinecap="round" /><circle cx="100" cy="168" r="3.6" fill={u('gem')} stroke={u('gold')} strokeWidth="1.2" />
        </>)}
      </g>
    </svg>
  );
}
export default memo(ZuriAvatar);
