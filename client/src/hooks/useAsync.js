import { useState, useEffect, useCallback, useRef } from 'react';

const POLL_MS = 30000;        // background refresh cadence while the tab is visible
const MIN_GAP_MS = 2000;      // dedupe rapid focus/visibility double-fires

export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  // Always keep fn current without adding it to deps (avoids infinite loops
  // when callers pass inline functions while still preventing stale closures).
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  const lastFetch = useRef(0);

  // Full load: toggles loading + surfaces errors. Used on mount and explicit reload().
  const run = useCallback(async () => {
    lastFetch.current = Date.now();
    setState(s => ({ ...s, loading: true, error: null }));
    try {
      const data = await fnRef.current();
      setState({ data, loading: false, error: null });
    } catch (err) {
      setState({ data: null, loading: false, error: err.message });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Silent background refresh: no loading flicker, keeps last-good data if it fails.
  const refresh = useCallback(async () => {
    const now = Date.now();
    if (now - lastFetch.current < MIN_GAP_MS) return; // dedupe bursts
    lastFetch.current = now;
    try {
      const data = await fnRef.current();
      setState(s => ({ ...s, data, error: null }));
    } catch { /* keep showing the last successful data */ }
  }, []);

  useEffect(() => { run(); }, [run]);

  // Keep data fresh across tabs: refetch when the tab regains focus / becomes
  // visible, and poll quietly while it's visible. This is what makes a change
  // made in another tab show up without a manual refresh.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    const id = setInterval(onVisible, POLL_MS);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(id);
    };
  }, [refresh]);

  return { ...state, reload: run };
}
