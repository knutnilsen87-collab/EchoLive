// Shared domain types for EchoLive. Used by main, preload, renderer and core.

export type ValueSource = 'unknown' | 'imported' | 'estimated' | 'analyzed' | 'confirmed' | 'manual';

export type FileStatus = 'ok' | 'missing' | 'offline' | 'relocated' | 'unsupported' | 'corrupt' | 'unavailable';

export type VersionRole =
  | 'none'
  | 'preferred_dj'
  | 'current_master'
  | 'release'
  | 'extended'
  | 'archived'
  | 'wip'
  | 'do_not_play';

export type AnalysisState = 'pending' | 'running' | 'done' | 'error' | 'unsupported';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  genreSource: ValueSource; // 'estimated' = guessed from the sound
  genreConfidence: number | null;
  genreAlternative: string | null; // second suggestion for a guessed genre
  comment: string;
  bpm: number | null;
  bpmSource: ValueSource;
  bpmConfidence: number | null;
  key: string | null; // Camelot notation, e.g. "8A"
  keySource: ValueSource;
  keyConfidence: number | null;
  durationSec: number;
  energy: number | null; // 0..10, measured estimate or manual
  energySource: ValueSource;
  rating: number; // 0..5
  favorite: boolean;
  djReady: boolean;
  isOwnProduction: boolean;
  notes: string;
  productionId: string | null;
  versionLabel: string | null; // parsed from filename, e.g. "v2", "Extended"
  versionRole: VersionRole;
  heard: boolean;
  playCount: number;
  lastPlayedAt: string | null;
  dateAdded: string;
  isDemo: boolean;
  analysisState: AnalysisState;
  analysisError: string | null;
  // file
  fileId: string;
  path: string;
  fileName: string;
  format: string; // extension, lower case
  codec: string | null;
  sizeBytes: number;
  mtimeMs: number;
  sampleRate: number | null;
  bitDepth: number | null;
  channels: number | null;
  bitrate: number | null;
  hash: string | null;
  hasArtwork: boolean;
  fileStatus: FileStatus;
  playable: boolean; // decodable by the playback engine
  rootId: string | null;
  // analysis extras (null = unknown)
  peakDb: number | null;
  rmsDb: number | null;
  audioStartSec: number | null;
  audioEndSec: number | null;
  firstBeatSec: number | null;
  tags: string[];
}

export interface TrackPatch {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  comment?: string;
  bpm?: number | null;
  key?: string | null;
  energy?: number | null;
  rating?: number;
  favorite?: boolean;
  djReady?: boolean;
  isOwnProduction?: boolean;
  notes?: string;
  versionRole?: VersionRole;
  heard?: boolean;
  tags?: string[];
}

export interface WatchedFolder {
  id: string;
  path: string;
  enabled: boolean;
  watch: boolean;
  addedAt: string;
  lastScanAt: string | null;
  online: boolean;
  trackCount: number;
}

export interface ScanProgress {
  state: 'idle' | 'scanning' | 'paused' | 'cancelled' | 'done' | 'error';
  folderPath: string | null;
  discovered: number;
  processed: number;
  added: number;
  updated: number;
  skipped: number;
  unstable: number;
  errors: number;
  currentFile: string | null;
  message: string | null;
}

export interface AnalysisProgress {
  queued: number;
  running: number;
  done: number;
  failed: number;
  currentTrackId: string | null;
  paused: boolean;
}

// ---------- Smart collections ----------

export type RuleField =
  | 'title'
  | 'artist'
  | 'genre'
  | 'album'
  | 'bpm'
  | 'key'
  | 'energy'
  | 'rating'
  | 'favorite'
  | 'djReady'
  | 'isOwnProduction'
  | 'heard'
  | 'durationSec'
  | 'format'
  | 'tag'
  | 'dateAddedDays'
  | 'lastPlayedDays'
  | 'analysisState'
  | 'fileStatus'
  | 'versionRole';

export type RuleOp = 'contains' | 'not_contains' | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'is_true' | 'is_false' | 'is_unknown' | 'is_known';

export interface Rule {
  field: RuleField;
  op: RuleOp;
  value?: string | number | boolean | null;
  value2?: number | null;
}

export interface RuleGroup {
  match: 'all' | 'any';
  rules: Array<Rule | RuleGroup>;
}

export interface Playlist {
  id: string;
  name: string;
  parentId: string | null;
  kind: 'playlist' | 'folder' | 'smart';
  rules: RuleGroup | null;
  trackIds: string[]; // ordered (empty for folder / smart)
  createdAt: string;
  updatedAt: string;
}

// ---------- Sets / AutoSet ----------

