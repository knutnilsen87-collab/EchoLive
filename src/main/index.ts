import { app, BrowserWindow, clipboard, dialog, ipcMain, protocol, shell, screen, type IpcMainInvokeEvent } from 'electron';
import { join, resolve as resolvePath, isAbsolute } from 'node:path';
import { createReadStream, existsSync, promises as fs, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { watch, type FSWatcher } from 'chokidar';
import { openDatabase, type Db } from '@core/database/db';
import { Repo } from '@core/database/repo';
import { LibraryScanner } from '@core/library/scanner';
import { hashFile } from '@core/library/hash';
import { isAudioFile, extOf } from '@core/library/naming';
import { aiffToWav } from '@core/analysis/pcm';
import { generateSets, nextBest, suggestReplacements, type Candidate, type EngineOptions } from '@core/autoset/engine';
import { filterByRules } from '@core/smart/rules';
import { createBackup, listBackups, validateBackup } from '@core/backup/backup';
import { exportEchoLiveJson, exportM3U8, exportRekordboxXml, importEchoLiveJson, importRekordboxXml } from '@core/interchange/interchange';
import { createDemoLibrary, removeDemoLibrary } from '@core/demo/demo';
import { API_METHODS, type AppInfo, type EchoLiveApi, type MainEvent } from '@shared/api';
import type { AppSettings, ScanProgress, SetParams, Track } from '@shared/types';
import { dataPaths, readBootstrap, resolveDataDir, writeBootstrap, type DataPaths } from './bootstrap';
import { AnalysisQueue } from './analysis-queue';
import { markStartup, writeStartupLog } from './startup-log';
import { scanHardware } from './hardware';
import { scanAudioDevices } from './audio-devices';
import { installPermissionHandlers, permissionLog, recordPermission } from './permissions';
import { sanitizeProfile } from '@core/midi/mapping';

const REASON_FOLDER = 'F:\\EchoGroove\\EchoAI\\REASONDONE';

protocol.registerSchemesAsPrivileged([
  { scheme: 'echolive-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: false, corsEnabled: true } }
]);

if (process.env.ECHOLIVE_USER_DATA) app.setPath('userData', process.env.ECHOLIVE_USER_DATA);
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win: BrowserWindow | null = null;
let db: Db;
let repo: Repo;
let paths: DataPaths;
let dataDirIsDefault = true;
let scanner: LibraryScanner;
let analysis: AnalysisQueue;
let watcher: FSWatcher | null = null;
const scanQueue: Array<{ folder?: string; files?: string[]; rootId: string | null }> = [];
let hashing = false;

// ------------------------------------------------------------------ settings

const DEFAULT_SETTINGS: Omit<AppSettings, 'dataDir' | 'dataDirIsDefault' | 'ffmpegAvailable'> = {
  ffmpegPath: null,
  analysisConcurrency: 2,
  pauseAnalysisDuringPerform: true,
  theme: 'studio-noir',
  lastView: 'home',
  masterSinkId: '',
  cueSinkId: '',
  reasonFolder: REASON_FOLDER,
  watchEnabled: true,
  density: 'standard',
  cueMode: 'off'
};

function detectFfmpeg(custom: string | null): string | null {
  if (custom && existsSync(custom)) return custom;
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    const first = out.split(/\r?\n/).find((l) => l.trim());
    return first ? first.trim() : null;
  } catch {
    return null;
  }
}
let ffmpegPath: string | null = null;

function settings(): AppSettings {
  const s = { ...DEFAULT_SETTINGS, ...repo.getPref<Partial<AppSettings>>('settings', {}) };
  return { ...s, dataDir: paths.root, dataDirIsDefault, ffmpegAvailable: !!ffmpegPath } as AppSettings;
}

// ------------------------------------------------------------------ events

function send(event: MainEvent, payload: unknown): void {
  if (win && !win.isDestroyed()) win.webContents.send(`echolive-event:${event}`, payload);
}
let libraryChangedTimer: NodeJS.Timeout | null = null;
function libraryChanged(): void {
  if (libraryChangedTimer) return;
  libraryChangedTimer = setTimeout(() => {
    libraryChangedTimer = null;
    send('library-changed', null);
  }, 400);
}

// ------------------------------------------------------------------ services

function ownRoots(): string[] {
  return [settings().reasonFolder].filter(Boolean);
}

async function runScans(): Promise<void> {
  if (scanner.running) return;
  while (scanQueue.length) {
    const job = scanQueue.shift()!;
    await scanner.scan(job, {
      rootId: job.rootId,
      ownProductionRoots: ownRoots(),
      artworkDir: paths.artwork,
      onProgress: (p: ScanProgress) => {
        send('scan-progress', p);
        if (p.processed % 10 === 0) libraryChanged();
      },
      onTrackAdded: (id) => analysis.enqueue(id)
    });
    libraryChanged();
  }
  void runHashing();
}

function enqueueScan(job: { folder?: string; files?: string[]; rootId: string | null }): void {
  scanQueue.push(job);
  void runScans();
}

async function runHashing(): Promise<void> {
  if (hashing) return;
  hashing = true;
  try {
    for (;;) {
      const batch = repo.tracksNeedingHash(20);
      if (!batch.length) break;
      for (const t of batch) {
        try {
          repo.setHash(t.id, await hashFile(t.path));
        } catch {
          repo.setFileStatus(t.id, 'missing');
        }
      }
      libraryChanged();
    }
  } finally {
    hashing = false;
  }
}

/** Marks files missing/offline without ever deleting records. Offline = whole drive/root unreachable. */
async function checkFiles(): Promise<void> {
  const rows = db.prepare('SELECT f.track_id, f.path, f.status, w.path AS root FROM audio_files f LEFT JOIN watched_folders w ON w.id = f.root_id').all() as Array<{
    track_id: string;
    path: string;
    status: string;
    root: string | null;
  }>;
  const rootOnline = new Map<string, boolean>();
  for (const r of rows) {
    const drive = /^[A-Za-z]:\\/.exec(r.path)?.[0] ?? r.root ?? '';
    if (!rootOnline.has(drive)) rootOnline.set(drive, drive ? existsSync(drive) : true);
    const present = existsSync(r.path);
    let status: Track['fileStatus'] = present ? 'ok' : rootOnline.get(drive) ? 'missing' : 'offline';
    if (present && r.status === 'unsupported') status = 'unsupported';
    if (present && r.status === 'corrupt') status = 'corrupt';
    if (status !== r.status) repo.setFileStatus(r.track_id, status);
  }
  libraryChanged();
}

function startWatchers(): void {
  void watcher?.close();
  watcher = null;
  if (!settings().watchEnabled) return;
  const folders = repo.listFolders().filter((f) => f.watch && f.enabled && existsSync(f.path));
  if (!folders.length) return;
  watcher = watch(
    folders.map((f) => f.path),
    { ignoreInitial: true, followSymlinks: false, awaitWriteFinish: { stabilityThreshold: 4000, pollInterval: 500 }, depth: 20 }
  );
  const onFile = (p: string) => {
    if (!isAudioFile(p)) return;
    const root = folders.find((f) => p.toLowerCase().startsWith(f.path.toLowerCase()));
    enqueueScan({ files: [p], rootId: root?.id ?? null });
  };
  watcher.on('add', onFile).on('change', onFile).on('unlink', (p) => {
    const f = repo.findFileByPath(p);
    if (f) {
      repo.setFileStatus(f.trackId, 'missing');
      libraryChanged();
    }
  });
}

function candidates(tracks: Track[]): Candidate[] {
  return tracks
    .filter((t) => t.fileStatus === 'ok' && t.playable)
    .map((t) => ({
      id: t.id,
      title: t.title,
      startSec: t.audioStartSec ?? 0,
      endSec: t.audioEndSec && t.audioEndSec > (t.audioStartSec ?? 0) ? t.audioEndSec : t.durationSec,
      bpm: t.bpm,
      key: t.key,
      energy: t.energy,
      genre: t.genre,
      isOwn: t.isOwnProduction,
      productionId: t.productionId,
      lastPlayedAt: t.lastPlayedAt,
      heard: t.heard,
      favorite: t.favorite,
      rating: t.rating,
      djReady: t.djReady,
      doNotPlay: t.versionRole === 'do_not_play' || t.versionRole === 'archived'
    }));
}

function sourceTracks(params: SetParams): Track[] {
  const all = repo.listTracks();
  const s = params.source;
  const pinned = new Set([...params.mandatoryIds, params.openerId, params.closerId, params.seedTrackId].filter(Boolean) as string[]);
  let pool: Track[];
  switch (s.kind) {
    case 'favorites':
      pool = all.filter((t) => t.favorite);
      break;
    case 'mine':
      pool = all.filter((t) => t.isOwnProduction);
      break;
    case 'recent':
      pool = all.filter((t) => Date.now() - Date.parse(t.dateAdded) < 30 * 86_400_000);
      break;
    case 'selection':
      pool = all.filter((t) => s.trackIds?.includes(t.id));
      break;
    case 'folder':
      pool = all.filter((t) => t.rootId === s.folderId);
      break;
    case 'playlist': {
      const pl = repo.listPlaylists().find((p) => p.id === s.playlistId);
      pool = !pl ? [] : pl.kind === 'smart' && pl.rules ? filterByRules(all, pl.rules) : all.filter((t) => pl.trackIds.includes(t.id));
      break;
    }
    default:
      pool = all.filter((t) => !t.isDemo || all.every((x) => x.isDemo));
  }
  // Required tracks are always available to the engine even when outside the chosen source.
  const ids = new Set(pool.map((t) => t.id));
  return [...pool, ...all.filter((t) => pinned.has(t.id) && !ids.has(t.id))];
}

function engineOptions(params: SetParams, seed: number): EngineOptions {
  return {
    mode: params.mode,
    targetSec: params.targetMinutes * 60,
    bpmMin: params.bpmMin,
    bpmMax: params.bpmMax,
    bpmPreferred: params.bpmPreferred,
    genre: params.genre,
    startEnergy: params.startEnergy,
    peakEnergy: params.peakEnergy,
    endEnergy: params.endEnergy,
    transitionSec: params.transitionSec,
    transitionTemplate: params.transitionTemplate,
    ownPercent: params.ownPercent,
    excludeRecentDays: params.excludeRecentDays,
    seed,
    seedTrackId: params.seedTrackId,
    approved: new Set(repo.approvedConnections().map((c) => `${c.from}>${c.to}`)),
    nowMs: Date.now(),
    alternatives: 3
  };
}

// ------------------------------------------------------------------ validation helpers

function str(v: unknown, name: string, max = 4096): string {
  if (typeof v !== 'string' || v.length > max) throw new Error(`Invalid ${name}`);
  return v;
}
function strArr(v: unknown, name: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) throw new Error(`Invalid ${name}`);
  return v as string[];
}
function absPath(v: unknown): string {
  const p = str(v, 'path');
  if (!isAbsolute(p)) throw new Error('Path must be absolute');
  return resolvePath(p);
}

