import { create } from 'zustand';
import type { AnalysisProgress, AppSettings, DjSet, LibraryHealth, Playlist, ScanProgress, SetItem, SetParams, SetVersion, Track, WatchedFolder } from '@shared/types';
import type { AppInfo } from '@shared/api';

export const api = window.echolive.api;

export type View = 'home' | 'library' | 'autoset' | 'prepare' | 'perform' | 'intel' | 'settings';
export type AssistLevel = 'MANUAL' | 'GUIDE' | 'ASSIST';

export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

export const DEFAULT_PARAMS: SetParams = {
  mode: 'peak',
  targetMinutes: 60,
  bpmMin: null,
  bpmMax: null,
  bpmPreferred: null,
  genre: '',
  startEnergy: 4,
  peakEnergy: 8,
  endEnergy: 6,
  transitionSec: 30,
  transitionTemplate: 'smooth_blend',
  ownPercent: 50,
  excludeRecentDays: 0,
  source: { kind: 'library' },
  mandatoryIds: [],
  excludedIds: [],
  openerId: null,
  closerId: null,
  seedTrackId: null
};

/** Working copy of the set being prepared (before / after saving). */
export interface WorkingSet {
  setId: string | null;
  versionId: string | null;
  name: string;
  items: SetItem[];
  params: SetParams;
  dirty: boolean;
}

interface State {
  ready: boolean;
  info: AppInfo | null;
  settings: AppSettings | null;
  tracks: Track[];
  byId: Map<string, Track>;
  playlists: Playlist[];
  folders: WatchedFolder[];
  sets: DjSet[];
  health: LibraryHealth | null;
  scan: ScanProgress | null;
  analysis: AnalysisProgress | null;
  view: View;
  artistMode: boolean;
  assist: AssistLevel;
  toasts: Toast[];
  selectedTrackId: string | null;
  selection: string[];
  params: SetParams;
  working: WorkingSet | null;
  loadedVersion: SetVersion | null; // set opened in Perform
  sessionId: string | null;
  searchOpen: boolean;
  matrixOpen: boolean;

  boot(): Promise<void>;
  refreshLibrary(): Promise<void>;
  refreshMeta(): Promise<void>;
  setView(v: View): void;
  toast(kind: Toast['kind'], text: string): void;
  dismiss(id: number): void;
  selectTrack(id: string | null): void;
  setSelection(ids: string[]): void;
  setParams(p: Partial<SetParams>): void;
  setWorking(w: WorkingSet | null): void;
  patchWorking(p: Partial<WorkingSet>): void;
  set<K extends keyof State>(k: K, v: State[K]): void;
}

/** New users start with help on; after that EchoLive remembers the choice. */
const ASSIST_KEY = 'echolive.assist';
function savedAssist(): AssistLevel {
  try {
    const v = localStorage.getItem(ASSIST_KEY);
    return v === 'MANUAL' || v === 'GUIDE' ? v : 'ASSIST';
  } catch {
    return 'ASSIST'; // no storage (tests)
  }
}

let toastSeq = 0;

export const useStore = create<State>((set, get) => ({
  ready: false,
  info: null,
  settings: null,
  tracks: [],
  byId: new Map(),
  playlists: [],
  folders: [],
  sets: [],
  health: null,
  scan: null,
  analysis: null,
  view: 'home',
  artistMode: false,
  assist: savedAssist(),
  toasts: [],
  selectedTrackId: null,
  selection: [],
  params: (() => {
    try {
      return { ...DEFAULT_PARAMS, ...JSON.parse(localStorage.getItem('echolive.params') ?? '{}'), mandatoryIds: [], excludedIds: [], openerId: null, closerId: null, seedTrackId: null };
    } catch {
      return DEFAULT_PARAMS;
    }
  })(),
  working: null,
  loadedVersion: null,
  sessionId: null,
  searchOpen: false,
  matrixOpen: false,

  async boot() {
    const [info, settings] = await Promise.all([api.appInfo(), api.getSettings()]);
    set({ info, settings });
    await get().refreshLibrary();
    await get().refreshMeta();
    const [scan, analysis] = await Promise.all([api.scanProgress(), api.analysisProgress()]);
    const tracks = get().tracks;
    // Silent onboarding: empty library starts at Home; otherwise the last used view.
    const last = (settings.lastView as View) || 'home';
    set({ scan, analysis, ready: true, view: tracks.length ? (last === 'settings' ? 'home' : last) : 'home' });
    // After the paint, so the first screen never competes with analysis for the disk and CPU.
    requestAnimationFrame(() => setTimeout(() => void api.uiReady(), 0));
    window.echolive.on('scan-progress', (p) => set({ scan: p as ScanProgress }));
    window.echolive.on('analysis-progress', (p) => set({ analysis: p as AnalysisProgress }));
    window.echolive.on('library-changed', () => {
      void get().refreshLibrary();
      void get().refreshMeta();
    });
  },
  async refreshLibrary() {
    const tracks = await api.listTracks();
    set({ tracks, byId: new Map(tracks.map((t) => [t.id, t])) });
  },
  async refreshMeta() {
    const [playlists, folders, sets, health] = await Promise.all([api.listPlaylists(), api.listFolders(), api.listSets(), api.health()]);
    set({ playlists, folders, sets, health });
  },
  setView(v) {
    set({ view: v, artistMode: false });
    void api.setSettings({ lastView: v });
  },
  toast(kind, text) {
    const id = ++toastSeq;
    set({ toasts: [...get().toasts.slice(-3), { id, kind, text }] });
    window.setTimeout(() => get().dismiss(id), kind === 'error' ? 9000 : 5000);
  },
  dismiss(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
  selectTrack(id) {
    set({ selectedTrackId: id });
  },
  setSelection(ids) {
    set({ selection: ids });
  },
  setParams(p) {
    const params = { ...get().params, ...p };
    const { mandatoryIds: _m, excludedIds: _e, openerId: _o, closerId: _c, seedTrackId: _s, ...persist } = params;
    void _m;
    void _e;
    void _o;
    void _c;
    void _s;
    localStorage.setItem('echolive.params', JSON.stringify(persist));
    set({ params });
  },
  setWorking(w) {
    set({ working: w });
  },
  patchWorking(p) {
    const w = get().working;
    if (w) set({ working: { ...w, ...p } });
  },
  set(k, v) {
    set({ [k]: v } as Partial<State>);
  }
}));

useStore.subscribe((s, prev) => {
  if (s.assist !== prev.assist) localStorage.setItem(ASSIST_KEY, s.assist);
});

export function errText(err: unknown): string {
  const m = (err as Error)?.message ?? String(err);
  return m.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
