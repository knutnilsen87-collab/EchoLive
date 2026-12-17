import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Brain, Disc, Grid, Home as HomeIcon, Music, Pause, Play, Search, Settings as SettingsIcon, SkipBack, SkipForward, Sliders, Sparkles, Square, Volume2, VolumeX, X } from 'lucide-react';
import { api, errText, useStore, type View } from './store/store';
import { engine } from './audio/engine';
import { preview } from './audio/preview';
import { usePreview } from './hooks/hooks';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Btn, fmtBpm, fmtTime, Modal } from './components/ui';
import { ALL_36_FUNCTIONS, IMPLEMENTATION } from './perform/functions';
import { usePerform } from './perform/performStore';
import { HomeView } from './views/Home';
import { LibraryView } from './views/Library';
import { startHardware } from './midi/wire';

export const DENSITY_ZOOM: Record<string, number> = { compact: 0.9, standard: 1, comfortable: 1.1, performance: 1.2 };

const AutoSetView = lazy(() => import('./views/AutoSet').then((m) => ({ default: m.AutoSetView })));
const PrepareView = lazy(() => import('./views/Prepare').then((m) => ({ default: m.PrepareView })));
const PerformView = lazy(() => import('./views/Perform').then((m) => ({ default: m.PerformView })));
const IntelView = lazy(() => import('./views/Intel').then((m) => ({ default: m.IntelView })));
const SettingsView = lazy(() => import('./views/Settings').then((m) => ({ default: m.SettingsView })));

const NAV: Array<{ id: View; label: string; icon: typeof Disc; cls: string; title: string }> = [
  { id: 'home', label: 'HOME', icon: HomeIcon, cls: 'glass-cat-safety', title: 'Home — next step' },
  { id: 'perform', label: 'PERFORM', icon: Disc, cls: 'glass-cat-mixing', title: 'Perform — two decks, mixer and Cheat Deck' },
  { id: 'library', label: 'LIBRARY', icon: Music, cls: 'glass-cat-creative', title: 'Library' },
  { id: 'autoset', label: 'AUTOSET', icon: Sparkles, cls: 'glass-cat-autopilot', title: 'AutoSet — generate sets' },
  { id: 'prepare', label: 'PREPARE', icon: Sliders, cls: 'glass-cat-energy', title: 'Prepare — timeline and transitions' },
  { id: 'intel', label: 'INTEL', icon: Brain, cls: 'glass-cat-show', title: 'Intelligence — sessions and reports' }
];

