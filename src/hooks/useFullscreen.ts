import { useCallback, useEffect, useState } from 'react';
export function useFullscreen() {
  const [isFullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const [error, setError] = useState<string | null>(null);
  const isSupported = !!document.documentElement.requestFullscreen;
  useEffect(() => { const update = () => setFullscreen(!!document.fullscreenElement); document.addEventListener('fullscreenchange', update); return () => document.removeEventListener('fullscreenchange', update); }, []);
  const enterFullscreen = useCallback(async () => { try { if (!document.documentElement.requestFullscreen) throw new Error('Fullscreen is not supported by this browser.'); await document.documentElement.requestFullscreen(); setError(null); } catch (e) { setError(e instanceof Error ? e.message : 'Fullscreen request failed.'); } }, []);
  const exitFullscreen = useCallback(async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); setError(null); } catch (e) { setError(e instanceof Error ? e.message : 'Could not exit fullscreen.'); } }, []);
  const toggleFullscreen = useCallback(() => document.fullscreenElement ? exitFullscreen() : enterFullscreen(), [enterFullscreen, exitFullscreen]);
  return { isFullscreen, isSupported, error, enterFullscreen, exitFullscreen, toggleFullscreen };
}
