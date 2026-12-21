import { useCallback, useEffect, useRef, useState } from 'react';
import { errMsg } from '../utils/format';

// Loads data, then refreshes every `ms` (the prototype uses polling instead of WebSockets).
export default function usePoll(fetcher, ms = 0, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const ref = useRef(fetcher);
  ref.current = fetcher;
  const load = useCallback(async () => {
    try { setData(await ref.current()); setError(''); } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    setLoading(true);
    load();
    if (!ms) return undefined;
    const id = setInterval(() => { if (!document.hidden) load(); }, ms);
    return () => clearInterval(id);
  }, [load, ms, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, setData, error, loading, reload: load };
}
