import { useCallback, useEffect, useRef, useState } from 'react';
export function useWakeLock(enabled: boolean) {
  const sentinel = useRef<WakeLockSentinel | null>(null);
  const enabledRef = useRef(enabled); enabledRef.current = enabled;
  const pending = useRef(false);
  const [isActive, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSupported = 'wakeLock' in navigator;
  const acquire = useCallback(async () => {
    if (!enabledRef.current || sentinel.current || pending.current || document.visibilityState !== 'visible') return;
    if (!('wakeLock' in navigator)) { setError('Screen Wake Lock is not supported.'); return; }
    pending.current = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!enabledRef.current) { await lock.release(); return; }
      sentinel.current = lock; setActive(true); setError(null);
      lock.addEventListener('release', () => { if (sentinel.current === lock) { sentinel.current = null; setActive(false); } });
    } catch (e) { setError(e instanceof Error ? e.message : 'Wake lock request failed.'); }
    finally { pending.current = false; }
  }, []);
  const release = useCallback(async () => { const lock = sentinel.current; sentinel.current = null; setActive(false); if (lock) { try { await lock.release(); } catch (e) { setError(e instanceof Error ? e.message : 'Wake lock release failed.'); } } }, []);
  useEffect(() => { if (enabled) void acquire(); else void release(); }, [enabled, acquire, release]);
  useEffect(() => { const visible = () => { if (document.visibilityState === 'visible' && enabledRef.current) void acquire(); }; document.addEventListener('visibilitychange', visible); return () => { document.removeEventListener('visibilitychange', visible); enabledRef.current = false; void release(); }; }, [acquire, release]);
  return { isSupported, isActive, error, acquire, release };
}
