import { promises as fs } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { parseFile } from 'music-metadata';
import type { Repo, NewTrackInput } from '../database/repo';
import type { ScanProgress } from '@shared/types';
import { CHROMIUM_DECODABLE, PCM_DECODABLE, extOf, isAudioFile, parseFileName, toCamelot } from './naming';

export interface ScanOptions {
  rootId: string | null;
  ownProductionRoots: string[];
  artworkDir: string;
  /** Files modified more recently than this are re-checked for size stability. */
  stabilityWindowMs?: number;
  stabilityProbeMs?: number;
  onProgress?: (p: ScanProgress) => void;
  onTrackAdded?: (trackId: string) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Recursively lists audio files. Symlinks/junctions are not followed, so loops cannot occur. */
export async function listAudioFiles(root: string, shouldStop: () => boolean = () => false): Promise<string[]> {
  const out: string[] = [];
  const stack = [resolve(root)];
  const seen = new Set<string>();
  while (stack.length) {
    if (shouldStop()) break;
    const dir = stack.pop()!;
    let real: string;
    try {
      real = await fs.realpath(dir);
    } catch {
      continue;
    }
    if (seen.has(real.toLowerCase())) continue;
    seen.add(real.toLowerCase());
    let entries: import('node:fs').Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name.startsWith('.') || e.name === '$RECYCLE.BIN' || e.name === 'System Volume Information') continue;
        stack.push(p);
      } else if (e.isFile() && isAudioFile(e.name) && !e.name.startsWith('._')) {
        out.push(p);
      }
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

export class LibraryScanner {
  private paused = false;
  private cancelled = false;
  progress: ScanProgress = blankProgress();

  constructor(private repo: Repo) {}

  pause(): void {
    this.paused = true;
    this.emit({ state: 'paused' });
  }
  resume(): void {
    this.paused = false;
    this.emit({ state: 'scanning' });
  }
  cancel(): void {
    this.cancelled = true;
    this.paused = false;
  }
  get running(): boolean {
    return this.progress.state === 'scanning' || this.progress.state === 'paused';
  }

  private opts: ScanOptions | null = null;
  private emit(patch: Partial<ScanProgress>): void {
    this.progress = { ...this.progress, ...patch };
    this.opts?.onProgress?.(this.progress);
  }

  /** Scan a folder or a list of explicit files. Read-only with respect to the music files. */
  async scan(target: { folder?: string; files?: string[] }, opts: ScanOptions): Promise<ScanProgress> {
    this.opts = opts;
    this.cancelled = false;
    this.paused = false;
    this.progress = { ...blankProgress(), state: 'scanning', folderPath: target.folder ?? null, message: 'Listing files…' };
    this.emit({});
    const files = target.files ?? (await listAudioFiles(target.folder!, () => this.cancelled));
    this.emit({ discovered: files.length, message: null });

    const seenInRoot = new Set<string>();
    for (const file of files) {
      while (this.paused && !this.cancelled) await sleep(150);
      if (this.cancelled) {
        this.emit({ state: 'cancelled', currentFile: null, message: 'Scan cancelled. Already imported tracks were kept.' });
        return this.progress;
      }
      this.emit({ currentFile: basename(file) });
      seenInRoot.add(file);
      try {
        await this.processFile(file, opts);
      } catch (err) {
        this.repo.logImportError(file, (err as Error).message);
        this.emit({ errors: this.progress.errors + 1 });
      }
      this.emit({ processed: this.progress.processed + 1 });
    }

    // Files we know about under this root that were not found: mark missing (never delete records).
    if (target.folder && opts.rootId) {
      const known = this.repo.db.prepare('SELECT track_id, path FROM audio_files WHERE root_id = ?').all(opts.rootId) as Array<{ track_id: string; path: string }>;
      for (const k of known) {
        if (!seenInRoot.has(k.path)) {
          const exists = await fs.stat(k.path).then(() => true, () => false);
          if (!exists) this.repo.setFileStatus(k.track_id, 'missing');
        }
      }
      this.repo.updateFolder(opts.rootId, { lastScanAt: new Date().toISOString() });
    }
    this.emit({ state: 'done', currentFile: null, message: summary(this.progress) });
    return this.progress;
  }

