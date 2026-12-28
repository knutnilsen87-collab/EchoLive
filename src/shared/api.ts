import type {
  AnalysisProgress,
  AppSettings,
  CuePoint,
  DjSet,
  DuplicateGroup,
  ExportReport,
  GenerateResult,
  AudioDeviceReport,
  DiskSpace,
  HardwareSnapshot,
  ImportReport,
  LibraryHealth,
  Playlist,
  RuleGroup,
  ScanProgress,
  SetItem,
  SetParams,
  SetStatus,
  SetVersion,
  Track,
  TrackPatch,
  VersionGroup,
  WatchedFolder,
  WaveformData
} from './types';

export interface AppInfo {
  version: string;
  electron: string;
  chrome: string;
  node: string;
  platform: string;
  dataDir: string;
  dataDirIsDefault: boolean;
  dbPath: string;
  ffmpeg: string | null;
  reasonFolderExists: boolean;
  reasonFolder: string;
  isPackaged: boolean;
}

export interface BackupEntry {
  file: string;
  name: string;
  sizeBytes: number;
  createdAt: string;
}

/** Every method maps 1:1 to an IPC channel. The preload exposes only these names. */
export interface EchoLiveApi {
  // app & window
  appInfo(): Promise<AppInfo>;
  getSettings(): Promise<AppSettings>;
  setSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  chooseDataDir(): Promise<{ changed: boolean; dir: string; restartRequired: boolean }>;
  chooseFfmpeg(): Promise<AppSettings>;
  openDataDir(): Promise<void>;
  revealFile(trackId: string): Promise<void>;
  windowControl(action: 'minimize' | 'maximize' | 'close' | 'fullscreen'): Promise<{ maximized: boolean; fullscreen: boolean }>;
  relaunch(): Promise<void>;

  // library
  listTracks(): Promise<Track[]>;
  getTrack(id: string): Promise<Track | null>;
  patchTrack(id: string, patch: TrackPatch): Promise<Track | null>;
  bulkPatch(ids: string[], patch: TrackPatch & { addTags?: string[] }): Promise<void>;
  markPlayed(id: string): Promise<void>;
  addFolderDialog(): Promise<WatchedFolder | null>;
  addFilesDialog(): Promise<number>;
  addPaths(paths: string[]): Promise<{ folders: number; files: number; rejected: number }>;
  addFolderPath(path: string): Promise<WatchedFolder>;
  listFolders(): Promise<WatchedFolder[]>;
  updateFolder(id: string, patch: { watch?: boolean; enabled?: boolean }): Promise<WatchedFolder[]>;
  removeFolder(id: string): Promise<WatchedFolder[]>;
  rescan(folderId: string | null): Promise<void>;
  scanControl(action: 'pause' | 'resume' | 'cancel'): Promise<ScanProgress>;
  scanProgress(): Promise<ScanProgress>;
  /** The first screen is up, so background work may begin. */
  uiReady(): Promise<void>;
  analysisProgress(): Promise<AnalysisProgress>;
  analysisControl(action: 'pause' | 'resume'): Promise<AnalysisProgress>;
  reanalyze(ids: string[]): Promise<void>;
  analysisDetails(id: string): Promise<Array<{ field: string; value: unknown; method: string; version: string; confidence: number | null; createdAt: string }>>;
  waveform(id: string): Promise<WaveformData | null>;
  health(): Promise<LibraryHealth>;
  duplicates(): Promise<DuplicateGroup[]>;
  versionGroups(): Promise<VersionGroup[]>;
  importErrors(): Promise<Array<{ path: string; message: string; createdAt: string }>>;
  relinkDialog(trackId: string): Promise<Track | null>;
  checkFiles(): Promise<LibraryHealth>;
  loadDemo(): Promise<number>;
  removeDemo(): Promise<number>;
  listCues(trackId: string): Promise<CuePoint[]>;
  saveCue(cue: Omit<CuePoint, 'id'> & { id?: string }): Promise<CuePoint>;
  deleteCue(id: string): Promise<void>;

  // playlists
  listPlaylists(): Promise<Playlist[]>;
  createPlaylist(name: string, kind: Playlist['kind'], parentId: string | null, rules: RuleGroup | null): Promise<Playlist>;
  renamePlaylist(id: string, name: string): Promise<void>;
  deletePlaylist(id: string): Promise<void>;
  duplicatePlaylist(id: string): Promise<Playlist | null>;
  setPlaylistTracks(id: string, trackIds: string[]): Promise<void>;
  addToPlaylist(id: string, trackIds: string[]): Promise<void>;
  removeFromPlaylist(id: string, trackIds: string[]): Promise<void>;
  updateSmartRules(id: string, rules: RuleGroup): Promise<void>;

  // sets
  listSets(): Promise<DjSet[]>;
  createSet(name: string): Promise<DjSet>;
  updateSet(id: string, patch: { name?: string; status?: SetStatus }): Promise<void>;
  deleteSet(id: string): Promise<void>;
  saveSetVersion(setId: string, items: SetItem[], params: SetParams | null, estimatedSec: number, label: string): Promise<SetVersion>;
  getSetVersion(versionId: string): Promise<SetVersion | null>;
  listSetVersions(setId: string): Promise<Array<Omit<SetVersion, 'items' | 'params'> & { itemCount: number }>>;
  restoreSetVersion(setId: string, versionId: string): Promise<void>;
  setsUsingProduction(productionId: string): Promise<Array<{ setId: string; setName: string; trackId: string }>>;
  approveConnection(fromId: string, toId: string, transitionJson: string): Promise<void>;
  approvedConnections(): Promise<Array<{ from: string; to: string }>>;