export type SetMode =
  | 'smooth'
  | 'build'
  | 'peak'
  | 'deep_journey'
  | 'surprise'
  | 'only_mine'
  | 'fresh'
  | 'build_around'
  | 'same_vibe';

export type SetStatus = 'draft' | 'in_progress' | 'rehearsal' | 'show_ready' | 'performed' | 'archived';

export type TransitionTemplate = 'smooth_blend' | 'short_blend' | 'equal_power' | 'cut' | 'filter_sweep' | 'echo_out' | 'brake' | 'bass_drop';

export const TRANSITION_TEMPLATES: Array<{ id: TransitionTemplate; label: string; hint: string }> = [
  { id: 'smooth_blend', label: 'Smooth blend + bass swap', hint: 'Long blend, the bass lines swap at the swap point' },
  { id: 'short_blend', label: 'Short blend', hint: 'Quick crossfade' },
  { id: 'equal_power', label: 'Equal-power fade', hint: 'Even crossfade, no EQ moves' },
  { id: 'filter_sweep', label: 'Filter sweep', hint: 'Outgoing thins out (high-pass), incoming opens up (low-pass)' },
  { id: 'echo_out', label: 'Echo out', hint: 'Outgoing echoes away and rings out under the new track' },
  { id: 'bass_drop', label: 'Bass drop swap', hint: 'Incoming plays without bass, then a hard bass swap on the beat' },
  { id: 'brake', label: 'Vinyl brake', hint: 'Outgoing slows to a stop like a turntable' },
  { id: 'cut', label: 'Cut', hint: 'Instant switch' }
];

/** Short text for the effects that are on, e.g. "HPF out · LPF in · echo". */
export function fxSummary(fx: TransitionFx | undefined, template: TransitionTemplate): string {
  const f = fx ?? presetFx(template);
  const parts: string[] = [];
  if (f.outFilter !== 'off') parts.push(`${f.outFilter === 'highpass' ? 'HPF' : 'LPF'} out`);
  if (f.inFilter !== 'off') parts.push(`${f.inFilter === 'highpass' ? 'HPF' : 'LPF'} in`);
  if (f.echoOut) parts.push('echo');
  if (f.brake) parts.push('brake');
  return parts.join(' · ');
}

/** Effects played automatically during a transition. Optional on older plans; missing means all off. */
export interface TransitionFx {
  outFilter: 'off' | 'highpass' | 'lowpass'; // outgoing track filters away over the transition
  outFilterAmount: number; // 0..1 sweep depth
  inFilter: 'off' | 'lowpass' | 'highpass'; // incoming track starts filtered and opens up
  inFilterAmount: number; // 0..1
  echoOut: boolean; // echo on the outgoing track in the last part, tail rings out after it stops
  echoBeats: number; // delay time in beats (0.5, 0.75, 1)
  echoFeedback: number; // 0..0.85
  brake: boolean; // outgoing track slows to a stop at the end (vinyl brake)
  brakeSec: number; // brake length in seconds
}

export const NO_FX: TransitionFx = { outFilter: 'off', outFilterAmount: 0.7, inFilter: 'off', inFilterAmount: 0.7, echoOut: false, echoBeats: 0.75, echoFeedback: 0.55, brake: false, brakeSec: 1.2 };

/** Effects each preset turns on. The DJ can change them per transition in the FX panel. */
export function presetFx(t: TransitionTemplate): TransitionFx {
  switch (t) {
    case 'filter_sweep':
      return { ...NO_FX, outFilter: 'highpass', inFilter: 'lowpass' };
    case 'echo_out':
      return { ...NO_FX, echoOut: true };
    case 'brake':
      return { ...NO_FX, brake: true };
    default:
      return { ...NO_FX };
  }
}

export interface TransitionPlan {
  template: TransitionTemplate;
  durationSec: number;
  bars: number | null; // set when tempo data exists
  outStartSec: number | null; // position in outgoing track where the transition starts (null = auto)
  inStartSec: number; // position in incoming track where it starts playing
  bassSwapAt: number; // 0..1 fraction of transition where low EQ swaps (smooth blend)
  approved: boolean;
  locked: boolean;
  showtimeAllowed: boolean;
  note: string;
  fx?: TransitionFx;
}

export interface SetItem {
  uid: string;
  trackId: string;
  locked: boolean; // locked to this position
  mandatory: boolean;
  role: 'opener' | 'closer' | 'anchor' | 'peak' | null;
  startSec: number; // playback start inside the file
  endSec: number | null; // null = play to audio end
  explanation: string;
  transition: TransitionPlan | null; // transition INTO the next item
}