  private async processFile(file: string, opts: ScanOptions): Promise<void> {
    let st = await fs.stat(file);
    const window = opts.stabilityWindowMs ?? 10_000;
    if (Date.now() - st.mtimeMs < window) {
      // Possibly still being written (e.g. a Reason export in progress). Check that size is stable.
      await sleep(opts.stabilityProbeMs ?? 1500);
      const st2 = await fs.stat(file);
      if (st2.size !== st.size || st2.mtimeMs !== st.mtimeMs || st2.size === 0) {
        this.emit({ unstable: this.progress.unstable + 1 });
        return;
      }
      st = st2;
    }
    const existing = this.repo.findFileByPath(file);
    if (existing && existing.sizeBytes === st.size && Math.abs(existing.mtimeMs - st.mtimeMs) < 1) {
      this.repo.markSeen(existing.id, 'ok');
      this.emit({ skipped: this.progress.skipped + 1 });
      return;
    }
    const input = await readTrackInput(file, st, opts);
    if (existing) {
      this.repo.updateFileFacts(existing.trackId, input);
      this.emit({ updated: this.progress.updated + 1 });
      await writeArtwork(file, existing.trackId, opts.artworkDir);
      opts.onTrackAdded?.(existing.trackId);
    } else {
      const id = this.repo.insertTrack(input);
      this.emit({ added: this.progress.added + 1 });
      if (input.hasArtwork) await writeArtwork(file, id, opts.artworkDir);
      opts.onTrackAdded?.(id);
    }
  }
}

function blankProgress(): ScanProgress {
  return { state: 'idle', folderPath: null, discovered: 0, processed: 0, added: 0, updated: 0, skipped: 0, unstable: 0, errors: 0, currentFile: null, message: null };
}

function summary(p: ScanProgress): string {
  const parts = [`${p.added} added`, `${p.updated} updated`, `${p.skipped} unchanged`];
  if (p.unstable) parts.push(`${p.unstable} still being written (will retry)`);
  if (p.errors) parts.push(`${p.errors} errors`);
  return parts.join(' · ');
}

export async function readTrackInput(file: string, st: { size: number; mtimeMs: number }, opts: { rootId: string | null; ownProductionRoots: string[] }): Promise<NewTrackInput> {
  const format = extOf(file);
  const fileName = basename(file);
  const parsed = parseFileName(fileName);
  let meta: Awaited<ReturnType<typeof parseFile>> | null = null;
  let metaError: string | null = null;
  try {
    meta = await parseFile(file, { duration: true, skipCovers: false });
  } catch (err) {
    metaError = (err as Error).message;
  }
  const common = meta?.common;
  const fmt = meta?.format;
  const tagBpm = common?.bpm && common.bpm > 40 && common.bpm < 250 ? common.bpm : null;
  const own = opts.ownProductionRoots.some((r) => r && file.toLowerCase().startsWith(r.toLowerCase()));
  const playable = !metaError && (CHROMIUM_DECODABLE.has(format) || PCM_DECODABLE.has(format));
  return {
    path: file,
    fileName,
    format,
    codec: fmt?.codec ?? null,
    sizeBytes: st.size,
    mtimeMs: st.mtimeMs,
    sampleRate: fmt?.sampleRate ?? null,
    bitDepth: fmt?.bitsPerSample ?? null,
    channels: fmt?.numberOfChannels ?? null,
    bitrate: fmt?.bitrate ?? null,
    hasArtwork: !!common?.picture?.length,
    playable,
    rootId: opts.rootId,
    title: common?.title?.trim() || parsed.title,
    artist: common?.artist?.trim() || parsed.artist || (own ? 'Echo Groove' : ''),
    album: common?.album ?? '',
    genre: (common?.genres ?? (common as { genre?: string[] } | undefined)?.genre ?? []).join(', '),
    comment: ((common?.comments ?? (common as { comment?: unknown[] } | undefined)?.comment ?? []) as Array<string | { text?: string }>).map((c) => (typeof c === 'string' ? c : (c.text ?? ''))).join(' ').slice(0, 500),
    durationSec: fmt?.duration ?? 0,
    bpm: tagBpm,
    key: toCamelot(common?.key ?? null),
    isOwnProduction: own,
    versionLabel: parsed.versionLabel,
    productionName: parsed.productionName,
    status: metaError ? 'corrupt' : undefined
  };
}

async function writeArtwork(file: string, trackId: string, artworkDir: string): Promise<void> {
  try {
    const meta = await parseFile(file, { duration: false, skipCovers: false });
    const pic = meta.common.picture?.[0];
    if (!pic) return;
    await fs.mkdir(artworkDir, { recursive: true });
    await fs.writeFile(join(artworkDir, `${trackId}.img`), pic.data);
  } catch {
    // artwork is optional
  }
}
