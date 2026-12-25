import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs an async loader and tracks loading / error state. Reloads when deps change. */
export function useAsync(loader, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const alive = useRef(true);
  const seq = useRef(0);
  const run = useCallback(() => {
    const mine = ++seq.current; // only the newest request may update the screen (a slow old answer must not overwrite a newer one)
    setState((s) => ({ ...s, loading: true, error: null }));
    loader().then((data) => alive.current && mine === seq.current && setState({ data, error: null, loading: false }))
      .catch((error) => alive.current && mine === seq.current && setState((s) => ({ data: s.data, error, loading: false })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { alive.current = true; run(); return () => { alive.current = false; }; }, [run]);
  return { ...state, reload: run };
}

export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function daysBetween(fromYmd, toYmd) {
  return Math.round((Date.UTC(...toYmd.split('-').map((n, i) => (i === 1 ? n - 1 : +n))) - Date.UTC(...fromYmd.split('-').map((n, i) => (i === 1 ? n - 1 : +n)))) / 86400000);
}