export interface SetParams {
  mode: SetMode;
  targetMinutes: number;
  bpmMin: number | null;
  bpmMax: number | null;
  bpmPreferred: number | null;
  genre: string;
  startEnergy: number; // 0..10
  peakEnergy: number;
  endEnergy: number;
  transitionSec: number;
  transitionTemplate: TransitionTemplate;
  ownPercent: number; // 0..100, preference
  excludeRecentDays: number;
  source: SetSource;
  mandatoryIds: string[];
  excludedIds: string[];
  openerId: string | null;
  closerId: string | null;
  seedTrackId: string | null;
}

export interface SetSource {
  kind: 'library' | 'playlist' | 'favorites' | 'mine' | 'recent' | 'selection' | 'folder';
  playlistId?: string | null;
  folderId?: string | null;
  trackIds?: string[];
}

export interface DjSet {
  id: string;
  name: string;
  status: SetStatus;
  createdAt: string;
  updatedAt: string;
  currentVersionId: string | null;
  versionCount: number;
}

export interface SetVersion {
  id: string;
  setId: string;
  versionNo: number;
  label: string;
  createdAt: string;
  params: SetParams | null;
  items: SetItem[];
  estimatedSec: number;
}

export interface GeneratedAlternative {
  name: string;
  items: SetItem[];
  estimatedSec: number;
  score: number;
  warnings: string[];
  summary: string;
}

export interface GenerateResult {
  alternatives: GeneratedAlternative[];
  warnings: string[];
  limitations: string[];
  feasible: boolean;
}

// ---------- Sessions ----------

export interface LiveEvent {
  t: string;
  type: string;
  payload: Record<string, unknown>;
}

// ---------- Settings ----------

export interface AppSettings {
  dataDir: string;
  dataDirIsDefault: boolean;
  ffmpegPath: string | null;
  ffmpegAvailable: boolean;
  analysisConcurrency: number;
  pauseAnalysisDuringPerform: boolean;
  theme: 'studio-noir' | 'high-contrast';
  lastView: string;
  masterSinkId: string;
  cueSinkId: string;
  reasonFolder: string;
  watchEnabled: boolean;
  /** UI density. Applied as a zoom factor on the whole window. */
  density: 'compact' | 'standard' | 'comfortable' | 'performance';
  /** Headphone cue routing: off, a second output device, or channels 3/4 of the master device. */
  cueMode: 'off' | 'separate-device' | 'channel-pair';
}

export interface LibraryHealth {
  total: number;
  ok: number;
  missing: number;
  offline: number;
  unsupported: number;
  corrupt: number;
  analysisErrors: number;
  needsAnalysis: number;
  exactDuplicateGroups: number;
  versionGroups: number;
  demoTracks: number;
}

export interface DuplicateGroup {
  hash: string;
  trackIds: string[];
}

export interface VersionGroup {
  productionId: string;
  name: string;
  trackIds: string[];
}

export interface ImportReport {
  kind: string;
  sourcePath: string;
  tracksAdded: number;
  tracksMatched: number;
  playlistsAdded: number;
  cuesImported: number;
  skipped: number;
  warnings: string[];
}

export interface ExportReport {
  kind: string;
  path: string;
  items: number;
  warnings: string[];
}

export interface HardwareSnapshot {
  scannedAt: string;
  pnpDevices: Array<{ name: string; className: string; status: string; instanceId: string }>;
  drivers: Array<{ name: string; version: string; date: string; manufacturer: string }>;
  xdjRxDetected: boolean;
  error: string | null;
}

export interface AudioEndpointInfo {
  flow: 'playback' | 'recording';
  name: string;
  interfaceName: string;
  state: 'active' | 'disabled' | 'not-present' | 'unplugged' | 'unknown';
  /** Windows shared-mode format; null when Windows has not stored one. */
  channels: number | null;
  sampleRate: number | null;
  bitDepth: number | null;
}

export interface AudioDeviceReport {
  scannedAt: string;
  endpoints: AudioEndpointInfo[];
  asioDrivers: Array<{ name: string; description: string; bits: number }>;
  drivers: Array<{ name: string; version: string; provider: string }>;
  pioneer: { playback: boolean; recording: boolean; asio: boolean; driver: string | null };
  error: string | null;
}

export interface DiskSpace {
  path: string;
  freeBytes: number;
  totalBytes: number;
}

export interface CuePoint {
  id: string;
  trackId: string;
  kind: 'hot' | 'memory' | 'loop';
  slot: number | null;
  positionSec: number;
  lengthSec: number | null;
  label: string;
  color: string | null;
  source: ValueSource;
}

export interface WaveformData {
  trackId: string;
  pointsPerSecond: number;
  peaks: number[]; // max abs per bucket 0..1
  rms: number[]; // rms per bucket 0..1
  lows: number[]; // low band energy per bucket 0..1
  durationSec: number;
}
