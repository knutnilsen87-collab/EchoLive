import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Brain, Disc, Grid, Home as HomeIcon, Music, Pause, Play, Search, Settings as SettingsIcon, SkipBack, SkipForward, Sliders, Sparkles, Square, Volume2, VolumeX, X } from 'lucide-react';
import { api, errText, useStore, type View } from './store/store';
import { engine } from './audio/engine';
import { startAudio, startAudioOnFirstTouch } from './audio/start';
import { preview } from './audio/preview';
import { usePreview } from './hooks/hooks';
import { ErrorBoundary } from './components/ErrorBoundary';
import { keyCodesShown } from './components/match';
import { fmtBpm, fmtTime, KeyBadge, Modal } from './components/ui';
import { ALL_36_FUNCTIONS, IMPLEMENTATION } from './perform/functions';
import { usePerform } from './perform/performStore';
import { HomeView } from './views/Home';
import { LibraryView } from './views/Library';
import { startHardware } from './midi/wire';

export const DENSITY_ZOOM: Record<string, number> = { compact: 0.9, standard: 1, comfortable: 1.2, performance: 1.4 };

const AutoSetView = lazy(() => import('./views/AutoSet').then((m) => ({ default: m.AutoSetView })));
const PrepareView = lazy(() => import('./views/Prepare').then((m) => ({ default: m.PrepareView })));
const PerformView = lazy(() => import('./views/Perform').then((m) => ({ default: m.PerformView })));
const IntelView = lazy(() => import('./views/Intel').then((m) => ({ default: m.IntelView })));
const SettingsView = lazy(() => import('./views/Settings').then((m) => ({ default: m.SettingsView })));

const NAV: Array<{ id: View; label: string; icon: typeof Disc; cls: string; title: string }> = [
  { id: 'home', label: 'Home', icon: HomeIcon, cls: 'glass-cat-safety', title: 'Home — next step' },
  { id: 'library', label: 'Library', icon: Music, cls: 'glass-cat-creative', title: 'Library' },
  { id: 'autoset', label: 'AutoSet', icon: Sparkles, cls: 'glass-cat-autopilot', title: 'AutoSet — generate sets' },
  { id: 'prepare', label: 'Prepare', icon: Sliders, cls: 'glass-cat-energy', title: 'Prepare — timeline and transitions' },
  { id: 'perform', label: 'Perform', icon: Disc, cls: 'glass-cat-mixing', title: 'Perform — two decks, mixer and Cheat Deck' },
  { id: 'intel', label: 'Intel', icon: Brain, cls: 'glass-cat-show', title: 'Intelligence — sessions and reports' }
];

