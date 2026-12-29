import { randomUUID } from 'node:crypto';
import type { Db } from './db';
import { transaction } from './db';
import type {
  CuePoint,
  DjSet,
  DuplicateGroup,
  FileStatus,
  LibraryHealth,
  Playlist,
  RuleGroup,
  SetItem,
  SetParams,
  SetStatus,
  SetVersion,
  Track,
  TrackPatch,
  ValueSource,
  VersionGroup,
  WatchedFolder,
  WaveformData
} from '@shared/types';
import type { GenreGuess } from '../analysis/genre';

const now = () => new Date().toISOString();

type Row = Record<string, unknown>;

const TRACK_SELECT = `
SELECT t.*, f.id AS file_id, f.path, f.file_name, f.format, f.codec, f.size_bytes, f.mtime_ms, f.sample_rate,
       f.bit_depth, f.channels, f.bitrate, f.hash, f.has_artwork, f.status AS file_status, f.playable, f.root_id,
       (SELECT group_concat(g.name, char(31)) FROM track_tags tt JOIN tags g ON g.id = tt.tag_id WHERE tt.track_id = t.id) AS tag_list
FROM tracks t JOIN audio_files f ON f.track_id = t.id`;

function num(v: unknown): number | null {
  return v === null || v === undefined ? null : Number(v);
}

export function rowToTrack(r: Row): Track {
  return {
    id: String(r.id),
    title: String(r.title),
    artist: String(r.artist ?? ''),
    album: String(r.album ?? ''),
    genre: String(r.genre ?? ''),
    genreSource: r.genre_source as ValueSource,
    genreConfidence: num(r.genre_confidence),
    genreAlternative: (r.genre_alternative as string) ?? null,
    comment: String(r.comment ?? ''),
    bpm: num(r.bpm),
    bpmSource: r.bpm_source as ValueSource,
    bpmConfidence: num(r.bpm_confidence),
    key: (r.musical_key as string) ?? null,
    keySource: r.key_source as ValueSource,
    keyConfidence: num(r.key_confidence),
    durationSec: Number(r.duration_sec ?? 0),
    energy: num(r.energy),
    energySource: r.energy_source as ValueSource,
    rating: Number(r.rating ?? 0),
    favorite: !!r.favorite,
    djReady: !!r.dj_ready,
    isOwnProduction: !!r.is_own_production,
    notes: String(r.notes ?? ''),
    productionId: (r.production_id as string) ?? null,
    versionLabel: (r.version_label as string) ?? null,
    versionRole: (r.version_role as Track['versionRole']) ?? 'none',
    heard: !!r.heard,
    playCount: Number(r.play_count ?? 0),
    lastPlayedAt: (r.last_played_at as string) ?? null,
    dateAdded: String(r.date_added),
    isDemo: !!r.is_demo,
    analysisState: r.analysis_state as Track['analysisState'],
    analysisError: (r.analysis_error as string) ?? null,
    fileId: String(r.file_id),
    path: String(r.path),
    fileName: String(r.file_name),
    format: String(r.format),
    codec: (r.codec as string) ?? null,
    sizeBytes: Number(r.size_bytes),
    mtimeMs: Number(r.mtime_ms),
    sampleRate: num(r.sample_rate),
    bitDepth: num(r.bit_depth),
    channels: num(r.channels),
    bitrate: num(r.bitrate),
    hash: (r.hash as string) ?? null,
    hasArtwork: !!r.has_artwork,
    fileStatus: r.file_status as FileStatus,
    playable: !!r.playable,
    rootId: (r.root_id as string) ?? null,
    peakDb: num(r.peak_db),
    rmsDb: num(r.rms_db),
    audioStartSec: num(r.audio_start_sec),
    audioEndSec: num(r.audio_end_sec),
    firstBeatSec: num(r.first_beat_sec),
    tags: r.tag_list ? String(r.tag_list).split('\u001f') : []
  };
}

// ---------------------------------------------------------------- tracks

export interface NewTrackInput {
  path: string;
  fileName: string;
  format: string;
  codec: string | null;
  sizeBytes: number;
  mtimeMs: number;
  sampleRate: number | null;
  bitDepth: number | null;
  channels: number | null;
  bitrate: number | null;
  hasArtwork: boolean;
  playable: boolean;
  rootId: string | null;
  title: string;
  artist: string;
  album: string;
  genre: string;
  comment: string;
  durationSec: number;
  bpm: number | null; // from tags
  key: string | null; // camelot, from tags
  isOwnProduction: boolean;
  versionLabel: string | null;
  productionName: string;
  isDemo?: boolean;
  status?: FileStatus;
}

export class Repo {
  constructor(readonly db: Db) {}

  // ---- meta / prefs
  getPref<T>(key: string, fallback: T): T {
    const row = this.db.prepare('SELECT value_json FROM user_preferences WHERE key = ?').get(key) as Row | undefined;
    if (!row) return fallback;
    try {
      return JSON.parse(String(row.value_json)) as T;
    } catch {
      return fallback;
    }
  }

  setPref(key: string, value: unknown): void {
    this.db
      .prepare('INSERT INTO user_preferences (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json')
      .run(key, JSON.stringify(value));
  }

  // ---- folders
  listFolders(): WatchedFolder[] {
    const rows = this.db
      .prepare(
        `SELECT w.*, (SELECT COUNT(*) FROM audio_files f WHERE f.root_id = w.id) AS track_count FROM watched_folders w ORDER BY w.added_at`
      )
      .all() as Row[];
    return rows.map((r) => ({
      id: String(r.id),
      path: String(r.path),
      enabled: !!r.enabled,
      watch: !!r.watch,
      addedAt: String(r.added_at),
      lastScanAt: (r.last_scan_at as string) ?? null,
      online: true,
      trackCount: Number(r.track_count)
    }));
  }

