import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { playlist, type Video } from './data/playlist';
import { useFullscreen } from './hooks/useFullscreen';
import { useWakeLock } from './hooks/useWakeLock';
import { VideoCacheManager } from './services/VideoCacheManager';
import { version } from '../package.json';

type AppState = 'login' | 'preparing' | 'playing' | 'error';
type PlaybackStatus = 'loading' | 'playing' | 'buffering' | 'ended' | 'error';
const formatTime = (value: number) => { if (!Number.isFinite(value)) return '00:00'; const s = Math.floor(value); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const formatBytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export default function App() {
  const [state, setState] = useState<AppState>('login');
  const [username, setUsername] = useState(''); const [password, setPassword] = useState(''); const [loginError, setLoginError] = useState('');
  const [panel, setPanel] = useState(false); const [progress, setProgress] = useState(0); const [errors, setErrors] = useState<string[]>([]);
  const [available, setAvailable] = useState<Video[]>([]); const [index, setIndex] = useState(0); const [source, setSource] = useState('');
  const [status, setStatus] = useState<PlaybackStatus>('loading'); const [currentTime, setCurrentTime] = useState(0); const [duration, setDuration] = useState(0); const [cycles, setCycles] = useState(0); const [sessionSeconds, setSessionSeconds] = useState(0);
  const [attempt, setAttempt] = useState(0); const [, updateCache] = useState(0);
  const cache = useRef<VideoCacheManager | null>(null); if (!cache.current) cache.current = new VideoCacheManager(() => updateCache(n => n + 1));
  const videoRef = useRef<HTMLVideoElement>(null); const failed = useRef(new Set<string>()); const stallTimer = useRef<ReturnType<typeof setTimeout> | null>(null); const recovery = useRef(0); const sessionStart = useRef(0);
  const fullscreen = useFullscreen(); const wake = useWakeLock(state === 'playing' && status === 'playing');
  const stats = cache.current.getStats();
  const clearStall = useCallback(() => { if (stallTimer.current) clearTimeout(stallTimer.current); stallTimer.current = null; }, []);
  const logError = useCallback((text: string) => setErrors(previous => [text, ...previous].slice(0, 8)), []);
  const logout = useCallback(() => { cache.current?.cancel(); clearStall(); setState('login'); setPanel(false); setPassword(''); setAvailable([]); setSource(''); setStatus('loading'); void fullscreen.exitFullscreen(); }, [clearStall, fullscreen.exitFullscreen]);
  const login = (event: FormEvent) => {
    event.preventDefault();
    if (username !== 'admin' || password !== '123456') { setLoginError('Incorrect username or password. Please try again.'); return; }
    // Must be invoked directly in the user activation, before any asynchronous work.
    void fullscreen.enterFullscreen();
    setLoginError(''); setProgress(0); setErrors([]); setCycles(0); setSessionSeconds(0); sessionStart.current = Date.now(); setState('preparing');
  };
  useEffect(() => {
    if (state !== 'preparing') return;
    let cancelled = false;
    const manager = cache.current!;
    const run = async () => {
      const successes: Video[] = []; setProgress(0);
      for (const item of playlist) {
        let lastError: unknown;
        // Three retries after the first attempt.
        for (let tries = 0; tries < 4 && !cancelled; tries++) {
          try { await manager.get(item.url); successes.push(item); lastError = undefined; break; }
          catch (e) { if (cancelled) return; lastError = e; if (tries < 3) await new Promise(resolve => setTimeout(resolve, 700)); }
        }
        if (cancelled) return;
        if (lastError) logError(`${item.title}: ${message(lastError)}. Check the URL, network, and CORS policy.`);
        setProgress(n => n + 1);
      }
      if (cancelled) return;
      if (!successes.length) { logError('No videos could be downloaded. Check your connection and CORS settings.'); setState('error'); return; }
      setAvailable(successes); setIndex(0); failed.current.clear(); setStatus('loading'); setState('playing');
    };
    void run();
    return () => { cancelled = true; manager.cancel(); };
  }, [state, attempt, logError]);
  useEffect(() => {
    if (state !== 'playing' || !available[index]) return;
    let cancelled = false; setSource(''); setStatus('loading'); setCurrentTime(0); setDuration(0); recovery.current = 0; clearStall();
    void cache.current!.get(available[index].url).then(url => { if (!cancelled) setSource(url); }).catch(e => { if (!cancelled) { logError(`Cache error: ${message(e)}`); setState('error'); } });
    return () => { cancelled = true; clearStall(); };
  }, [state, available, index, clearStall, logError]);
  useEffect(() => {
    if (!source || state !== 'playing') return;
    const video = videoRef.current; if (!video) return;
    void video.play().catch(e => { logError(`Playback could not start: ${message(e)}. Use the Resume playback button.`); setStatus('error'); });
  }, [source, state, logError]);
  useEffect(() => { if (state !== 'playing' && state !== 'preparing' && state !== 'error') return; const timer = setInterval(() => setSessionSeconds(Math.floor((Date.now() - sessionStart.current) / 1000)), 1000); return () => clearInterval(timer); }, [state]);
  useEffect(() => () => { clearStall(); cache.current?.clear(); }, [clearStall]);
  const next = useCallback(() => { clearStall(); if (!available.length) return; setIndex(i => { if (i === available.length - 1) { setCycles(c => c + 1); return 0; } return i + 1; }); if (available.length === 1) { const video = videoRef.current; if (video) { video.currentTime = 0; void video.play().catch(e => { logError(`Playback could not restart: ${message(e)}`); setStatus('error'); }); } } }, [available.length, clearStall, logError]);
  const failVideo = useCallback((reason: string) => { const item = available[index]; if (!item) return; clearStall(); logError(`${item.title}: ${reason}`); failed.current.add(item.id); if (failed.current.size >= available.length) { setStatus('error'); setState('error'); logError('No downloaded videos could be played.'); } else next(); }, [available, index, clearStall, logError, next]);
  const startStallTimer = useCallback(() => { clearStall(); setStatus('buffering'); stallTimer.current = setTimeout(() => { const video = videoRef.current; if (!video) return; if (recovery.current === 0) { recovery.current++; logError('Playback stalled; attempting recovery.'); video.load(); void video.play().catch(() => failVideo('Recovery failed.')); stallTimer.current = setTimeout(() => failVideo('Playback remained stalled after recovery.'), 15000); } else failVideo('Playback remained stalled.'); }, 15000); }, [clearStall, failVideo, logError]);
  useEffect(() => {
    if (state !== 'playing') return;
    const onKey = (e: KeyboardEvent) => { if (e.repeat) return; const target = e.target as HTMLElement; if (target.closest('button, input, [data-panel]')) return; if (e.key.toLowerCase() === 'd') { e.preventDefault(); setPanel(v => !v); } else if (e.key === 'Enter') { e.preventDefault(); void fullscreen.toggleFullscreen(); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [state, fullscreen.toggleFullscreen]);
  const retry = () => { cache.current?.cancel(); setErrors([]); setAttempt(n => n + 1); setState('preparing'); };
  const restart = () => { failed.current.clear(); setCycles(0); setPanel(false); if (index === 0) { const video = videoRef.current; if (video) { video.currentTime = 0; void video.play().catch(e => { logError(`Playback could not restart: ${message(e)}`); setStatus('error'); }); } } else setIndex(0); };
  return <main className={`app${state === 'playing' ? ' player-app' : ''}${fullscreen.isFullscreen ? ' cursor-hidden' : ''}`}>
    {state !== 'playing' && <div className="shell"><header className="brand"><span className="brand-mark">▶</span><span>screenloop <small> / TV LAB</small></span></header>
      {state === 'login' && <div className="login-layout"><section className="intro"><span className="eyebrow"><span className="dot" /> DIGITAL SIGNAGE / PROOF OF CONCEPT</span><h1>Make the screen<br/><em>come alive.</em></h1><p>A simple playback lab for testing fullscreen video on your TV. Sign in, sit back, and let it loop.</p><div className="feature-row"><span>01 <b>FULLSCREEN</b></span><span>02 <b>OFFLINE PLAYBACK*</b></span><span>03 <b>ENDLESS LOOP</b></span></div><small>* Videos are held in memory after download.</small></section>
        <section className="card"><div className="card-top"><span>ACCESS / 01</span><span className="indicator">● SYSTEM READY</span></div><h2>Welcome back.</h2><p>Sign in to start your playback session.</p><form onSubmit={login}><label>USERNAME<input autoFocus autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter username" /></label><label>PASSWORD<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" /></label>{loginError && <p className="form-error" role="alert">{loginError}</p>}<button className="primary" type="submit">Start session <span>↗</span></button></form><div className="card-foot"><span>TEST ACCESS · v{version}</span><span>admin / 123456</span></div></section></div>}
      {state === 'preparing' && <section className="state-card"><span className="eyebrow"><span className="dot" /> PREPARING SESSION</span><h1>Getting things<br/><em>ready.</em></h1><p>Downloading your playlist for uninterrupted playback.</p><div className="progress-label"><span>PREPARING VIDEOS</span><span>{progress} / {playlist.length}</span></div><div className="progress"><span style={{ width: `${progress / playlist.length * 100}%` }} /></div><div className="state-meta">{formatBytes(stats.totalBytes)} DOWNLOADED <span>PLEASE KEEP THIS PAGE OPEN</span></div><button className="text-button" onClick={logout}>← Back to login</button></section>}
      {state === 'error' && <section className="state-card"><span className="eyebrow error-color">● SESSION INTERRUPTED</span><h1>Something went<br/><em>wrong.</em></h1><p>{errors[0] || 'Playback could not continue.'}</p><div className="error-actions"><button className="primary" onClick={retry}>Retry playlist <span>↗</span></button><button className="secondary" onClick={logout}>Log out</button></div>{errors.length > 1 && <div className="error-list">{errors.map((e, i) => <p key={i}>{e}</p>)}</div>}</section>}
      <footer><span>SCREENLOOP © 2026</span><span>BUILT FOR THE BIG SCREEN <b>✳</b></span></footer></div>}
    {state === 'playing' && <><div className="video-area" onClick={() => void fullscreen.toggleFullscreen()}><video ref={videoRef} src={source || undefined} muted playsInline preload="auto" onLoadedMetadata={e => setDuration(e.currentTarget.duration)} onCanPlay={() => {}} onPlaying={() => { clearStall(); recovery.current = 0; failed.current.clear(); setStatus('playing'); }} onWaiting={startStallTimer} onStalled={startStallTimer} onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)} onEnded={() => { setStatus('ended'); next(); }} onError={() => { if (source) failVideo('Video decoding or playback failed.'); }} />{(status === 'loading' || status === 'buffering') && <div className="loading"><span className="spinner" /><span>{status === 'loading' ? 'LOADING VIDEO' : 'BUFFERING'}</span></div>}</div>
      <button className="diagnostic-trigger" onClick={() => setPanel(v => !v)}>Diagnostics (D)</button>
      {fullscreen.error && !fullscreen.isFullscreen && <button className="fullscreen-retry" onClick={() => void fullscreen.enterFullscreen()}>Enter fullscreen</button>}
      {status === 'error' && <button className="resume" onClick={() => { void videoRef.current?.play().catch(e => logError(`Playback could not start: ${message(e)}`)); }}>Resume playback</button>}
      {panel && <aside className="diagnostics" data-panel><div className="diag-header"><div><span className="eyebrow"><span className="dot" /> LIVE SESSION</span><h2>Diagnostics</h2></div><button onClick={() => setPanel(false)} aria-label="Close diagnostics">✕</button></div><div className="diag-grid"><section><h3>PLAYBACK</h3><dl><dt>Video</dt><dd>{available[index]?.title}</dd><dt>Position</dt><dd>{index + 1} / {available.length}</dd><dt>Time</dt><dd>{formatTime(currentTime)} / {formatTime(duration)}</dd><dt>Status</dt><dd>{status}</dd><dt>Cycles</dt><dd>{cycles}</dd><dt>Session</dt><dd>{formatTime(sessionSeconds)}</dd></dl></section><section><h3>DISPLAY & POWER</h3><dl><dt>Fullscreen support</dt><dd>{fullscreen.isSupported ? 'Yes' : 'No'}</dd><dt>Fullscreen</dt><dd>{fullscreen.isFullscreen ? 'Active' : 'Off'}</dd><dt>Wake lock support</dt><dd>{wake.isSupported ? 'Yes' : 'No'}</dd><dt>Wake lock</dt><dd>{wake.isActive ? 'Active' : 'Off'}</dd></dl>{fullscreen.error && <p className="diag-error">Fullscreen: {fullscreen.error}</p>}{wake.error && <p className="diag-error">Wake lock: {wake.error}</p>}</section><section><h3>MEMORY CACHE</h3><dl><dt>Cached videos</dt><dd>{stats.cachedVideos} / {playlist.length}</dd><dt>Downloaded</dt><dd>{formatBytes(stats.totalBytes)}</dd><dt>Downloads</dt><dd>{stats.downloadsCompleted}</dd><dt>Failed attempts</dt><dd>{stats.downloadsFailed}</dd><dt>Cache hits</dt><dd>{stats.cacheHits}</dd></dl></section><section><h3>EVENTS</h3>{errors.length ? errors.map((e, i) => <p className="diag-error" key={i}>{e}</p>) : <p className="muted">No errors reported.</p>}</section></div><div className="diag-actions"><button onClick={() => void fullscreen.toggleFullscreen()}>Toggle fullscreen</button><button onClick={() => void wake.acquire()}>Retry wake lock</button><button onClick={restart}>Restart playlist</button><button onClick={logout}>Log out</button></div></aside>}</>}
  </main>;
}
