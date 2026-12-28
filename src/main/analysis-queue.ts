import { Worker } from 'node:worker_threads';
import type { Repo } from '@core/database/repo';
import type { AnalysisProgress } from '@shared/types';
import type { AnalysisOutput } from '@core/analysis/analyze';
import { GENRE_METHOD, GENRE_VERSION, type GenreGuess } from '@core/analysis/genre';

interface Pending {
  trackId: string;
  genreOnly: boolean;
}

interface Reply {
  trackId: string;
  ok: boolean;
  result?: AnalysisOutput;
  genre?: GenreGuess | null; // null = listened, but recognised nothing
  genreError?: string;
  error?: string;
}

/**
 * Bounded-concurrency background analysis in worker threads. Never runs on the audio path
 * (audio lives in the renderer). Can be paused, e.g. while performing.
 */
export class AnalysisQueue {
  private workers: Worker[] = [];
  private busy = new Map<Worker, string>();
  private queue: Pending[] = [];
  private queued = new Set<string>();
  private genreOnly = new Set<string>(); // running jobs that must not touch the analysis state
  private genreFailed = new Set<string>(); // not tried again before the next start
  private nextJob = 1;
  private started = false; // nothing runs until the first screen is up
  private paused = false;
  private stats = { done: 0, failed: 0 };

  constructor(
    private repo: Repo,
    private workerPath: string,
    private modelDir: string,
    private getFfmpeg: () => string | null,
    private concurrency: number,
    private onProgress: (p: AnalysisProgress) => void,
    private onTrackDone: (trackId: string) => void
  ) {}

  /** Allows work to begin. Jobs queued before this wait. */
  start(): void {
    this.started = true;
    this.pump();
  }

  setConcurrency(n: number): void {
    this.concurrency = Math.max(1, Math.min(4, n));
    this.pump();
  }

  setPaused(p: boolean): void {
    this.paused = p;
    this.emit();
    if (!p) this.pump();
  }

  enqueuePending(): void {
    for (const id of this.repo.pendingAnalysis(100000)) this.enqueue(id);
  }

  /** Listens to tracks that have no genre. BPM, key and waveform are left as they are. */
  enqueueMissingGenres(): void {
    for (const id of this.repo.tracksNeedingGenre(GENRE_VERSION)) if (!this.genreFailed.has(id)) this.enqueue(id, false, true);
  }

  enqueue(trackId: string, front = false, genreOnly = false): void {
    // A full analysis includes the genre, so it takes over from a waiting genre-only job.
    if (!genreOnly) for (const p of this.queue) if (p.trackId === trackId) p.genreOnly = false;
    if (this.queued.has(trackId) || [...this.busy.values()].includes(trackId)) return;
    this.queued.add(trackId);
    if (front) this.queue.unshift({ trackId, genreOnly });
    else this.queue.push({ trackId, genreOnly });
    this.emit();
    this.pump();
  }

  progress(): AnalysisProgress {
    return {
      queued: this.queue.length,
      running: this.busy.size,
      done: this.stats.done,
      failed: this.stats.failed,
      currentTrackId: [...this.busy.values()][0] ?? null,
      paused: this.paused
    };
  }

  private emit(): void {
    this.onProgress(this.progress());
  }

  private getWorker(): Worker | null {
    const idle = this.workers.find((w) => !this.busy.has(w));
    if (idle) return idle;
    if (this.workers.length >= this.concurrency) return null;
    const w = new Worker(this.workerPath);
    w.on('message', (msg: Reply) => this.handle(w, msg));
    w.on('error', (err: Error) => {
      const id = this.busy.get(w);
      if (id) {
        if (this.genreOnly.delete(id)) this.genreFailed.add(id);
        else this.repo.setAnalysisState(id, 'error', err.message);
        this.stats.failed++;
      }
      this.busy.delete(w);
      this.workers = this.workers.filter((x) => x !== w);
      this.emit();
      this.pump();
    });
    w.unref();
    this.workers.push(w);
    return w;
  }

  private pump(): void {
    while (this.started && !this.paused && this.queue.length && this.busy.size < this.concurrency) {
      const w = this.getWorker();
      if (!w) return;
      const job = this.queue.shift()!;
      this.queued.delete(job.trackId);
      const path = this.repo.trackPath(job.trackId);
      const track = this.repo.getTrack(job.trackId);
      if (!path || !track || track.fileStatus !== 'ok') continue;
      this.busy.set(w, job.trackId);
      if (job.genreOnly) this.genreOnly.add(job.trackId);
      else this.repo.setAnalysisState(job.trackId, 'running');
      const wantsGenre = track.genreSource === 'unknown' || track.genreSource === 'estimated';
      w.postMessage({ jobId: this.nextJob++, trackId: job.trackId, path, ffmpeg: this.getFfmpeg(), modelDir: this.modelDir, scope: job.genreOnly ? 'genre' : wantsGenre ? 'all' : 'basic' });
    }
    this.emit();
  }

  private handle(w: Worker, msg: Reply): void {
    this.busy.delete(w);
    this.genreOnly.delete(msg.trackId);
    try {
      if (msg.genre !== undefined) this.repo.applyGenre(msg.trackId, msg.genre, GENRE_METHOD, GENRE_VERSION);
      if (msg.genreError) {
        this.genreFailed.add(msg.trackId);
        console.warn(`Genre: ${msg.genreError}`);
      }
      if (msg.ok && !msg.result) {
        if (msg.genreError) this.stats.failed++;
        else this.stats.done++;
      } else if (msg.ok && msg.result) {
        const r = msg.result;
        this.repo.saveWaveform({ trackId: msg.trackId, pointsPerSecond: r.waveform.pointsPerSecond, peaks: r.waveform.peaks, rms: r.waveform.rms, lows: r.waveform.lows, durationSec: r.durationSec });
        this.repo.applyAnalysis(msg.trackId, {
          durationSec: r.durationSec,
          bpm: r.bpm,
          key: r.key,
          energy: r.energy,
          peakDb: r.peakDb,
          rmsDb: r.rmsDb,
          audioStartSec: r.audioStartSec,
          audioEndSec: r.audioEndSec,
          firstBeatSec: r.firstBeatSec,
          method: r.method,
          version: r.version
        });
        this.stats.done++;
      } else {
        const unsupported = /needs FFmpeg|Unsupported/i.test(msg.error ?? '');
        this.repo.setAnalysisState(msg.trackId, unsupported ? 'unsupported' : 'error', msg.error ?? 'Unknown analysis error');
        this.stats.failed++;
      }
    } catch (err) {
      this.repo.setAnalysisState(msg.trackId, 'error', (err as Error).message);
      this.stats.failed++;
    }
    this.onTrackDone(msg.trackId);
    this.pump();
  }

  async dispose(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.terminate()));
    this.workers = [];
  }
}