export function App() {
  const { ready, view, setView, artistMode, toasts, dismiss, searchOpen, matrixOpen, toast } = useStore();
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

  useEffect(() => startAudioOnFirstTouch(), []);

  const enableAudio = async () => {
    try {
      await startAudio();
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
      <div className="h-screen w-screen flex items-center justify-center studio-grid-bg">
        <div className="text-center space-y-4">
          <BrandMark className="w-14 h-14 mx-auto animate-pulse" />
          <div className="font-display text-xl tracking-tight text-white/90">EchoLive</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-screen w-screen overflow-hidden bg-[var(--bg)] text-slate-100 flex font-sans select-none relative"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={onDrop}
    >
      <div className="fixed inset-0 pointer-events-none z-0 studio-grid-bg" />

      {!artistMode && (
        <nav className="relative z-30 w-[84px] shrink-0 bg-[#0a0b0e]/95 border-r border-white/[0.06] flex flex-col items-center justify-between py-4" aria-label="Main">
          <div className="flex flex-col items-center gap-1.5 w-full px-2">
            <button onClick={() => setView('perform')} title="EchoLive — Perform" className="mb-3 rounded-2xl transition-transform duration-300 hover:scale-105">
              <BrandMark className="w-11 h-11" />
            </button>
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
                  className={`group relative w-full h-[60px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors duration-200 ${
                    active ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:text-white hover:bg-white/[0.035]'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`absolute left-[-8px] top-1/2 -translate-y-1/2 w-[3px] rounded-r-full gold-metal transition-all duration-300 ${active ? 'h-7 opacity-100' : 'h-0 opacity-0'}`}
                  />
                  <Icon className={`w-[22px] h-[22px] transition-colors ${active ? 'text-[var(--gold)]' : ''}`} strokeWidth={active ? 2.1 : 1.8} />
                  <span className="text-[12px] font-medium leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-col items-center gap-2 w-full px-2">
            <button
              data-testid="nav-settings"
              onClick={() => setView('settings')}
              title="Settings, hardware, backups"
              aria-current={view === 'settings' ? 'page' : undefined}
              className={`w-full h-[56px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors ${view === 'settings' ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:text-white hover:bg-white/[0.035]'}`}
            >
              <SettingsIcon className={`w-[20px] h-[20px] ${view === 'settings' ? 'text-[var(--gold)]' : ''}`} strokeWidth={1.8} />
              <span className="text-[12px] font-medium leading-none">Settings</span>
            </button>
          </div>
        </nav>
      )}

      <div className="relative z-10 flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="drag-region h-16 shrink-0 pl-5 pr-[150px] flex items-center justify-between gap-4 border-b border-white/[0.06] bg-[#0a0b0e]/80 backdrop-blur-xl">
          <div className="flex items-center gap-4 no-drag min-w-0">
            <button onClick={() => setView('perform')} className="flex items-baseline gap-1.5 text-white hover:text-[var(--gold)] transition-colors">
              <span className="font-display text-[19px] tracking-tight">EchoLive</span>
              <span className="w-1.5 h-1.5 rounded-full gold-metal" aria-hidden />
            </button>
            <button
              data-testid="open-search"
              onClick={() => useStore.getState().set('searchOpen', true)}
              className="hidden md:flex items-center gap-3 h-10 pl-3.5 pr-2 rounded-xl bg-white/[0.04] border border-white/[0.07] hover:border-white/[0.16] hover:bg-white/[0.06] text-[15px] text-slate-400 transition-colors min-w-[220px] lg:min-w-[340px]"
            >
              <Search className="w-4 h-4 text-slate-400" />
              <span className="hidden lg:inline flex-1 text-left">Search tracks, BPM, key…</span>
              <kbd className="text-[12px] font-mono px-1.5 py-0.5 rounded-md bg-white/[0.07] border border-white/[0.08] text-slate-400">Ctrl K</kbd>
            </button>
            <StatusChips />
          </div>
          <div className="flex items-center gap-2.5 no-drag">
            <AssistSwitch />
            <button
              data-testid="artist-mode"
              onClick={() => {
                if (!artistMode) setView('perform');
                useStore.getState().set('artistMode', !artistMode);
              }}
              title="Full-screen performance view"
              className={`glass-btn-3d glass-cat-show h-10 px-3.5 rounded-xl text-[14px] ${artistMode ? 'is-pressed' : ''}`}
            >
              {artistMode ? 'Exit Artist' : 'Artist Mode'}
            </button>
            <button
              onClick={() => useStore.getState().set('matrixOpen', true)}
              title="Implementation status of all 36 functions"
              className="glass-btn-3d h-10 px-3 rounded-xl text-[14px] flex items-center gap-1.5 text-slate-300"
            >
              <Grid className="w-4 h-4 text-[var(--gold)]" /> 36
            </button>
            <button
              data-testid="enable-audio"
              onClick={enableAudio}
              title={audioState ? 'Audio engine running' : 'Browsers require a click before audio can start'}
              className={`h-10 px-4 rounded-xl text-[14px] font-semibold inline-flex items-center gap-2 transition-all ${
                audioState
                  ? 'bg-emerald-400/10 border border-emerald-400/30 text-emerald-200'
                  : 'gold-metal text-[#1a1408] hover:brightness-110 shadow-[0_8px_24px_-8px_rgba(201,166,107,0.7)] state-suggested'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${audioState ? 'bg-emerald-400 shadow-[0_0_10px_#34d399] animate-pulse' : 'bg-[#16120a]/70'}`} aria-hidden />
              {audioState ? 'Audio live' : 'Enable audio'}
            </button>
          </div>
        </header>

        {!artistMode && view !== 'perform' && view !== 'home' && <SessionGuide enabled={guide} toggle={toggleGuide} />}
        <main className="flex-1 min-h-0 overflow-hidden view-in" key={view}>
          <ErrorBoundary label={view} key={view}>
            <Suspense fallback={<div className="p-6 text-xs font-mono text-slate-500">Loading…</div>}>
              {artistMode || view === 'perform' ? (
                <PerformView />
              ) : view === 'home' ? (
                <div className="h-full overflow-auto">
                  <div className="px-6 pt-6"><SessionGuide enabled={guide} toggle={toggleGuide} /></div>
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
        <div className="fixed inset-3 z-50 rounded-3xl bg-[var(--gold)]/[0.06] border-2 border-dashed border-[var(--gold)]/50 flex items-center justify-center pointer-events-none">
          <div className="glass-panel rounded-3xl px-10 py-8 text-center">
            <div className="font-display text-2xl tracking-tight">Drop to add music</div>
            <div className="text-sm text-slate-400 mt-2">Folders are scanned and watched. Files are read only — never moved or changed.</div>
          </div>
        </div>
      )}

      {searchOpen && <SearchModal />}
      {matrixOpen && <MatrixModal />}

      <div className="fixed bottom-24 right-5 z-[60] flex flex-col gap-2.5 w-[380px]" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className="rounded-2xl px-4 py-3 text-[14px] leading-snug flex items-start gap-3 bg-[#16191e]/95 backdrop-blur-xl border border-white/[0.09] shadow-[0_20px_40px_-12px_rgba(0,0,0,0.8)]"
          >
            <span
              aria-hidden
              className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${t.kind === 'error' ? 'bg-red-400' : t.kind === 'warning' ? 'bg-amber-400' : t.kind === 'success' ? 'bg-emerald-400' : 'bg-sky-400'}`}
            />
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
    <div className="hidden sm:flex items-center h-10 gap-0.5 bg-white/[0.035] p-1 rounded-xl border border-white/[0.07]" role="radiogroup" aria-label="Help level">
      {(['MANUAL', 'GUIDE', 'ASSIST'] as const).map((lvl) => (
        <button
          key={lvl}
          data-testid={`assist-${lvl}`}
          role="radio"
          aria-checked={assist === lvl}
          onClick={() => {
            useStore.getState().set('assist', lvl);
            if (lvl !== 'ASSIST') usePerform.getState().disarmAssist('Help level changed');
            if (lvl === 'ASSIST') toast('info', 'Assist: bass, volume and timing are looked after. Prepared sets still wait for ARM ASSIST.');
          }}
          title={lvl === 'MANUAL' ? 'You do everything' : lvl === 'GUIDE' ? 'EchoLive suggests, you act' : 'EchoLive helps with bass, volume and timing while you play'}
          className={`h-full px-3 rounded-lg text-[13px] font-medium transition-all duration-200 ${
            assist === lvl ? 'bg-[var(--gold)]/[0.16] text-[var(--gold)] shadow-[inset_0_0_0_1px_rgba(201,166,107,0.4)]' : 'text-slate-400 hover:text-white'
          }`}
        >
          {lvl[0] + lvl.slice(1).toLowerCase()}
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
    <div className="hidden lg:flex items-center gap-2 text-[13px] font-mono">
      {scan && (scan.state === 'scanning' || scan.state === 'paused') && (
        <span className="px-2.5 py-1 rounded-full text-sky-200 bg-sky-400/10" title={scan.currentFile ?? ''}>
          {scan.state === 'paused' ? 'SCAN PAUSED' : 'SCANNING'} {scan.processed}/{scan.discovered}
        </span>
      )}
      {analysis && (analysis.queued > 0 || analysis.running > 0) && (
        <span className="px-2.5 py-1 rounded-full text-violet-200 bg-violet-400/10">
          {analysis.paused ? 'ANALYSIS PAUSED' : 'ANALYSING'} · {analysis.queued + analysis.running} LEFT
        </span>
      )}
      {health && health.missing + health.offline > 0 && (
        <span className="px-2.5 py-1 rounded-full text-amber-200 bg-amber-400/10">{health.missing + health.offline} MISSING/OFFLINE</span>
      )}
    </div>
  );
}

function TransportBar() {
  const p = usePreview();
  const byId = useStore((s) => s.byId);
  const t = p.trackId ? byId.get(p.trackId) : null;
  return (
    <footer data-testid="transport" className="h-[76px] shrink-0 border-t border-white/[0.06] bg-[#0a0b0e]/90 backdrop-blur-xl px-5 flex items-center gap-6">
      <div className="flex items-center gap-4 w-[300px] min-w-0">
        <div className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${t ? 'bg-gradient-to-br from-[var(--gold)]/30 to-sky-400/20' : 'bg-white/[0.04]'}`}>
          <Music className={`w-5 h-5 ${t ? 'text-[var(--gold)]' : 'text-slate-600'}`} />
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-medium text-white truncate" data-testid="transport-title">{t ? t.title : 'Nothing playing'}</div>
          <div className="text-[13px] text-slate-400 truncate">
            {t ? (
              <>
                {t.artist || 'Unknown artist'} · <span className="font-mono text-amber-300">{fmtBpm(t)}</span>
                {keyCodesShown() && <span className="font-mono"> · {t.key ?? 'Key unknown'}</span>}
              </>
            ) : (
              p.error ?? 'Double-click a track to preview'
            )}
          </div>
        </div>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-1 min-w-0">
        <div className="flex items-center gap-2">
          <TransportIcon onClick={() => void preview.prev()} title="Previous / restart" disabled={!p.trackId}>
            <SkipBack className="w-4 h-4" />
          </TransportIcon>
          <TransportIcon onClick={() => preview.stop()} disabled={!p.trackId} title="Stop">
            <Square className="w-3.5 h-3.5" />
          </TransportIcon>
          <button
            data-testid="transport-play"
            onClick={() => preview.toggle()}
            disabled={!p.trackId}
            title="Play / pause (Space)"
            className="w-10 h-10 mx-1 rounded-full bg-[#f5f1e8] text-[#0a0b0e] flex items-center justify-center shadow-[0_6px_18px_-6px_rgba(245,241,232,0.5)] hover:scale-105 active:scale-95 transition-transform disabled:opacity-30 disabled:hover:scale-100"
          >
            {p.playing ? <Pause className="w-[18px] h-[18px] fill-current" /> : <Play className="w-[18px] h-[18px] fill-current ml-0.5" />}
          </button>
          <TransportIcon onClick={() => void preview.next()} disabled={p.index >= p.queue.length - 1} title="Next in queue">
            <SkipForward className="w-4 h-4" />
          </TransportIcon>
          <span className="w-9 text-center text-[12px] font-mono text-slate-500">{p.queue.length ? `${p.index + 1}/${p.queue.length}` : ''}</span>
        </div>
        <div className="w-full max-w-[720px] flex items-center gap-3">
          <span className="text-[12px] font-mono text-slate-400 w-11 text-right" data-testid="transport-pos">{fmtTime(p.position)}</span>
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
          <span className="text-[12px] font-mono text-slate-400 w-11">{fmtTime(p.duration)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2.5 w-[200px] justify-end">
        <button onClick={() => preview.setMuted(!p.muted)} aria-label={p.muted ? 'Unmute' : 'Mute'} className="text-slate-400 hover:text-white transition-colors">
          {p.muted ? <VolumeX className="w-[18px] h-[18px]" /> : <Volume2 className="w-[18px] h-[18px]" />}
        </button>
        <input type="range" aria-label="Preview volume" className="slim w-28" min={0} max={1} step={0.01} value={p.volume} onChange={(e) => preview.setVolume(Number(e.target.value))} />
      </div>
    </footer>
  );
}

function TransportIcon({ children, onClick, title, disabled }: { children: React.ReactNode; onClick: () => void; title: string; disabled?: boolean }) {
  return (
    <button onClick={onClick} title={title} aria-label={title} disabled={disabled} className="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.07] transition-colors disabled:opacity-30 disabled:hover:bg-transparent">
      {children}
    </button>
  );
}

/** EchoLive mark: a vinyl ring with a gold sound wave through it. */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id="elg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3DDA6" />
          <stop offset="1" stopColor="#B8893A" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="14" fill="#15171b" stroke="rgba(255,255,255,0.08)" />
      <circle cx="24" cy="24" r="13" fill="none" stroke="url(#elg)" strokeWidth="2.2" />
      <circle cx="24" cy="24" r="2.4" fill="url(#elg)" />
      <path d="M8 24h5l2.5-6 4 12 3.5-15 3.5 15 4-12 2.5 6h5" fill="none" stroke="#F3DDA6" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}

function SearchModal() {
  const tracks = useStore((s) => s.tracks);
  const close = () => useStore.getState().set('searchOpen', false);
  const [q, setQ] = useState('');
  const results = useMemo(() => searchTracks(tracks, q).slice(0, 60), [tracks, q]);
  return (
    <Modal title="Search" onClose={close} wide>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, artist, genre, 124 (BPM), 8A (key), tag…" className="field w-full !text-[17px] !py-3 !px-4 mb-4" data-testid="search-input" />
      <div className="space-y-0.5">
        {results.map((t) => (
          <div key={t.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.05] text-[15px] transition-colors">
            <button className="text-[var(--gold)] hover:scale-110 transition-transform" onClick={() => void preview.play(t.id, results.map((r) => r.id))} aria-label={`Preview ${t.title}`}>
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
            <span className="font-mono text-[14px] text-amber-300 w-14 text-right">{fmtBpm(t)}</span>
            {keyCodesShown() && <KeyBadge k={t.key} />}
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
      <p className="text-[14px] text-slate-400 mb-3">
        Status per function in this build. IMPLEMENTED works on real audio in the app. PARTIAL works with limits shown. NOT STARTED is shown as unavailable on the Cheat Deck with the reason.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
        {ALL_36_FUNCTIONS.map((f) => {
          const impl = IMPLEMENTATION[f.id];
          return (
            <div key={f.id} className="flex items-start gap-2 px-2 py-1.5 rounded-lg bg-white/[0.03] border border-white/5">
              <span className="font-mono text-[12px] text-slate-500 w-5">{f.num}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-display tracking-[0.04em]">{f.name}</div>
                <div className="text-[12px] text-slate-400">{impl.note}</div>
              </div>
              <span
                className={`text-[11px] font-mono px-1.5 py-0.5 rounded border ${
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
  const action = 'group relative rounded-xl px-4 py-3 text-left text-[15px] font-medium border transition-all duration-200';
  if (view !== 'home') {
    if (!enabled) return null;
    const tip = steps.find(([page]) => page === view)?.[2] ??
      (view === 'settings' ? 'Check Controller, Audio Routing and Live Readiness before a show.' : 'Review analysis confidence before relying on a suggested key.');
    return <div className="shrink-0 flex items-center gap-4 px-5 py-2 bg-[var(--gold)]/[0.04] border-b border-white/[0.06] text-[14px] text-slate-300">
      <button className="text-[var(--gold)] font-medium shrink-0 hover:brightness-125" onClick={() => setView('home')}>← Guide</button>
      <span className="flex-1">{tip}</span>
      <button className="text-slate-500 hover:text-white transition-colors" aria-label="Hide guide until enabled on Home" onClick={toggle}>Dismiss</button>
    </div>;
  }
  if (!enabled) return <div className="flex justify-end px-4 pt-2"><button className="text-[14px] text-slate-400 hover:text-white transition-colors" onClick={toggle}>Show startup guide</button></div>;
  return <section aria-label="Getting started" data-testid="session-guide" className="w-full max-w-5xl mx-auto rounded-3xl border border-white/[0.07] bg-[radial-gradient(120%_140%_at_0%_0%,rgba(201,166,107,0.12),transparent_55%),#0e1013] p-6 space-y-4">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-display text-2xl tracking-tight text-white">Welcome to EchoLive</h2>
      <button className="text-[14px] text-slate-500 hover:text-white transition-colors" onClick={toggle}>Hide on startup</button>
    </div>
    <p className="text-[16px] text-slate-300">{playable} playable · {saved} saved sets · {next === 0 ? 'Add at least two playable tracks below to try a transition.' : next === 1 ? 'Start with a short set. You can change the order before you play.' : 'Choose a saved set in Prepare to rehearse your first transition.'}</p>
    <nav aria-label="Set workflow" className="grid grid-cols-2 md:grid-cols-4 gap-2">
      {steps.map(([page, title, tip], i) => (
        <button key={page} title={tip} onClick={() => setView(page)}
          className={action + (i === next && playable >= 2 ? ' gold-metal border-transparent text-[#1a1408] shadow-[0_10px_30px_-12px_rgba(201,166,107,0.8)] hover:brightness-110' : ' border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:border-white/[0.16]')}>
          <span className={`block text-[12px] font-semibold tracking-[0.1em] uppercase mb-0.5 ${i === next && playable >= 2 ? 'text-[#16120a]/70' : 'text-slate-500'}`}>Step {i + 1}</span>
          {title}
        </button>
      ))}
    </nav>
    <button className="text-[14px] text-[var(--gold)] hover:brightness-125 transition" onClick={() => setView('settings')}>Using your XDJ-RX? Check controller and audio →</button>
  </section>;
}