  addFolder(path: string, watch = false): WatchedFolder {
    const existing = this.db.prepare('SELECT id FROM watched_folders WHERE path = ?').get(path) as Row | undefined;
    if (!existing) {
      this.db
        .prepare('INSERT INTO watched_folders (id, path, enabled, watch, added_at) VALUES (?, ?, 1, ?, ?)')
        .run(randomUUID(), path, watch ? 1 : 0, now());
    }
    return this.listFolders().find((f) => f.path === path)!;
  }

  updateFolder(id: string, patch: { watch?: boolean; enabled?: boolean; lastScanAt?: string }): void {
    if (patch.watch !== undefined) this.db.prepare('UPDATE watched_folders SET watch = ? WHERE id = ?').run(patch.watch ? 1 : 0, id);
    if (patch.enabled !== undefined) this.db.prepare('UPDATE watched_folders SET enabled = ? WHERE id = ?').run(patch.enabled ? 1 : 0, id);
    if (patch.lastScanAt) this.db.prepare('UPDATE watched_folders SET last_scan_at = ? WHERE id = ?').run(patch.lastScanAt, id);
  }

  /** Removes the source registration only. Track records stay (marked unavailable) so set history is preserved. */
  removeFolder(id: string): void {
    transaction(this.db, () => {
      this.db.prepare("UPDATE audio_files SET root_id = NULL, status = 'unavailable' WHERE root_id = ?").run(id);
      this.db.prepare('DELETE FROM watched_folders WHERE id = ?').run(id);
    });
  }

  // ---- tracks
  listTracks(includeDemo = true): Track[] {
    const rows = this.db.prepare(`${TRACK_SELECT} ${includeDemo ? '' : 'WHERE t.is_demo = 0'} ORDER BY t.date_added DESC, t.title`).all() as Row[];
    return rows.map(rowToTrack);
  }

  getTrack(id: string): Track | null {
    const r = this.db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(id) as Row | undefined;
    return r ? rowToTrack(r) : null;
  }

  getTracks(ids: string[]): Track[] {
    if (!ids.length) return [];
    const map = new Map(this.listTracksByIds(ids).map((t) => [t.id, t]));
    return ids.map((id) => map.get(id)).filter((t): t is Track => !!t);
  }

  private listTracksByIds(ids: string[]): Track[] {
    const out: Track[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const rows = this.db.prepare(`${TRACK_SELECT} WHERE t.id IN (${chunk.map(() => '?').join(',')})`).all(...chunk) as Row[];
      out.push(...rows.map(rowToTrack));
    }
    return out;
  }

  findFileByPath(path: string): { id: string; trackId: string; sizeBytes: number; mtimeMs: number; status: string } | null {
    const r = this.db.prepare('SELECT id, track_id, size_bytes, mtime_ms, status FROM audio_files WHERE path = ?').get(path) as Row | undefined;
    return r
      ? { id: String(r.id), trackId: String(r.track_id), sizeBytes: Number(r.size_bytes), mtimeMs: Number(r.mtime_ms), status: String(r.status) }
      : null;
  }

  trackPath(id: string): string | null {
    const r = this.db.prepare('SELECT path FROM audio_files WHERE track_id = ?').get(id) as Row | undefined;
    return r ? String(r.path) : null;
  }

  ensureProduction(name: string): string {
    const key = name.trim().toLowerCase();
    const r = this.db.prepare('SELECT id FROM productions WHERE lower(name) = ?').get(key) as Row | undefined;
    if (r) return String(r.id);
    const id = randomUUID();
    this.db.prepare('INSERT INTO productions (id, name, created_at) VALUES (?, ?, ?)').run(id, name.trim(), now());
    return id;
  }