  // autoset
  generateSets(params: SetParams, seed: number, lockedPositions: Array<{ index: number; trackId: string }>): Promise<GenerateResult>;
  suggestReplacements(params: SetParams, seqIds: string[], index: number): Promise<Array<{ id: string; reason: string; score: number }>>;
  nextBest(currentId: string, excludeIds: string[]): Promise<Array<{ kind: 'SAFE' | 'LIFT' | 'WILD'; id: string; reason: string }>>;

  // sessions
  startSession(setVersionId: string | null, mode: string): Promise<string>;
  endSession(id: string): Promise<void>;
  logSessionEvent(id: string, type: string, payload: Record<string, unknown>): Promise<void>;
  listSessions(): Promise<Array<{ id: string; startedAt: string; endedAt: string | null; mode: string; setVersionId: string | null; events: number }>>;
  sessionEvents(id: string): Promise<Array<{ t: string; type: string; payload: Record<string, unknown> }>>;

  // interchange
  importRekordboxXml(): Promise<ImportReport | null>;
  exportSet(versionId: string, format: 'm3u8' | 'json' | 'rekordbox'): Promise<ExportReport | null>;
  importSetJson(): Promise<(ImportReport & { setId: string | null }) | null>;
  exportHistory(): Promise<Array<{ kind: string; path: string; createdAt: string }>>;

  // backup
  createBackup(): Promise<BackupEntry>;
  listBackups(): Promise<BackupEntry[]>;
  restoreBackup(file: string | null): Promise<{ ok: boolean; reason?: string }>;

  // hardware
  scanHardware(): Promise<HardwareSnapshot>;
  scanAudio(): Promise<AudioDeviceReport>;
  diskSpace(): Promise<DiskSpace | null>;
  /** Local permission diagnostics (main-process handler decisions and renderer MIDI attempts). */
  permissionLog(): Promise<PermissionLogLine[]>;
  reportMidiDiagnostic(entry: Record<string, unknown>): Promise<void>;
  /** Hardware profile JSON (validated in the main process). null = none saved yet. */
  getHardwareProfile(id: string): Promise<unknown>;
  saveHardwareProfile(profile: unknown): Promise<unknown>;
  copyText(text: string): Promise<void>;
  saveTextFile(text: string, suggestedName: string): Promise<string | null>;
}

export interface PermissionLogLine {
  t: string;
  source: 'main' | 'renderer';
  phase: string;
  permission?: string;
  origin?: string;
  embeddingOrigin?: string;
  isMainFrame?: boolean;
  webContentsId?: number | null;
  sessionIsDefault?: boolean;
  decision?: 'allow' | 'deny';
  reason?: string;
  detail?: Record<string, unknown>;
}

export const API_METHODS: Array<keyof EchoLiveApi> = [
  'appInfo', 'getSettings', 'setSettings', 'chooseDataDir', 'chooseFfmpeg', 'openDataDir', 'revealFile', 'windowControl', 'relaunch',
  'listTracks', 'getTrack', 'patchTrack', 'bulkPatch', 'markPlayed', 'addFolderDialog', 'addFilesDialog', 'addPaths', 'addFolderPath', 'listFolders',
  'updateFolder', 'removeFolder', 'rescan', 'scanControl', 'scanProgress', 'uiReady', 'analysisProgress', 'analysisControl', 'reanalyze', 'analysisDetails',
  'waveform', 'health', 'duplicates', 'versionGroups', 'importErrors', 'relinkDialog', 'checkFiles', 'loadDemo', 'removeDemo', 'listCues', 'saveCue', 'deleteCue',
  'listPlaylists', 'createPlaylist', 'renamePlaylist', 'deletePlaylist', 'duplicatePlaylist', 'setPlaylistTracks', 'addToPlaylist', 'removeFromPlaylist', 'updateSmartRules',
  'listSets', 'createSet', 'updateSet', 'deleteSet', 'saveSetVersion', 'getSetVersion', 'listSetVersions', 'restoreSetVersion', 'setsUsingProduction', 'approveConnection', 'approvedConnections',
  'generateSets', 'suggestReplacements', 'nextBest',
  'startSession', 'endSession', 'logSessionEvent', 'listSessions', 'sessionEvents',
  'importRekordboxXml', 'exportSet', 'importSetJson', 'exportHistory',
  'createBackup', 'listBackups', 'restoreBackup',
  'scanHardware', 'scanAudio', 'diskSpace', 'permissionLog', 'reportMidiDiagnostic', 'getHardwareProfile', 'saveHardwareProfile', 'copyText', 'saveTextFile'
];

export type MainEvent = 'scan-progress' | 'analysis-progress' | 'library-changed' | 'window-state';

export interface PreloadBridge {
  api: EchoLiveApi;
  on(event: MainEvent, cb: (payload: unknown) => void): () => void;
  pathsForFiles(files: File[]): string[];
}
