import { memo, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

// Private images are fetched with the login header, then shown from a local blob URL.
// A small LRU keeps recently seen pictures instantly available without growing memory.
const cache = new Map();
const inflight = new Map();
const MAX_CACHED = 48;

export function loadImage(id) {
  if (cache.has(id)) { const url = cache.get(id); cache.delete(id); cache.set(id, url); return Promise.resolve(url); }
  if (!inflight.has(id)) {
    inflight.set(id, api.fetchImage(id).then((blob) => {
      const url = URL.createObjectURL(blob);
      cache.set(id, url);
      if (cache.size > MAX_CACHED) { const [oldId, oldUrl] = cache.entries().next().value; cache.delete(oldId); URL.revokeObjectURL(oldUrl); }
      return url;
    }).finally(() => inflight.delete(id)));
  }
  return inflight.get(id);
}

/** Lazy image: nothing is downloaded until the placeholder is near the screen. */
export const Photo = memo(function Photo({ id, alt = '', className = '', style }) {
  const [url, setUrl] = useState(() => cache.get(id) || null);
  const [failed, setFailed] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!id) return undefined;
    if (cache.has(id)) { setUrl(cache.get(id)); setFailed(false); return undefined; }
    setUrl(null); setFailed(false);
    let alive = true;
    const start = () => loadImage(id).then((u) => alive && setUrl(u)).catch(() => alive && setFailed(true));
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { start(); return () => { alive = false; }; }
    const io = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '240px' });
    io.observe(el);
    return () => { alive = false; io.disconnect(); };
  }, [id]);

  return (
    <div ref={ref} className={`photo ${className}`} style={style}>
      {url ? <img src={url} alt={alt} decoding="async" draggable="false" /> : <span className={failed ? 'photo-fail' : 'photo-load'} />}
    </div>
  );
});