async function addFolder(path: string) {
  const p = absPath(path);
  const st = await fs.stat(p);
  if (!st.isDirectory()) throw new Error('Not a folder');
  const folder = repo.addFolder(p, p.toLowerCase().startsWith(settings().reasonFolder.toLowerCase()));
  enqueueScan({ folder: p, rootId: folder.id });
  startWatchers();
  return folder;
}

// ------------------------------------------------------------------ API implementation

const handlers: EchoLiveApi = {
  async appInfo(): Promise<AppInfo> {
    return {
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      platform: `${process.platform} ${process.arch}`,
      dataDir: paths.root,
      dataDirIsDefault,
      dbPath: paths.db,
      ffmpeg: ffmpegPath,
      reasonFolderExists: existsSync(settings().reasonFolder),
      reasonFolder: settings().reasonFolder,
      isPackaged: app.isPackaged
    };
  },
  async getSettings() {
    return settings();
  },
  async setSettings(patch) {
    const current = repo.getPref<Partial<AppSettings>>('settings', {});
    const allowed: Array<keyof AppSettings> = ['analysisConcurrency', 'pauseAnalysisDuringPerform', 'theme', 'lastView', 'masterSinkId', 'cueSinkId', 'reasonFolder', 'watchEnabled', 'ffmpegPath', 'density', 'cueMode'];
    const next = { ...current };
    for (const k of allowed) if (k in patch) (next as Record<string, unknown>)[k] = (patch as Record<string, unknown>)[k];
    if (next.density && !['compact', 'standard', 'comfortable', 'performance'].includes(next.density)) next.density = 'standard';
    if (next.cueMode && !['off', 'separate-device', 'channel-pair'].includes(next.cueMode)) next.cueMode = 'off';
    repo.setPref('settings', next);
    if ('analysisConcurrency' in patch) analysis.setConcurrency(Number(patch.analysisConcurrency) || 2);
    if ('ffmpegPath' in patch) ffmpegPath = detectFfmpeg(next.ffmpegPath ?? null);
    if ('watchEnabled' in patch) startWatchers();
    return settings();
  },
  async chooseDataDir() {
    const r = await dialog.showOpenDialog(win!, { title: 'Choose EchoLive data folder', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { changed: false, dir: paths.root, restartRequired: false };
    const b = readBootstrap();
    b.dataDir = r.filePaths[0];
    writeBootstrap(b);
    return { changed: true, dir: r.filePaths[0], restartRequired: true };
  },
  async chooseFfmpeg() {
    const r = await dialog.showOpenDialog(win!, { title: 'Locate ffmpeg.exe', properties: ['openFile'], filters: [{ name: 'ffmpeg', extensions: ['exe'] }] });
    if (!r.canceled && r.filePaths[0]) return handlers.setSettings({ ffmpegPath: r.filePaths[0] });
    return settings();
  },
  async openDataDir() {
    await shell.openPath(paths.root);
  },
  async revealFile(trackId) {
    const p = repo.trackPath(str(trackId, 'id'));
    if (p && existsSync(p)) shell.showItemInFolder(p);
  },
  async windowControl(action) {
    if (!win) return { maximized: false, fullscreen: false };
    if (action === 'minimize') win.minimize();
    if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    }
    if (action === 'close') win.close();
    if (action === 'fullscreen') win.setFullScreen(!win.isFullScreen());
    return { maximized: win.isMaximized(), fullscreen: win.isFullScreen() };
  },
  async relaunch() {
    app.relaunch();
    app.exit(0);
  },

  async listTracks() {
    return repo.listTracks();
  },
  async getTrack(id) {
    return repo.getTrack(str(id, 'id'));
  },
  async patchTrack(id, patch) {
    const t = repo.patchTrack(str(id, 'id'), patch ?? {});
    if (patch?.genre !== undefined) analysis.enqueueMissingGenres();
    libraryChanged();
    return t;
  },
  async bulkPatch(ids, patch) {
    repo.bulkPatch(strArr(ids, 'ids'), patch ?? {});
    if (patch?.genre !== undefined) analysis.enqueueMissingGenres();
    libraryChanged();
  },
  async markPlayed(id) {
    repo.markPlayed(str(id, 'id'));
  },
  async addFolderDialog() {
    const r = await dialog.showOpenDialog(win!, { title: 'Add music folder', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return addFolder(r.filePaths[0]);
  },
  async addFilesDialog() {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Add audio files',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Audio', extensions: ['wav', 'mp3', 'flac', 'aiff', 'aif', 'm4a', 'aac', 'ogg', 'opus'] }]
    });
    if (r.canceled) return 0;
    const files = r.filePaths.filter(isAudioFile);
    if (files.length) enqueueScan({ files, rootId: null });
    return files.length;
  },
  async addPaths(list) {
    let folders = 0;
    let files = 0;
    let rejected = 0;
    const fileList: string[] = [];
    for (const raw of strArr(list, 'paths')) {
      try {
        const p = absPath(raw);
        const st = await fs.stat(p);
        if (st.isDirectory()) {
          await addFolder(p);
          folders++;
        } else if (st.isFile() && isAudioFile(p)) {
          fileList.push(p);
          files++;
        } else rejected++;
      } catch {
        rejected++;
      }
    }
    if (fileList.length) enqueueScan({ files: fileList, rootId: null });
    return { folders, files, rejected };
  },
  async addFolderPath(p) {
    return addFolder(p);
  },
  async listFolders() {
    return repo.listFolders().map((f) => ({ ...f, online: existsSync(f.path) }));
  },
  async updateFolder(id, patch) {
    repo.updateFolder(str(id, 'id'), patch ?? {});
    startWatchers();
    return handlers.listFolders();
  },
  async removeFolder(id) {
    repo.removeFolder(str(id, 'id'));
    startWatchers();
    libraryChanged();
    return handlers.listFolders();
  },
  async rescan(folderId) {
    const folders = repo.listFolders().filter((f) => (folderId ? f.id === folderId : f.enabled));
    for (const f of folders) if (existsSync(f.path)) enqueueScan({ folder: f.path, rootId: f.id });
    await checkFiles();
  },
  async scanControl(action) {
    if (action === 'pause') scanner.pause();
    if (action === 'resume') scanner.resume();
    if (action === 'cancel') {
      scanQueue.length = 0;
      scanner.cancel();
    }
    return scanner.progress;
  },
  async scanProgress() {
    return scanner.progress;
  },
  async uiReady() {
    startBackgroundWork('ui-ready');
  },
  async analysisProgress() {
    return analysis.progress();
  },
  async analysisControl(action) {
    analysis.setPaused(action === 'pause');
    return analysis.progress();
  },
  async reanalyze(ids) {
    for (const id of strArr(ids, 'ids')) {
      repo.setAnalysisState(id, 'pending');
      analysis.enqueue(id, true);
    }
    libraryChanged();
  },
  async analysisDetails(id) {
    return repo.analysisDetails(str(id, 'id'));
  },
  async waveform(id) {
    return repo.getWaveform(str(id, 'id'));
  },
  async health() {
    return repo.health();
  },
  async duplicates() {
    return repo.duplicateGroups();
  },
  async versionGroups() {
    return repo.versionGroups();
  },
  async importErrors() {
    return repo.importErrors();
  },
  async relinkDialog(trackId) {
    const t = repo.getTrack(str(trackId, 'id'));
    if (!t) return null;
    const r = await dialog.showOpenDialog(win!, { title: `Locate "${t.title}"`, properties: ['openFile'], filters: [{ name: 'Audio', extensions: [t.format || '*'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const st = statSync(r.filePaths[0]);
    repo.relinkFile(t.id, r.filePaths[0], st.size, st.mtimeMs);
    db.prepare('UPDATE audio_files SET hash = NULL WHERE track_id = ?').run(t.id);
    void runHashing();
    libraryChanged();
    return repo.getTrack(t.id);
  },
  async checkFiles() {
    await checkFiles();
    return repo.health();
  },
  async loadDemo() {
    const ids = await createDemoLibrary(repo, paths.root);
    ids.forEach((id) => analysis.enqueue(id, true));
    libraryChanged();
    return ids.length;
  },
  async removeDemo() {
    const n = await removeDemoLibrary(repo, paths.root);
    libraryChanged();
    return n;
  },
  async listCues(trackId) {
    return repo.listCues(str(trackId, 'id'));
  },
  async saveCue(cue) {
    return repo.saveCue(cue);
  },
  async deleteCue(id) {
    repo.deleteCue(str(id, 'id'));
  },

  async listPlaylists() {
    return repo.listPlaylists();
  },
  async createPlaylist(name, kind, parentId, rules) {
    if (!['playlist', 'folder', 'smart'].includes(kind)) throw new Error('Invalid kind');
    return repo.createPlaylist(str(name, 'name', 200).trim() || 'Untitled', kind, parentId ?? null, rules ?? null);
  },
  async renamePlaylist(id, name) {
    repo.renamePlaylist(str(id, 'id'), str(name, 'name', 200));
  },
  async deletePlaylist(id) {
    repo.deletePlaylist(str(id, 'id'));
  },
  async duplicatePlaylist(id) {
    return repo.duplicatePlaylist(str(id, 'id'));
  },
  async setPlaylistTracks(id, ids) {
    repo.setPlaylistTracks(str(id, 'id'), strArr(ids, 'ids'));
  },
  async addToPlaylist(id, ids) {
    repo.addToPlaylist(str(id, 'id'), strArr(ids, 'ids'));
  },
  async removeFromPlaylist(id, ids) {
    repo.removeFromPlaylist(str(id, 'id'), strArr(ids, 'ids'));
  },
  async updateSmartRules(id, rules) {
    repo.updateSmartRules(str(id, 'id'), rules);
  },

  async listSets() {
    return repo.listSets();
  },
  async createSet(name) {
    return repo.createSet(str(name, 'name', 200).trim() || 'Untitled set');
  },
  async updateSet(id, patch) {
    repo.updateSet(str(id, 'id'), patch ?? {});
  },
  async deleteSet(id) {
    repo.deleteSet(str(id, 'id'));
  },
  async saveSetVersion(setId, items, params, estimatedSec, label) {
    if (!Array.isArray(items)) throw new Error('Invalid items');
    return repo.saveSetVersion(str(setId, 'id'), items, params ?? null, Number(estimatedSec) || 0, typeof label === 'string' ? label : '');
  },
  async getSetVersion(id) {
    return repo.getSetVersion(str(id, 'id'));
  },
  async listSetVersions(setId) {
    return repo.listSetVersions(str(setId, 'id'));
  },
  async restoreSetVersion(setId, versionId) {
    repo.restoreSetVersion(str(setId, 'id'), str(versionId, 'id'));
  },
  async setsUsingProduction(pid) {
    return repo.setsUsingProduction(str(pid, 'id'));
  },
  async approveConnection(from, to, json) {
    repo.approveConnection(str(from, 'id'), str(to, 'id'), str(json, 'json', 20000));
  },
  async approvedConnections() {
    return repo.approvedConnections();
  },

  async generateSets(params, seed, lockedPositions) {
    const tracks = sourceTracks(params);
    return generateSets(
      candidates(tracks),
      { mandatoryIds: params.mandatoryIds, excludedIds: params.excludedIds, openerId: params.openerId, closerId: params.closerId, lockedPositions: lockedPositions ?? [] },
      engineOptions(params, Number(seed) || randomInt(1, 1_000_000))
    );
  },
  async suggestReplacements(params, seqIds, index) {
    return suggestReplacements(candidates(repo.listTracks()), strArr(seqIds, 'ids'), Number(index), engineOptions(params, 1));
  },
  async nextBest(currentId, excludeIds) {
    const params = { mode: 'smooth', targetMinutes: 60, bpmMin: null, bpmMax: null, bpmPreferred: null, genre: '', startEnergy: 5, peakEnergy: 8, endEnergy: 6, transitionSec: 30, transitionTemplate: 'smooth_blend', ownPercent: 0, excludeRecentDays: 0, source: { kind: 'library' }, mandatoryIds: [], excludedIds: [], openerId: null, closerId: null, seedTrackId: null } as SetParams;
    return nextBest(candidates(repo.listTracks()), str(currentId, 'id'), strArr(excludeIds, 'ids'), engineOptions(params, 1));
  },

  async startSession(versionId, mode) {
    return repo.startSession(versionId ?? null, str(mode, 'mode', 40));
  },
  async endSession(id) {
    repo.endSession(str(id, 'id'));
  },
  async logSessionEvent(id, type, payload) {
    repo.logSessionEvent(str(id, 'id'), str(type, 'type', 80), payload ?? {});
  },
  async listSessions() {
    return repo.listSessions();
  },
  async sessionEvents(id) {
    return repo.sessionEvents(str(id, 'id'));
  },

  async importRekordboxXml() {
    const r = await dialog.showOpenDialog(win!, { title: 'Import rekordbox XML', properties: ['openFile'], filters: [{ name: 'rekordbox XML', extensions: ['xml'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const report = await importRekordboxXml(repo, r.filePaths[0], { artworkDir: paths.artwork, ownProductionRoots: ownRoots() });
    analysis.enqueuePending();
    analysis.enqueueMissingGenres();
    void runHashing();
    libraryChanged();
    return report;
  },
  async exportSet(versionId, format) {
    const v = repo.getSetVersion(str(versionId, 'id'));
    if (!v) throw new Error('Set version not found');
    const set = repo.listSets().find((s) => s.id === v.setId)!;
    const ext = format === 'm3u8' ? 'm3u8' : format === 'json' ? 'echolive.json' : 'xml';
    const safe = set.name.replace(/[^\p{L}\p{N} _-]+/gu, '_').trim() || 'set';
    const r = await dialog.showSaveDialog(win!, { title: 'Export set', defaultPath: join(paths.exports, `${safe} v${v.versionNo}.${ext}`) });
    if (r.canceled || !r.filePath) return null;
    const report =
      format === 'm3u8'
        ? await exportM3U8(repo, v, r.filePath)
        : format === 'json'
          ? await exportEchoLiveJson(repo, v, set.name, r.filePath)
          : await exportRekordboxXml(repo, v, set.name, r.filePath);
    repo.recordExport(report.kind, report.path, report);
    return report;
  },
  async importSetJson() {
    const r = await dialog.showOpenDialog(win!, { title: 'Import EchoLive set', properties: ['openFile'], filters: [{ name: 'EchoLive set', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return importEchoLiveJson(repo, r.filePaths[0]);
  },
  async exportHistory() {
    return repo.exportHistory();
  },

  async createBackup() {
    return createBackup(db, paths.backups, 'manual');
  },
  async listBackups() {
    return listBackups(paths.backups);
  },
  async restoreBackup(file) {
    let target = file;
    if (!target) {
      const r = await dialog.showOpenDialog(win!, { title: 'Restore backup', defaultPath: paths.backups, properties: ['openFile'], filters: [{ name: 'EchoLive backup', extensions: ['sqlite'] }] });
      if (r.canceled || !r.filePaths[0]) return { ok: false, reason: 'Cancelled' };
      target = r.filePaths[0];
    }
    const v = validateBackup(absPath(target));
    if (!v.ok) return { ok: false, reason: v.reason };
    // Safety copy of the current database before replacing it.
    await createBackup(db, paths.backups, 'pre-restore');
    await analysis.dispose();
    db.close();
    for (const suffix of ['-wal', '-shm']) await fs.rm(paths.db + suffix, { force: true });
    await fs.copyFile(target, paths.db);
    app.relaunch();
    app.exit(0);
    return { ok: true };
  },

  async scanHardware() {
    return scanHardware();
  },
  async scanAudio() {
    return scanAudioDevices();
  },
  async diskSpace() {
    try {
      const st = await fs.statfs(paths.root);
      return { path: paths.root, freeBytes: st.bavail * st.bsize, totalBytes: st.blocks * st.bsize };
    } catch {
      return null;
    }
  },
  async permissionLog() {
    return permissionLog();
  },
  async reportMidiDiagnostic(entry) {
    const e = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const detail: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(e).slice(0, 30)) if (['string', 'number', 'boolean'].includes(typeof v) || v === null) detail[k] = typeof v === 'string' ? v.slice(0, 500) : v;
    recordPermission({ source: 'renderer', phase: typeof e.phase === 'string' ? e.phase.slice(0, 40) : 'midi', detail });
  },
  async getHardwareProfile(id) {
    const raw = repo.getPref<unknown>(`hardware-profile:${str(id, 'id', 64)}`, null);
    if (!raw) return null;
    try {
      return sanitizeProfile(raw);
    } catch {
      return null;
    }
  },
  async saveHardwareProfile(profile) {
    const clean = sanitizeProfile(profile);
    repo.setPref(`hardware-profile:${clean.id}`, clean);
    return clean;
  },
  async copyText(text) {
    clipboard.writeText(str(text, 'text', 2_000_000));
  },
  async saveTextFile(text, suggestedName) {
    const name = str(suggestedName, 'name', 120).replace(/[^\p{L}\p{N} ._-]+/gu, '_');
    const r = await dialog.showSaveDialog(win!, { title: 'Save diagnostic report', defaultPath: join(paths.logs, name) });
    if (r.canceled || !r.filePath) return null;
    await fs.writeFile(r.filePath, str(text, 'text', 20_000_000), 'utf8');
    return r.filePath;
  }
};

function registerIpc(): void {
  for (const m of API_METHODS) {
    ipcMain.handle(`echolive:${m}`, async (e: IpcMainInvokeEvent, ...args: unknown[]) => {
      // Only our own window may call the API.
      if (!win || e.sender.id !== win.webContents.id) throw new Error('Unauthorized sender');
      const fn = handlers[m] as (...a: unknown[]) => Promise<unknown>;
      return fn(...args);
    });
  }
}

// ------------------------------------------------------------------ media protocol

function registerMediaProtocol(): void {
  protocol.handle('echolive-media', async (request) => {
    const url = new URL(request.url);
    const id = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    if (url.hostname === 'art') {
      const p = join(paths.artwork, `${id.replace(/[^a-z0-9-]/gi, '')}.img`);
      if (!existsSync(p)) return new Response(null, { status: 404 });
      return new Response(Readable.toWeb(createReadStream(p)) as ReadableStream, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=3600' } });
    }
    if (url.hostname !== 'track') return new Response(null, { status: 404 });
    const path = repo.trackPath(id);
    if (!path || !existsSync(path)) return new Response('File not available', { status: 404 });
    const ext = extOf(path);
    if (ext === 'aif' || ext === 'aiff') {
      try {
        const wav = await aiffToWav(path);
        return new Response(new Uint8Array(wav), { headers: { 'Content-Type': 'audio/wav', 'Content-Length': String(wav.length) } });
      } catch (err) {
        return new Response((err as Error).message, { status: 415 });
      }
    }
    const size = statSync(path).size;
    const mime: Record<string, string> = { wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg' };
    const type = mime[ext] ?? 'application/octet-stream';
    const range = request.headers.get('range');
    const m = range ? /bytes=(\d*)-(\d*)/.exec(range) : null;
    if (m) {
      const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      return new Response(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, {
        status: 206,
        headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' }
      });
    }
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
  });
}

// ------------------------------------------------------------------ window

function createWindow(): void {
  const b = readBootstrap();
  const area = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.min(Math.max(1100, b.window.width), area.width);
  const height = Math.min(Math.max(680, b.window.height), area.height);
  win = new BrowserWindow({
    width,
    height,
    x: b.window.x,
    y: b.window.y,
    minWidth: 1100,
    minHeight: 660,
    show: false,
    backgroundColor: '#050505',
    title: 'EchoLive',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#070A0F', symbolColor: '#CBD5E1', height: 47 },
    icon: join(app.getAppPath(), 'assets', 'icon.png'),
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false // keep audio scheduling steady when the window is in the background
    }
  });
  if (b.window.maximized) win.maximize();
  win.once('ready-to-show', () => {
    markStartup('window-shown');
    win?.show();
  });
  const saveBounds = () => {
    if (!win || win.isDestroyed() || win.isMinimized() || win.isFullScreen()) return;
    const cur = readBootstrap();
    const maximized = win.isMaximized();
    cur.window = maximized ? { ...cur.window, maximized } : { ...win.getBounds(), maximized };
    writeBootstrap(cur);
  };
  let t: NodeJS.Timeout | null = null;
  const debounced = () => {
    if (t) clearTimeout(t);
    t = setTimeout(saveBounds, 500);
  };
  win.on('resize', debounced);
  win.on('move', debounced);
  win.on('close', saveBounds);
  const sendState = () => send('window-state', { maximized: win?.isMaximized(), fullscreen: win?.isFullScreen() });
  win.on('maximize', sendState).on('unmaximize', sendState).on('enter-full-screen', sendState).on('leave-full-screen', sendState);

  // Never navigate away or open new windows from the renderer.
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost') && !url.startsWith('file:')) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  const rendererIndex = join(import.meta.dirname, '../renderer/index.html');
  const devUrl = !app.isPackaged && process.env.ELECTRON_RENDERER_URL ? process.env.ELECTRON_RENDERER_URL : null;
  installPermissionHandlers(win, { rendererIndexPath: rendererIndex, devUrl, logsDir: paths.logs });
  // Local crash diagnostics: a crashed renderer is recorded with Chromium's reason and exit code.
  win.webContents.on('render-process-gone', (_e, d) => recordPermission({ source: 'main', phase: 'render-process-gone', detail: { reason: d.reason, exitCode: d.exitCode } }));

  if (devUrl) void win.loadURL(devUrl);
  else void win.loadFile(rendererIndex);
}

// ------------------------------------------------------------------ startup

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

/** How long after the first screen genre listening may begin; it reads a 92 MB model and is never urgent. */
const GENRE_DELAY_MS = 20_000;
let backgroundStarted = false;

/** Resume interrupted work, verify files and watch folders. Waits for the first screen: it all shares one disk. */
function startBackgroundWork(reason: 'ui-ready' | 'timeout'): void {
  if (backgroundStarted || !db.isOpen) return;
  backgroundStarted = true;
  markStartup(reason);
  writeStartupLog(paths.logs, app.getVersion());
  analysis.start();
  void checkFiles();
  void runHashing();
  startWatchers();
  setTimeout(() => {
    if (db.isOpen) analysis.enqueueMissingGenres();
  }, GENRE_DELAY_MS);
}

app.whenReady().then(async () => {
  markStartup('electron-ready');
  const resolved = resolveDataDir();
  dataDirIsDefault = resolved.isDefault;
  paths = dataPaths(resolved.dir);
  db = openDatabase(paths.db);
  repo = new Repo(db);
  markStartup('database-open');
  ffmpegPath = detectFfmpeg(settings().ffmpegPath);
  markStartup('ffmpeg-checked');
  scanner = new LibraryScanner(repo);
  analysis = new AnalysisQueue(
    repo,
    join(import.meta.dirname, 'analysis-worker.js'),
    join(import.meta.dirname, '../../assets/genre').replace('app.asar', 'app.asar.unpacked'),
    () => ffmpegPath,
    settings().analysisConcurrency,
    (p) => send('analysis-progress', p),
    () => libraryChanged()
  );
  registerMediaProtocol();
  registerIpc();
  createWindow();
  db.prepare("UPDATE tracks SET analysis_state = 'pending' WHERE analysis_state = 'running'").run();
  analysis.enqueuePending();
  // If the first screen never reports in, background work starts anyway.
  setTimeout(() => startBackgroundWork('timeout'), 120_000);
});

app.on('window-all-closed', () => {
  void watcher?.close();
  void analysis?.dispose();
  try {
    db?.close();
  } catch {
    /* already closed */
  }
  app.quit();
});