export function App() {
  const { ready, view, setView, artistMode, assist, toasts, dismiss, searchOpen, matrixOpen, toast } = useStore();
  const [guide, setGuide] = useState(() => localStorage.getItem(guideKey) !== 'off');
  const toggleGuide = () => {
    localStorage.setItem(guideKey, guide ? 'off' : 'on');
    setGuide(!guide);
  };
  const [dragOver, setDragOver] = useState(false);
  const [audioState, setAudioState] = useState(engine.ready);

  useEffect(() => {
    useStore
      .getState()
      .boot()
      .then(() => {
        if (localStorage.getItem(guideKey) !== 'off') useStore.setState({ view: 'home' });
        // Remember routing before audio starts, so every path that starts audio uses it.
        const st = useStore.getState().settings;
        if (st) {
          engine.sinkId = st.masterSinkId;
          engine.cueMode = st.cueMode ?? 'off';
          engine.cueSinkId = st.cueSinkId;
        }
        return startHardware();
      })
      .catch((e) => toast('error', `Startup failed: ${errText(e)}`));
    preview.onTrackStarted = (id) => void api.markPlayed(id);
  }, [toast]);

  useEffect(() => engine.subscribe(() => setAudioState(engine.ready)), []);

  const density = useStore((s) => s.settings?.density ?? 'standard');
  useEffect(() => {
    (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = String(DENSITY_ZOOM[density] ?? 1);
  }, [density]);

  // global keys: Ctrl+K search, F11 fullscreen, Esc leaves Artist Mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useStore.getState().set('searchOpen', true);
      } else if (e.key === 'F11') {
        e.preventDefault();
        void api.windowControl('fullscreen');
      } else if (!typing && e.code === 'Space' && useStore.getState().view !== 'perform') {
        e.preventDefault();
        preview.toggle();
      } else if (e.key === 'Escape' && useStore.getState().artistMode) {
        useStore.getState().set('artistMode', false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const enableAudio = async () => {
    try {
      await engine.init();
      const s = useStore.getState().settings;
      if (s?.masterSinkId) await engine.setSink(s.masterSinkId).catch(() => toast('warning', 'Saved output device is not available. Using the system default.'));
      if (s && s.cueMode !== 'off') {
        await engine.configureCue(s.cueMode, s.cueSinkId);
        if (engine.cueError) toast('warning', `Headphone cue: ${engine.cueError}`);
      }
      toast('success', 'Audio enabled on the selected output.');
    } catch (e) {
      toast('error', `Audio could not start: ${errText(e)}`);
    }
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const paths = window.echolive.pathsForFiles(Array.from(e.dataTransfer.files));
    if (!paths.length) return;
    try {
      const r = await api.addPaths(paths);
      toast('info', `Adding ${r.folders} folder(s) and ${r.files} file(s)${r.rejected ? ` · ${r.rejected} ignored (not audio)` : ''}. Original files are not changed.`);
    } catch (err) {
      toast('error', errText(err));
    }
  };

  if (!ready) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#050505]">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 mx-auto rounded-xl bg-gradient-to-br from-[#D8B56A] to-[#0EA5E9] flex items-center justify-center animate-pulse">
            <Disc className="w-5 h-5 text-[#050505]" />
          </div>
          <div className="font-display tracking-[0.3em] text-sm text-white/80">ECHOLIVE</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-screen w-screen overflow-hidden bg-[#050505] text-slate-100 flex font-sans select-none relative"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={onDrop}
    >
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden studio-grid-bg">
        <div className="absolute -top-24 -left-24 w-[460px] h-[460px] rounded-full opacity-25 blur-[115px]" style={{ background: 'radial-gradient(circle, #0EA5E9 0%, transparent 70%)' }} />
        <div className="absolute top-1/3 left-1/3 w-[500px] h-[500px] rounded-full opacity-20 blur-[130px]" style={{ background: 'radial-gradient(circle, #A855F7 0%, transparent 70%)' }} />
        <div className="absolute bottom-0 right-1/4 w-[440px] h-[440px] rounded-full opacity-20 blur-[120px]" style={{ background: 'radial-gradient(circle, #D8B56A 0%, transparent 70%)' }} />
      </div>

      {!artistMode && (
        <nav className="relative z-30 w-14 shrink-0 bg-[#070A0F]/90 border-r border-white/[0.09] backdrop-blur-2xl flex flex-col items-center justify-between py-3" aria-label="Main">
          <div className="flex flex-col items-center gap-2.5">
            <button
              onClick={() => setView('perform')}
              title="EchoLive — Perform"
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D8B56A] to-[#0EA5E9] flex items-center justify-center shadow-[0_0_16px_rgba(216,181,106,0.4)] hover:scale-105 transition-transform"
            >
              <Disc className="w-5 h-5 text-[#050505]" />
            </button>
            <div className="w-6 h-px bg-white/10 my-1" />
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  data-testid={`nav-${item.id}`}
                  onClick={() => setView(item.id)}
                  title={item.title}
                  aria-current={active ? 'page' : undefined}
                  className={`glass-btn-3d glass-btn-sm w-11 h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 ${active ? `${item.cls} is-pressed text-white` : 'text-slate-400 hover:text-white'}`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[6.5px] font-mono tracking-tight">{item.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-col items-center gap-2">
            <button
              data-testid="nav-settings"
              onClick={() => setView('settings')}
              title="Settings, hardware, backups"
              className={`glass-btn-3d glass-btn-sm w-9 h-9 rounded-xl flex items-center justify-center ${view === 'settings' ? 'glass-cat-safety is-pressed text-white' : 'text-slate-400 hover:text-white'}`}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}

      <div className="relative z-10 flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="drag-region h-12 shrink-0 pl-3 pr-[150px] flex items-center justify-between gap-2 border-b border-white/[0.09] bg-[#070A0F]/75 backdrop-blur-2xl">
          <div className="flex items-center gap-2.5 no-drag min-w-0">
            <button onClick={() => setView('perform')} className="font-display text-base tracking-widest text-white hover:text-[#D8B56A] transition-colors">
              ECHOLIVE
            </button>
            <button
              data-testid="open-search"
              onClick={() => useStore.getState().set('searchOpen', true)}
              className="hidden md:flex items-center gap-2 px-3 py-1 rounded-xl bg-black/50 border border-white/10 hover:border-white/25 text-[11px] text-slate-400 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[#0EA5E9]" />
              <span className="hidden lg:inline">Search title, artist, BPM, key…</span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300">Ctrl+K</span>
            </button>
            <StatusChips />
          </div>
          <div className="flex items-center gap-2 no-drag">
            <AssistSwitch />
            <button
              data-testid="artist-mode"
              onClick={() => {
                if (!artistMode) setView('perform');
                useStore.getState().set('artistMode', !artistMode);
              }}
              className={`glass-btn-3d glass-btn-sm glass-cat-show px-2.5 py-1 rounded-lg text-[9px] font-display tracking-wider ${artistMode ? 'is-pressed state-active' : ''}`}
            >
              {artistMode ? 'EXIT ARTIST' : 'ARTIST MODE'}
            </button>
            <button onClick={() => useStore.getState().set('matrixOpen', true)} className="glass-btn-3d glass-btn-sm glass-cat-autopilot px-2.5 py-1 rounded-lg text-[9px] font-mono flex items-center gap-1">
              <Grid className="w-3 h-3 text-[#D8B56A]" /> ALL 36
            </button>
            <button
              data-testid="enable-audio"
              onClick={enableAudio}
              title={audioState ? 'Audio engine running' : 'Browsers require a click before audio can start'}
              className={`glass-btn-3d glass-btn-sm px-2.5 py-1 rounded-lg text-[9px] font-mono ${audioState ? 'glass-cat-safety' : 'glass-cat-energy state-suggested'}`}
            >
              {audioState ? 'AUDIO LIVE' : 'ENABLE AUDIO'}
            </button>
            {assist !== 'MANUAL' && <span className="hidden xl:inline text-[9px] font-mono text-[#D8B56A]">{assist}</span>}
          </div>
        </header>

        {!artistMode && view !== 'perform' && view !== 'home' && <SessionGuide enabled={guide} toggle={toggleGuide} />}
        <main className="flex-1 min-h-0 overflow-hidden">
          <ErrorBoundary label={view} key={view}>
            <Suspense fallback={<div className="p-6 text-xs font-mono text-slate-500">Loading…</div>}>
              {artistMode || view === 'perform' ? (
                <PerformView />
              ) : view === 'home' ? (
                <div className="h-full overflow-auto">
                  <div className="px-4 pt-3"><SessionGuide enabled={guide} toggle={toggleGuide} /></div>
                  <div className="h-auto"><HomeView /></div>
                </div>
              ) : view === 'library' ? (
                <LibraryView />
              ) : view === 'autoset' ? (
                <AutoSetView />
              ) : view === 'prepare' ? (
                <PrepareView />
              ) : view === 'intel' ? (
                <IntelView />
              ) : (
                <SettingsView />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
        {!artistMode && view !== 'perform' && <TransportBar />}
      </div>

      {dragOver && (
        <div className="fixed inset-0 z-50 bg-[#0EA5E9]/10 border-4 border-dashed border-[#0EA5E9]/60 flex items-center justify-center pointer-events-none">
          <div className="glass-panel rounded-2xl px-8 py-6 text-center">
            <div className="font-display tracking-[0.2em] text-lg">DROP TO ADD MUSIC</div>
            <div className="text-xs text-slate-300 mt-1">Folders are scanned and watched. Files are read only — never moved or changed.</div>
          </div>
        </div>
      )}

      {searchOpen && <SearchModal />}
      {matrixOpen && <MatrixModal />}

      <div className="fixed bottom-16 right-4 z-[60] flex flex-col gap-2 w-[360px]" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`glass-panel rounded-xl px-3 py-2 text-xs flex items-start gap-2 border ${
              t.kind === 'error' ? 'border-red-400/50' : t.kind === 'warning' ? 'border-amber-400/50' : t.kind === 'success' ? 'border-emerald-400/50' : 'border-sky-400/40'
            }`}
          >
            <span className="flex-1 select-text">{t.text}</span>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-slate-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function AssistSwitch() {
  const assist = useStore((s) => s.assist);
  const toast = useStore((s) => s.toast);
  return (
    <div className="hidden sm:flex items-center gap-0.5 bg-black/45 p-0.5 rounded-lg border border-white/10" role="radiogroup" aria-label="Help level">
      {(['MANUAL', 'GUIDE', 'ASSIST'] as const).map((lvl) => (
        <button
          key={lvl}
          data-testid={`assist-${lvl}`}
          role="radio"
          aria-checked={assist === lvl}
          onClick={() => {
            useStore.getState().set('assist', lvl);
            if (lvl !== 'ASSIST') usePerform.getState().disarmAssist('Help level changed');
            if (lvl === 'ASSIST') toast('info', 'ASSIST selected. Nothing runs until you press ARM ASSIST on the Perform page.');
          }}
          className={`px-2 py-0.5 rounded text-[9px] font-mono ${assist === lvl ? 'bg-[#D8B56A]/25 text-[#D8B56A] border border-[#D8B56A]/40' : 'text-slate-400'}`}
        >
          {lvl}
        </button>
      ))}
    </div>
  );
}

function StatusChips() {
  const scan = useStore((s) => s.scan);
  const analysis = useStore((s) => s.analysis);
  const health = useStore((s) => s.health);
  return (
    <div className="hidden lg:flex items-center gap-1.5 text-[9px] font-mono">
      {scan && (scan.state === 'scanning' || scan.state === 'paused') && (
        <span className="px-2 py-0.5 rounded-full border border-sky-400/30 text-sky-300 bg-sky-500/10" title={scan.currentFile ?? ''}>
          {scan.state === 'paused' ? 'SCAN PAUSED' : 'SCANNING'} {scan.processed}/{scan.discovered}
        </span>
      )}
      {analysis && (analysis.queued > 0 || analysis.running > 0) && (
        <span className="px-2 py-0.5 rounded-full border border-purple-400/30 text-purple-300 bg-purple-500/10">
          {analysis.paused ? 'ANALYSIS PAUSED' : 'ANALYSING'} · {analysis.queued + analysis.running} LEFT
        </span>
      )}
      {health && health.missing + health.offline > 0 && (
        <span className="px-2 py-0.5 rounded-full border border-amber-400/30 text-amber-300 bg-amber-500/10">{health.missing + health.offline} MISSING/OFFLINE</span>
      )}
    </div>
  );
}

function TransportBar() {
  const p = usePreview();
  const byId = useStore((s) => s.byId);
  const t = p.trackId ? byId.get(p.trackId) : null;
  return (
    <footer data-testid="transport" className="h-14 shrink-0 border-t border-white/[0.09] bg-[#070A0F]/85 backdrop-blur-2xl px-3 flex items-center gap-3">
      <div className="flex items-center gap-1">
        <Btn size="xs" onClick={() => void preview.prev()} title="Previous / restart" disabled={!p.trackId}>
          <SkipBack className="w-3.5 h-3.5" />
        </Btn>
        <Btn testId="transport-play" size="sm" cat="mixing" onClick={() => preview.toggle()} disabled={!p.trackId} title="Play / pause (Space)">
          {p.playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </Btn>
        <Btn size="xs" onClick={() => preview.stop()} disabled={!p.trackId} title="Stop">
          <Square className="w-3 h-3" />
        </Btn>
        <Btn size="xs" onClick={() => void preview.next()} disabled={p.index >= p.queue.length - 1} title="Next in queue">
          <SkipForward className="w-3.5 h-3.5" />
        </Btn>
      </div>
      <div className="w-56 min-w-0">
        <div className="text-[11px] text-white truncate" data-testid="transport-title">{t ? t.title : 'Nothing playing'}</div>
        <div className="text-[9px] font-mono text-slate-400 truncate">
          {t ? `${t.artist || 'Unknown artist'} · ${fmtBpm(t)} BPM · ${t.key ?? 'KEY UNKNOWN'}` : p.error ?? 'Double-click a track to preview it'}
        </div>
      </div>
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <span className="text-[9px] font-mono text-slate-400 w-10 text-right" data-testid="transport-pos">{fmtTime(p.position)}</span>
        <input
          type="range"
          aria-label="Seek"
          className="slim flex-1"
          min={0}
          max={Math.max(1, p.duration)}
          step={0.1}
          value={p.position}
          onChange={(e) => preview.seek(Number(e.target.value))}
          disabled={!p.trackId}
        />
        <span className="text-[9px] font-mono text-slate-400 w-10">{fmtTime(p.duration)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <button onClick={() => preview.setMuted(!p.muted)} aria-label={p.muted ? 'Unmute' : 'Mute'} className="text-slate-300 hover:text-white">
          {p.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <input type="range" aria-label="Preview volume" className="slim w-20" min={0} max={1} step={0.01} value={p.volume} onChange={(e) => preview.setVolume(Number(e.target.value))} />
        <span className="text-[9px] font-mono text-slate-500 w-14 text-right">{p.queue.length ? `${p.index + 1}/${p.queue.length}` : ''}</span>
      </div>
    </footer>
  );
}

function SearchModal() {
  const tracks = useStore((s) => s.tracks);
  const close = () => useStore.getState().set('searchOpen', false);
  const [q, setQ] = useState('');
  const results = useMemo(() => searchTracks(tracks, q).slice(0, 60), [tracks, q]);
  return (
    <Modal title="SEARCH" onClose={close} wide>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, artist, genre, 124 (BPM), 8A (key), tag…" className="field w-full text-sm mb-3" data-testid="search-input" />
      <div className="space-y-0.5">
        {results.map((t) => (
          <div key={t.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5 text-xs">
            <button className="text-[#0EA5E9]" onClick={() => void preview.play(t.id, results.map((r) => r.id))} aria-label={`Preview ${t.title}`}>
              <Play className="w-3.5 h-3.5" />
            </button>
            <button
              className="flex-1 text-left truncate"
              onClick={() => {
                useStore.getState().selectTrack(t.id);
                useStore.getState().setView('library');
                close();
              }}
            >
              {t.title} <span className="text-slate-400">· {t.artist || 'Unknown artist'}</span>
            </button>
            <span className="font-mono text-[10px] text-slate-400 w-14 text-right">{fmtBpm(t)}</span>
            <span className="font-mono text-[10px] text-slate-400 w-8">{t.key ?? '—'}</span>
          </div>
        ))}
        {!results.length && <div className="text-xs text-slate-500">{tracks.length ? 'No matches.' : 'Your library is empty. Add a music folder first.'}</div>}
      </div>
    </Modal>
  );
}

export function searchTracks<T extends { title: string; artist: string; genre: string; album: string; bpm: number | null; key: string | null; tags: string[]; fileName: string }>(tracks: T[], q: string): T[] {
  const s = q.trim().toLowerCase();
  if (!s) return tracks;
  const terms = s.split(/\s+/);
  return tracks.filter((t) =>
    terms.every((term) => {
      const n = Number(term);
      if (Number.isFinite(n) && n >= 60 && n <= 200 && t.bpm) return Math.abs(t.bpm - n) <= 1.5;
      if (/^\d{1,2}[ab]$/.test(term)) return (t.key ?? '').toLowerCase() === term;
      return `${t.title} ${t.artist} ${t.genre} ${t.album} ${t.fileName} ${t.tags.join(' ')}`.toLowerCase().includes(term);
    })
  );
}

function MatrixModal() {
  const close = () => useStore.getState().set('matrixOpen', false);
  return (
    <Modal title="ALL 36 FUNCTIONS — IMPLEMENTATION STATUS" onClose={close} wide>
      <p className="text-[11px] text-slate-400 mb-3">
        Status per function in this build. IMPLEMENTED works on real audio in the app. PARTIAL works with limits shown. NOT STARTED is shown as unavailable on the Cheat Deck with the reason.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
        {ALL_36_FUNCTIONS.map((f) => {
          const impl = IMPLEMENTATION[f.id];
          return (
            <div key={f.id} className="flex items-start gap-2 px-2 py-1.5 rounded-lg bg-white/[0.03] border border-white/5">
              <span className="font-mono text-[9px] text-slate-500 w-5">{f.num}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-display tracking-wider">{f.name}</div>
                <div className="text-[9px] text-slate-400">{impl.note}</div>
              </div>
              <span
                className={`text-[8px] font-mono px-1.5 py-0.5 rounded border ${
                  impl.status === 'IMPLEMENTED' ? 'border-emerald-400/50 text-emerald-300' : impl.status === 'PARTIAL' ? 'border-amber-400/50 text-amber-300' : 'border-slate-500/50 text-slate-400'
                }`}
              >
                {impl.status}
              </span>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

const guideKey = 'echolive.showStartupGuide';

function SessionGuide({ enabled, toggle }: { enabled: boolean; toggle: () => void }) {
  const { tracks, sets, view, setView } = useStore();
  const playable = tracks.filter((t) => t.playable && t.fileStatus === 'ok').length;
  const saved = sets.filter((s) => s.currentVersionId).length;
  const steps = [
    ['library', 'Library', 'Double-click a track to hear it. Check that the right master is available.'],
    ['autoset', 'AutoSet', 'Choose the length, pin your essentials, then generate and save a set.'],
    ['prepare', 'Prepare', 'Select a saved set, listen to the first transition, then open it in Perform.'],
    ['perform', 'Perform', 'Start in Manual. Check your levels before pressing Play.']
  ] as const;
  const next = playable < 2 ? 0 : saved ? 2 : 1;
  const action = 'rounded-lg px-3 py-2 text-xs font-semibold border border-white/15 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan-300';
  if (view !== 'home') {
    if (!enabled) return null;
    const tip = steps.find(([page]) => page === view)?.[2] ??
      (view === 'settings' ? 'Check Controller, Audio Routing and Live Readiness before a show.' : 'Review analysis confidence before relying on a suggested key.');
    return <div className="shrink-0 flex items-center gap-3 px-4 py-1.5 bg-cyan-400/5 border-b border-white/10 text-xs text-slate-200">
      <button className="text-cyan-300 shrink-0" onClick={() => setView('home')}>← Guide</button>
      <span className="flex-1">{tip}</span>
      <button aria-label="Hide guide until enabled on Home" onClick={toggle}>Dismiss</button>
    </div>;
  }
  if (!enabled) return <div className="flex justify-end px-4 pt-2"><button className={action} onClick={toggle}>Show startup guide</button></div>;
  return <section aria-label="Getting started" data-testid="session-guide" className="w-full max-w-5xl mx-auto rounded-2xl border border-cyan-300/20 bg-gradient-to-r from-cyan-400/10 to-purple-500/10 p-4 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-display text-lg text-white">Welcome to EchoLive</h2>
      <button className="text-xs text-slate-300 hover:text-white" onClick={toggle}>Hide on startup</button>
    </div>
    <p className="text-sm text-slate-200">{playable} playable · {saved} saved sets · {next === 0 ? 'Add at least two playable tracks below to try a transition.' : next === 1 ? 'Start with a short set. You can change the order before you play.' : 'Choose a saved set in Prepare to rehearse your first transition.'}</p>
    <nav aria-label="Set workflow" className="grid grid-cols-2 md:grid-cols-4 gap-2">
      {steps.map(([page, title, tip], i) => (
        <button key={page} title={tip} onClick={() => setView(page)}
          className={action + (i === next && playable >= 2 ? ' bg-cyan-300 text-slate-950 hover:bg-cyan-200' : ' text-slate-100')}>
          {i + 1} · {title}
        </button>
      ))}
    </nav>
    <button className="text-xs text-cyan-200 hover:underline" onClick={() => setView('settings')}>Using your XDJ-RX? Check controller and audio →</button>
  </section>;
}