  insertTrack(input: NewTrackInput): string {
    const id = randomUUID();
    transaction(this.db, () => {
      const productionId = input.productionName ? this.ensureProduction(input.productionName) : null;
      this.db
        .prepare(
          `INSERT INTO tracks (id, title, artist, album, genre, genre_source, comment, bpm, bpm_source, musical_key, key_source, duration_sec,
            is_own_production, production_id, version_label, date_added, is_demo, analysis_state)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.title,
          input.artist,
          input.album,
          input.genre.trim(),
          input.genre.trim() ? 'imported' : 'unknown',
          input.comment,
          input.bpm,
          input.bpm ? 'imported' : 'unknown',
          input.key,
          input.key ? 'imported' : 'unknown',
          input.durationSec,
          input.isOwnProduction ? 1 : 0,
          productionId,
          input.versionLabel,
          now(),
          input.isDemo ? 1 : 0,
          input.playable ? 'pending' : 'unsupported'
        );
      this.db
        .prepare(
          `INSERT INTO audio_files (id, track_id, path, root_id, file_name, format, codec, size_bytes, mtime_ms, sample_rate, bit_depth,
            channels, bitrate, has_artwork, status, playable, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          randomUUID(),
          id,
          input.path,
          input.rootId,
          input.fileName,
          input.format,
          input.codec,
          input.sizeBytes,
          input.mtimeMs,
          input.sampleRate,
          input.bitDepth,
          input.channels,
          input.bitrate,
          input.hasArtwork ? 1 : 0,
          input.status ?? (input.playable ? 'ok' : 'unsupported'),
          input.playable ? 1 : 0,
          now()
        );
    });
    return id;
  }

  /** Refresh file facts after the file changed on disk. Manual metadata is preserved. */
  updateFileFacts(trackId: string, input: NewTrackInput): void {
    transaction(this.db, () => {
      this.db
        .prepare(
          `UPDATE audio_files SET size_bytes = ?, mtime_ms = ?, codec = ?, sample_rate = ?, bit_depth = ?, channels = ?, bitrate = ?,
           has_artwork = ?, playable = ?, status = ?, hash = NULL, last_seen_at = ?, root_id = COALESCE(?, root_id) WHERE track_id = ?`
        )
        .run(
          input.sizeBytes,
          input.mtimeMs,
          input.codec,
          input.sampleRate,
          input.bitDepth,
          input.channels,
          input.bitrate,
          input.hasArtwork ? 1 : 0,
          input.playable ? 1 : 0,
          input.playable ? 'ok' : 'unsupported',
          now(),
          input.rootId,
          trackId
        );
      const manual = this.manualFields(trackId);
      const sets: string[] = ['duration_sec = ?', "analysis_state = 'pending'"];
      const vals: unknown[] = [input.durationSec];
      if (!manual.includes('title')) {
        sets.push('title = ?');
        vals.push(input.title);
      }
      if (!manual.includes('artist')) {
        sets.push('artist = ?');
        vals.push(input.artist);
      }
      if (!manual.includes('genre')) {
        sets.push('genre = ?', 'genre_source = ?', 'genre_confidence = NULL', 'genre_alternative = NULL', 'genre_checked = NULL');
        vals.push(input.genre.trim(), input.genre.trim() ? 'imported' : 'unknown');
      }
      this.db.prepare(`UPDATE tracks SET ${sets.join(', ')} WHERE id = ?`).run(...(vals as never[]), trackId);
      this.db.prepare('DELETE FROM waveforms WHERE track_id = ?').run(trackId);
    });
  }

  markSeen(fileId: string, status: FileStatus = 'ok'): void {
    this.db.prepare('UPDATE audio_files SET last_seen_at = ?, status = ? WHERE id = ?').run(now(), status, fileId);
  }

  setFileStatus(trackId: string, status: FileStatus): void {
    this.db.prepare('UPDATE audio_files SET status = ? WHERE track_id = ?').run(status, trackId);
  }

  relinkFile(trackId: string, newPath: string, sizeBytes: number, mtimeMs: number): void {
    this.db
      .prepare("UPDATE audio_files SET path = ?, file_name = ?, size_bytes = ?, mtime_ms = ?, status = 'ok', last_seen_at = ? WHERE track_id = ?")
      .run(newPath, newPath.split(/[\\/]/).pop() ?? newPath, sizeBytes, mtimeMs, now(), trackId);
  }

  setHash(trackId: string, hash: string): void {
    this.db.prepare('UPDATE audio_files SET hash = ? WHERE track_id = ?').run(hash, trackId);
  }

  tracksNeedingHash(limit = 50): Array<{ id: string; path: string }> {
    return (
      this.db
        .prepare("SELECT track_id AS id, path FROM audio_files WHERE hash IS NULL AND status = 'ok' LIMIT ?")
        .all(limit) as Row[]
    ).map((r) => ({ id: String(r.id), path: String(r.path) }));
  }

  manualFields(trackId: string): string[] {
    const r = this.db.prepare('SELECT manual_fields FROM tracks WHERE id = ?').get(trackId) as Row | undefined;
    try {
      return r ? (JSON.parse(String(r.manual_fields)) as string[]) : [];
    } catch {
      return [];
    }
  }

  /** User edit. Edited musical fields become 'manual' and take priority over later analysis. */
  patchTrack(id: string, patch: TrackPatch): Track | null {
    transaction(this.db, () => {
      const manual = new Set(this.manualFields(id));
      const cols: string[] = [];
      const vals: unknown[] = [];
      const set = (col: string, v: unknown) => {
        cols.push(`${col} = ?`);
        vals.push(v);
      };
      if (patch.title !== undefined) {
        set('title', patch.title);
        manual.add('title');
      }
      if (patch.artist !== undefined) {
        set('artist', patch.artist);
        manual.add('artist');
      }
      if (patch.album !== undefined) set('album', patch.album);
      if (patch.genre !== undefined) {
        const genre = patch.genre.trim();
        set('genre', genre);
        set('genre_source', genre ? 'manual' : 'unknown');
        set('genre_confidence', null);
        set('genre_alternative', null);
        if (genre) manual.add('genre');
        else manual.delete('genre');
      }
      if (patch.comment !== undefined) set('comment', patch.comment);
      if (patch.bpm !== undefined) {
        set('bpm', patch.bpm);
        set('bpm_source', patch.bpm === null ? 'unknown' : 'manual');
        set('bpm_confidence', null);
        if (patch.bpm === null) manual.delete('bpm');
        else manual.add('bpm');
      }
      if (patch.key !== undefined) {
        set('musical_key', patch.key);
        set('key_source', patch.key === null ? 'unknown' : 'manual');
        set('key_confidence', null);
        if (patch.key === null) manual.delete('key');
        else manual.add('key');
      }
      if (patch.energy !== undefined) {
        set('energy', patch.energy);
        set('energy_source', patch.energy === null ? 'unknown' : 'manual');
        if (patch.energy === null) manual.delete('energy');
        else manual.add('energy');
      }
      if (patch.rating !== undefined) set('rating', Math.max(0, Math.min(5, Math.round(patch.rating))));
      if (patch.favorite !== undefined) set('favorite', patch.favorite ? 1 : 0);
      if (patch.djReady !== undefined) set('dj_ready', patch.djReady ? 1 : 0);
      if (patch.isOwnProduction !== undefined) set('is_own_production', patch.isOwnProduction ? 1 : 0);
      if (patch.notes !== undefined) set('notes', patch.notes);
      if (patch.versionRole !== undefined) set('version_role', patch.versionRole);
      if (patch.heard !== undefined) set('heard', patch.heard ? 1 : 0);
      set('manual_fields', JSON.stringify([...manual]));
      if (cols.length) this.db.prepare(`UPDATE tracks SET ${cols.join(', ')} WHERE id = ?`).run(...(vals as never[]), id);
      if (patch.tags !== undefined) this.setTags(id, patch.tags);
    });
    return this.getTrack(id);
  }

  setTags(trackId: string, tags: string[]): void {
    this.db.prepare('DELETE FROM track_tags WHERE track_id = ?').run(trackId);
    for (const raw of tags) {
      const name = raw.trim();
      if (!name) continue;
      this.db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(name);
      const tag = this.db.prepare('SELECT id FROM tags WHERE name = ?').get(name) as Row;
      this.db.prepare('INSERT OR IGNORE INTO track_tags (track_id, tag_id) VALUES (?, ?)').run(trackId, Number(tag.id));
    }
  }

  bulkPatch(ids: string[], patch: TrackPatch & { addTags?: string[] }): void {
    transaction(this.db, () => {
      for (const id of ids) {
        const { addTags, ...rest } = patch;
        if (Object.keys(rest).length) this.patchTrack(id, rest);
        if (addTags?.length) {
          const t = this.getTrack(id);
          if (t) this.setTags(id, [...new Set([...t.tags, ...addTags])]);
        }
      }
    });
  }

  markPlayed(trackId: string): void {
    this.db.prepare('UPDATE tracks SET play_count = play_count + 1, last_played_at = ?, heard = 1 WHERE id = ?').run(now(), trackId);
  }

  private recordAnalysis(trackId: string, field: string, value: unknown, confidence: number | null, method: string, version: string): void {
    this.db
      .prepare(
        `INSERT INTO analysis_results (track_id, field, value_json, source, method, analysis_version, confidence, created_at)
         VALUES (?, ?, ?, 'analyzed', ?, ?, ?, ?)
         ON CONFLICT(track_id, field) DO UPDATE SET value_json = excluded.value_json, method = excluded.method,
           analysis_version = excluded.analysis_version, confidence = excluded.confidence, created_at = excluded.created_at`
      )
      .run(trackId, field, JSON.stringify(value), method, version, confidence, now());
  }

  /** Analysis writes never override manual values. */
  applyAnalysis(
    trackId: string,
    result: {
      durationSec?: number;
      bpm?: { value: number; confidence: number } | null;
      key?: { value: string; confidence: number } | null;
      energy?: { value: number; confidence: number } | null;
      peakDb?: number;
      rmsDb?: number;
      audioStartSec?: number;
      audioEndSec?: number;
      firstBeatSec?: number | null;
      method: string;
      version: string;
    }
  ): void {
    transaction(this.db, () => {
      const manual = new Set(this.manualFields(trackId));
      const t = this.getTrack(trackId);
      if (!t) return;
      const record = (field: string, value: unknown, confidence: number | null) => this.recordAnalysis(trackId, field, value, confidence, result.method, result.version);

      if (result.bpm) {
        record('bpm', result.bpm.value, result.bpm.confidence);
        // Imported tag BPM is kept when present; analysis fills unknowns. Manual always wins.
        if (!manual.has('bpm') && (t.bpmSource === 'unknown' || t.bpmSource === 'estimated' || t.bpmSource === 'analyzed')) {
          this.db
            .prepare("UPDATE tracks SET bpm = ?, bpm_source = 'estimated', bpm_confidence = ? WHERE id = ?")
            .run(Math.round(result.bpm.value * 100) / 100, result.bpm.confidence, trackId);
        }
      }
      if (result.key) {
        record('key', result.key.value, result.key.confidence);
        if (!manual.has('key') && (t.keySource === 'unknown' || t.keySource === 'estimated' || t.keySource === 'analyzed')) {
          this.db.prepare("UPDATE tracks SET musical_key = ?, key_source = 'estimated', key_confidence = ? WHERE id = ?").run(result.key.value, result.key.confidence, trackId);
        }
      }
      if (result.energy) {
        record('energy', result.energy.value, result.energy.confidence);
        if (!manual.has('energy')) {
          this.db.prepare("UPDATE tracks SET energy = ?, energy_source = 'estimated' WHERE id = ?").run(result.energy.value, trackId);
        }
      }
      if (result.peakDb !== undefined) record('peak_db', result.peakDb, null);
      if (result.rmsDb !== undefined) record('rms_db', result.rmsDb, null);
      this.db
        .prepare(
          `UPDATE tracks SET peak_db = COALESCE(?, peak_db), rms_db = COALESCE(?, rms_db), audio_start_sec = COALESCE(?, audio_start_sec),
           audio_end_sec = COALESCE(?, audio_end_sec), first_beat_sec = ?, duration_sec = CASE WHEN ? > 0 THEN ? ELSE duration_sec END,
           analysis_state = 'done', analysis_error = NULL WHERE id = ?`
        )
        .run(
          result.peakDb ?? null,
          result.rmsDb ?? null,
          result.audioStartSec ?? null,
          result.audioEndSec ?? null,
          result.firstBeatSec ?? null,
          result.durationSec ?? 0,
          result.durationSec ?? 0,
          trackId
        );
      if (result.firstBeatSec !== undefined && result.firstBeatSec !== null && result.bpm) {
        this.db
          .prepare(
            `INSERT INTO beatgrids (track_id, first_beat_sec, bpm, source, created_at) VALUES (?, ?, ?, 'estimated', ?)
             ON CONFLICT(track_id) DO UPDATE SET first_beat_sec = excluded.first_beat_sec, bpm = excluded.bpm, source = excluded.source, created_at = excluded.created_at
             WHERE beatgrids.source != 'manual'`
          )
          .run(trackId, result.firstBeatSec, result.bpm.value, now());
      }
    });
  }

  /** Fills in a genre heard in the audio. A genre from the file or from the user is never replaced. */
  applyGenre(trackId: string, guess: GenreGuess | null, method: string, version: string): void {
    transaction(this.db, () => {
      const t = this.getTrack(trackId);
      if (!t || !['unknown', 'estimated'].includes(t.genreSource)) return;
      this.db
        .prepare('UPDATE tracks SET genre = ?, genre_source = ?, genre_confidence = ?, genre_alternative = ?, genre_checked = ? WHERE id = ?')
        .run(guess?.genre ?? '', guess ? 'estimated' : 'unknown', guess?.confidence ?? null, guess?.alternative ?? null, version, trackId);
      this.recordAnalysis(trackId, 'genre', guess?.genre ?? null, guess?.confidence ?? null, method, version);
    });
  }

  /** Analysed tracks without a genre that this version of the model has not listened to yet. */
  tracksNeedingGenre(version: string): string[] {
    return (
      this.db
        .prepare(
          `SELECT t.id FROM tracks t JOIN audio_files f ON f.track_id = t.id
           WHERE t.genre_source IN ('unknown','estimated') AND t.genre_checked IS NOT ? AND t.analysis_state = 'done' AND f.status = 'ok'
           ORDER BY t.date_added DESC`
        )
        .all(version) as Row[]
    ).map((r) => String(r.id));
  }

  setAnalysisState(trackId: string, state: Track['analysisState'], error: string | null = null): void {
    this.db.prepare('UPDATE tracks SET analysis_state = ?, analysis_error = ? WHERE id = ?').run(state, error, trackId);
  }

  pendingAnalysis(limit = 1000): string[] {
    return (
      this.db
        .prepare(
          "SELECT t.id FROM tracks t JOIN audio_files f ON f.track_id = t.id WHERE t.analysis_state IN ('pending','running') AND f.status = 'ok' ORDER BY t.date_added DESC LIMIT ?"
        )
        .all(limit) as Row[]
    ).map((r) => String(r.id));
  }

  analysisDetails(trackId: string): Array<{ field: string; value: unknown; method: string; version: string; confidence: number | null; createdAt: string }> {
    return (this.db.prepare('SELECT * FROM analysis_results WHERE track_id = ? ORDER BY field').all(trackId) as Row[]).map((r) => ({
      field: String(r.field),
      value: JSON.parse(String(r.value_json)),
      method: String(r.method),
      version: String(r.analysis_version),
      confidence: num(r.confidence),
      createdAt: String(r.created_at)
    }));
  }

  // ---- waveforms
  saveWaveform(w: WaveformData): void {
    const toBlob = (a: number[]) => new Uint8Array(a.map((v) => Math.max(0, Math.min(255, Math.round(v * 255)))));
    this.db
      .prepare(
        `INSERT INTO waveforms (track_id, points_per_second, duration_sec, peaks, rms, lows, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(track_id) DO UPDATE SET points_per_second = excluded.points_per_second, duration_sec = excluded.duration_sec,
         peaks = excluded.peaks, rms = excluded.rms, lows = excluded.lows, created_at = excluded.created_at`
      )
      .run(w.trackId, w.pointsPerSecond, w.durationSec, toBlob(w.peaks), toBlob(w.rms), toBlob(w.lows), now());
  }

  getWaveform(trackId: string): WaveformData | null {
    const r = this.db.prepare('SELECT * FROM waveforms WHERE track_id = ?').get(trackId) as Row | undefined;
    if (!r) return null;
    const fromBlob = (b: unknown) => Array.from(b as Uint8Array, (v) => v / 255);
    return {
      trackId,
      pointsPerSecond: Number(r.points_per_second),
      durationSec: Number(r.duration_sec),
      peaks: fromBlob(r.peaks),
      rms: fromBlob(r.rms),
      lows: fromBlob(r.lows)
    };
  }

  // ---- cues
  listCues(trackId: string): CuePoint[] {
    return (this.db.prepare('SELECT * FROM cue_points WHERE track_id = ? ORDER BY position_sec').all(trackId) as Row[]).map((r) => ({
      id: String(r.id),
      trackId: String(r.track_id),
      kind: r.kind as CuePoint['kind'],
      slot: num(r.slot),
      positionSec: Number(r.position_sec),
      lengthSec: num(r.length_sec),
      label: String(r.label ?? ''),
      color: (r.color as string) ?? null,
      source: r.source as ValueSource
    }));
  }

  saveCue(c: Omit<CuePoint, 'id'> & { id?: string }): CuePoint {
    const id = c.id ?? randomUUID();
    this.db
      .prepare(
        `INSERT INTO cue_points (id, track_id, kind, slot, position_sec, length_sec, label, color, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, slot = excluded.slot, position_sec = excluded.position_sec,
         length_sec = excluded.length_sec, label = excluded.label, color = excluded.color, source = excluded.source`
      )
      .run(id, c.trackId, c.kind, c.slot, c.positionSec, c.lengthSec, c.label, c.color, c.source);
    return { ...c, id };
  }

  deleteCue(id: string): void {
    this.db.prepare('DELETE FROM cue_points WHERE id = ?').run(id);
  }

  // ---- playlists
  listPlaylists(): Playlist[] {
    const rows = this.db.prepare('SELECT * FROM playlists ORDER BY sort_index, created_at').all() as Row[];
    const members = this.db.prepare('SELECT playlist_id, track_id FROM playlist_tracks ORDER BY playlist_id, position').all() as Row[];
    const byList = new Map<string, string[]>();
    for (const m of members) {
      const k = String(m.playlist_id);
      if (!byList.has(k)) byList.set(k, []);
      byList.get(k)!.push(String(m.track_id));
    }
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      parentId: (r.parent_id as string) ?? null,
      kind: r.kind as Playlist['kind'],
      rules: r.rules_json ? (JSON.parse(String(r.rules_json)) as RuleGroup) : null,
      trackIds: byList.get(String(r.id)) ?? [],
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at)
    }));
  }

  createPlaylist(name: string, kind: Playlist['kind'], parentId: string | null = null, rules: RuleGroup | null = null): Playlist {
    const id = randomUUID();
    const ts = now();
    const sort = (this.db.prepare('SELECT COALESCE(MAX(sort_index), 0) + 1 AS s FROM playlists').get() as Row).s;
    this.db
      .prepare('INSERT INTO playlists (id, name, parent_id, kind, rules_json, sort_index, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, name, parentId, kind, rules ? JSON.stringify(rules) : null, Number(sort), ts, ts);
    return this.listPlaylists().find((p) => p.id === id)!;
  }

  renamePlaylist(id: string, name: string): void {
    this.db.prepare('UPDATE playlists SET name = ?, updated_at = ? WHERE id = ?').run(name, now(), id);
  }

  updateSmartRules(id: string, rules: RuleGroup): void {
    this.db.prepare('UPDATE playlists SET rules_json = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(rules), now(), id);
  }

  deletePlaylist(id: string): void {
    this.db.prepare('DELETE FROM playlists WHERE id = ?').run(id);
  }

  duplicatePlaylist(id: string): Playlist | null {
    const src = this.listPlaylists().find((p) => p.id === id);
    if (!src || src.kind === 'folder') return null;
    const copy = this.createPlaylist(`${src.name} (copy)`, src.kind, src.parentId, src.rules);
    if (src.kind === 'playlist') this.setPlaylistTracks(copy.id, src.trackIds);
    return this.listPlaylists().find((p) => p.id === copy.id)!;
  }

  setPlaylistTracks(id: string, trackIds: string[]): void {
    transaction(this.db, () => {
      this.db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ?').run(id);
      const ins = this.db.prepare('INSERT INTO playlist_tracks (playlist_id, track_id, position) VALUES (?, ?, ?)');
      trackIds.forEach((t, i) => ins.run(id, t, i));
      this.db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(now(), id);
    });
  }

  addToPlaylist(id: string, trackIds: string[]): void {
    const current = this.listPlaylists().find((p) => p.id === id);
    if (!current || current.kind !== 'playlist') return;
    const merged = [...new Set([...current.trackIds, ...trackIds])];
    this.setPlaylistTracks(id, merged);
  }

  removeFromPlaylist(id: string, trackIds: string[]): void {
    const current = this.listPlaylists().find((p) => p.id === id);
    if (!current) return;
    const drop = new Set(trackIds);
    this.setPlaylistTracks(
      id,
      current.trackIds.filter((t) => !drop.has(t))
    );
  }

  // ---- sets
  listSets(): DjSet[] {
    return (
      this.db
        .prepare('SELECT s.*, (SELECT COUNT(*) FROM set_versions v WHERE v.set_id = s.id) AS version_count FROM sets s ORDER BY s.updated_at DESC')
        .all() as Row[]
    ).map((r) => ({
      id: String(r.id),
      name: String(r.name),
      status: r.status as SetStatus,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      currentVersionId: (r.current_version_id as string) ?? null,
      versionCount: Number(r.version_count)
    }));
  }

  createSet(name: string): DjSet {
    const id = randomUUID();
    const ts = now();
    this.db.prepare('INSERT INTO sets (id, name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(id, name, 'draft', ts, ts);
    return this.listSets().find((s) => s.id === id)!;
  }

  updateSet(id: string, patch: { name?: string; status?: SetStatus }): void {
    if (patch.name !== undefined) this.db.prepare('UPDATE sets SET name = ?, updated_at = ? WHERE id = ?').run(patch.name, now(), id);
    if (patch.status !== undefined) this.db.prepare('UPDATE sets SET status = ?, updated_at = ? WHERE id = ?').run(patch.status, now(), id);
  }

  deleteSet(id: string): void {
    this.db.prepare('DELETE FROM sets WHERE id = ?').run(id);
  }

  /** Every save creates a new immutable version. */
  saveSetVersion(setId: string, items: SetItem[], params: SetParams | null, estimatedSec: number, label = ''): SetVersion {
    return transaction(this.db, () => {
      const vid = randomUUID();
      const next = Number((this.db.prepare('SELECT COALESCE(MAX(version_no), 0) + 1 AS n FROM set_versions WHERE set_id = ?').get(setId) as Row).n);
      this.db
        .prepare('INSERT INTO set_versions (id, set_id, version_no, label, created_at, params_json, estimated_sec) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(vid, setId, next, label, now(), params ? JSON.stringify(params) : null, estimatedSec);
      const ins = this.db.prepare(
        `INSERT INTO set_items (id, version_id, position, uid, track_id, locked, mandatory, role, start_sec, end_sec, explanation, transition_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      items.forEach((it, i) =>
        ins.run(
          randomUUID(),
          vid,
          i,
          it.uid,
          it.trackId,
          it.locked ? 1 : 0,
          it.mandatory ? 1 : 0,
          it.role,
          it.startSec,
          it.endSec,
          it.explanation,
          it.transition ? JSON.stringify(it.transition) : null
        )
      );
      this.db.prepare('UPDATE sets SET current_version_id = ?, updated_at = ? WHERE id = ?').run(vid, now(), setId);
      return this.getSetVersion(vid)!;
    });
  }

  getSetVersion(versionId: string): SetVersion | null {
    const v = this.db.prepare('SELECT * FROM set_versions WHERE id = ?').get(versionId) as Row | undefined;
    if (!v) return null;
    const items = (this.db.prepare('SELECT * FROM set_items WHERE version_id = ? ORDER BY position').all(versionId) as Row[]).map(
      (r): SetItem => ({
        uid: String(r.uid),
        trackId: String(r.track_id),
        locked: !!r.locked,
        mandatory: !!r.mandatory,
        role: (r.role as SetItem['role']) ?? null,
        startSec: Number(r.start_sec),
        endSec: num(r.end_sec),
        explanation: String(r.explanation ?? ''),
        transition: r.transition_json ? JSON.parse(String(r.transition_json)) : null
      })
    );
    return {
      id: String(v.id),
      setId: String(v.set_id),
      versionNo: Number(v.version_no),
      label: String(v.label ?? ''),
      createdAt: String(v.created_at),
      params: v.params_json ? (JSON.parse(String(v.params_json)) as SetParams) : null,
      items,
      estimatedSec: Number(v.estimated_sec)
    };
  }

  listSetVersions(setId: string): Array<Omit<SetVersion, 'items' | 'params'> & { itemCount: number }> {
    return (
      this.db
        .prepare('SELECT v.*, (SELECT COUNT(*) FROM set_items i WHERE i.version_id = v.id) AS item_count FROM set_versions v WHERE set_id = ? ORDER BY version_no DESC')
        .all(setId) as Row[]
    ).map((v) => ({
      id: String(v.id),
      setId: String(v.set_id),
      versionNo: Number(v.version_no),
      label: String(v.label ?? ''),
      createdAt: String(v.created_at),
      estimatedSec: Number(v.estimated_sec),
      itemCount: Number(v.item_count)
    }));
  }

  restoreSetVersion(setId: string, versionId: string): void {
    this.db.prepare('UPDATE sets SET current_version_id = ?, updated_at = ? WHERE id = ? ').run(versionId, now(), setId);
  }

  /** Sets whose saved versions reference any track of a production (used when a new master appears). */
  setsUsingProduction(productionId: string): Array<{ setId: string; setName: string; trackId: string }> {
    return (
      this.db
        .prepare(
          `SELECT DISTINCT s.id AS set_id, s.name AS set_name, i.track_id FROM set_items i
           JOIN set_versions v ON v.id = i.version_id JOIN sets s ON s.id = v.set_id
           JOIN tracks t ON t.id = i.track_id WHERE t.production_id = ? AND v.id = s.current_version_id`
        )
        .all(productionId) as Row[]
    ).map((r) => ({ setId: String(r.set_id), setName: String(r.set_name), trackId: String(r.track_id) }));
  }

  approveConnection(fromId: string, toId: string, transitionJson: string): void {
    this.db
      .prepare(
        `INSERT INTO approved_connections (from_track_id, to_track_id, transition_json, approved_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(from_track_id, to_track_id) DO UPDATE SET transition_json = excluded.transition_json, approved_at = excluded.approved_at`
      )
      .run(fromId, toId, transitionJson, now());
  }

  approvedConnections(): Array<{ from: string; to: string }> {
    return (this.db.prepare('SELECT from_track_id, to_track_id FROM approved_connections').all() as Row[]).map((r) => ({
      from: String(r.from_track_id),
      to: String(r.to_track_id)
    }));
  }

  // ---- sessions
  startSession(setVersionId: string | null, mode: string): string {
    const id = randomUUID();
    this.db.prepare('INSERT INTO live_sessions (id, set_version_id, started_at, mode) VALUES (?, ?, ?, ?)').run(id, setVersionId, now(), mode);
    return id;
  }

  endSession(id: string): void {
    this.db.prepare('UPDATE live_sessions SET ended_at = ? WHERE id = ?').run(now(), id);
  }

  logSessionEvent(sessionId: string, type: string, payload: Record<string, unknown>): void {
    this.db.prepare('INSERT INTO session_events (session_id, t, type, payload_json) VALUES (?, ?, ?, ?)').run(sessionId, now(), type, JSON.stringify(payload));
  }

  sessionEvents(sessionId: string): Array<{ t: string; type: string; payload: Record<string, unknown> }> {
    return (this.db.prepare('SELECT * FROM session_events WHERE session_id = ? ORDER BY id').all(sessionId) as Row[]).map((r) => ({
      t: String(r.t),
      type: String(r.type),
      payload: JSON.parse(String(r.payload_json))
    }));
  }

  listSessions(limit = 20): Array<{ id: string; startedAt: string; endedAt: string | null; mode: string; setVersionId: string | null; events: number }> {
    return (
      this.db
        .prepare('SELECT s.*, (SELECT COUNT(*) FROM session_events e WHERE e.session_id = s.id) AS events FROM live_sessions s ORDER BY started_at DESC LIMIT ?')
        .all(limit) as Row[]
    ).map((r) => ({
      id: String(r.id),
      startedAt: String(r.started_at),
      endedAt: (r.ended_at as string) ?? null,
      mode: String(r.mode),
      setVersionId: (r.set_version_id as string) ?? null,
      events: Number(r.events)
    }));
  }

  // ---- health / maintenance
  health(): LibraryHealth {
    const c = (sql: string) => Number((this.db.prepare(sql).get() as Row).c);
    return {
      total: c('SELECT COUNT(*) AS c FROM tracks'),
      ok: c("SELECT COUNT(*) AS c FROM audio_files WHERE status = 'ok'"),
      missing: c("SELECT COUNT(*) AS c FROM audio_files WHERE status = 'missing'"),
      offline: c("SELECT COUNT(*) AS c FROM audio_files WHERE status = 'offline'"),
      unsupported: c("SELECT COUNT(*) AS c FROM audio_files WHERE status = 'unsupported' OR playable = 0"),
      corrupt: c("SELECT COUNT(*) AS c FROM audio_files WHERE status = 'corrupt'"),
      analysisErrors: c("SELECT COUNT(*) AS c FROM tracks WHERE analysis_state = 'error'"),
      needsAnalysis: c("SELECT COUNT(*) AS c FROM tracks WHERE analysis_state IN ('pending','running')"),
      exactDuplicateGroups: c('SELECT COUNT(*) AS c FROM (SELECT hash FROM audio_files WHERE hash IS NOT NULL GROUP BY hash HAVING COUNT(*) > 1)'),
      versionGroups: c('SELECT COUNT(*) AS c FROM (SELECT production_id FROM tracks WHERE production_id IS NOT NULL GROUP BY production_id HAVING COUNT(*) > 1)'),
      demoTracks: c('SELECT COUNT(*) AS c FROM tracks WHERE is_demo = 1')
    };
  }

  duplicateGroups(): DuplicateGroup[] {
    const rows = this.db
      .prepare('SELECT hash, group_concat(track_id) AS ids FROM audio_files WHERE hash IS NOT NULL GROUP BY hash HAVING COUNT(*) > 1')
      .all() as Row[];
    return rows.map((r) => ({ hash: String(r.hash), trackIds: String(r.ids).split(',') }));
  }

  versionGroups(): VersionGroup[] {
    const rows = this.db
      .prepare(
        `SELECT p.id, p.name, group_concat(t.id) AS ids FROM productions p JOIN tracks t ON t.production_id = p.id
         GROUP BY p.id HAVING COUNT(t.id) > 1 ORDER BY p.name`
      )
      .all() as Row[];
    return rows.map((r) => ({ productionId: String(r.id), name: String(r.name), trackIds: String(r.ids).split(',') }));
  }

  logImportError(path: string, message: string): void {
    this.db.prepare('INSERT INTO import_errors (path, message, created_at) VALUES (?, ?, ?)').run(path, message, now());
  }

  importErrors(limit = 200): Array<{ path: string; message: string; createdAt: string }> {
    return (this.db.prepare('SELECT * FROM import_errors ORDER BY id DESC LIMIT ?').all(limit) as Row[]).map((r) => ({
      path: String(r.path),
      message: String(r.message),
      createdAt: String(r.created_at)
    }));
  }

  clearImportErrors(): void {
    this.db.exec('DELETE FROM import_errors');
  }

  /** Removes demo tracks only. Never touches imported music records. */
  removeDemoData(): number {
    return transaction(this.db, () => {
      const ids = (this.db.prepare('SELECT id FROM tracks WHERE is_demo = 1').all() as Row[]).map((r) => String(r.id));
      if (!ids.length) return 0;
      const ph = ids.map(() => '?').join(',');
      // Remove set items that reference demo tracks first (ON DELETE RESTRICT protects real sets).
      this.db.prepare(`DELETE FROM set_items WHERE track_id IN (${ph})`).run(...ids);
      this.db.prepare(`DELETE FROM tracks WHERE id IN (${ph})`).run(...ids);
      return ids.length;
    });
  }

  recordExport(kind: string, path: string, report: unknown): void {
    this.db.prepare('INSERT INTO export_history (id, kind, path, created_at, report_json) VALUES (?, ?, ?, ?, ?)').run(randomUUID(), kind, path, now(), JSON.stringify(report));
  }

  exportHistory(limit = 30): Array<{ kind: string; path: string; createdAt: string }> {
    return (this.db.prepare('SELECT kind, path, created_at FROM export_history ORDER BY created_at DESC LIMIT ?').all(limit) as Row[]).map((r) => ({
      kind: String(r.kind),
      path: String(r.path),
      createdAt: String(r.created_at)
    }));
  }

  /** Deleting a track record is only allowed when no saved set references it. */
  deleteTrackRecord(id: string): { ok: boolean; reason?: string } {
    const used = Number((this.db.prepare('SELECT COUNT(*) AS c FROM set_items WHERE track_id = ?').get(id) as Row).c);
    if (used > 0) return { ok: false, reason: `Used in ${used} saved set item(s)` };
    this.db.prepare('DELETE FROM tracks WHERE id = ?').run(id);
    return { ok: true };
  }
}
