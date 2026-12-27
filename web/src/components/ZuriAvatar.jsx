import { memo } from 'react';
import { useApp } from '../context.jsx';
import female from '../assets/zuri-female.webp';
import femaleFace from '../assets/zuri-female-face.webp';
import male from '../assets/zuri-male.webp';
import maleFace from '../assets/zuri-male-face.webp';

const PICTURES = { female: { full: female, face: femaleFace }, male: { full: male, face: maleFace } };

/**
 * ZURI: a realistic portrait of an imaginary person, made with an AI image generator (ZURI is an AI, not a real human).
 * Small files (under 12 KB each) so it stays light on low-end phones. state: 'idle' | 'listening' | 'thinking' | 'speaking'.
 * face: a close crop for small sizes (navigation, chat bubbles). The person chooses female or male in Profile.
 */
function ZuriAvatar({ size = 96, state = 'idle', face = false, className = '' }) {
  const picture = PICTURES[useApp()?.me?.zuriGender === 'male' ? 'male' : 'female'];
  return <img className={`zav ${state} ${face ? 'face' : ''} ${className}`} src={face ? picture.face : picture.full} width={size} height={size} alt="ZURI" draggable="false" />;
}
export default memo(ZuriAvatar);
