import { Worker } from 'node:worker_threads';
import type { Repo } from '@core/database/repo';
import type { AnalysisProgress } from '@shared/types';
import type { AnalysisOutput } from '@core/analysis/analyze';

interface Pending {
  trackId: string;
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
  private nextJob = 1;
  private paused = false;
  private stats = { done: 0, failed: 0 };

  constructor(
    private repo: Repo,
    private workerPath: string,
    private getFfmpeg: () => string | null,
    private concurrency: number,
    private onProgress: (p: AnalysisProgress) => void,
    private onTrackDone: (trackId: string) => void
  ) {}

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

  enqueue(trackId: string, front = false): void {
    if (this.queued.has(trackId) || [...this.busy.values()].includes(trackId)) return;
    this.queued.add(trackId);
    if (front) this.queue.unshift({ trackId });
    else this.queue.push({ trackId });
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
    w.on('message', (msg: { trackId: string; ok: boolean; result?: AnalysisOutput; error?: string }) => this.handle(w, msg));
    w.on('error', (err: Error) => {
      const id = this.busy.get(w);
      if (id) {
        this.repo.setAnalysisState(id, 'error', err.message);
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
    while (!this.paused && this.queue.length && this.busy.size < this.concurrency) {
      const w = this.getWorker();
      if (!w) return;
      const job = this.queue.shift()!;
      this.queued.delete(job.trackId);
      const path = this.repo.trackPath(job.trackId);
      const track = this.repo.getTrack(job.trackId);
      if (!path || !track || track.fileStatus !== 'ok') continue;
      this.busy.set(w, job.trackId);
      this.repo.setAnalysisState(job.trackId, 'running');
      w.postMessage({ jobId: this.nextJob++, trackId: job.trackId, path, ffmpeg: this.getFfmpeg() });
    }
    this.emit();
  }

  private handle(w: Worker, msg: { trackId: string; ok: boolean; result?: AnalysisOutput; error?: string }): void {
    this.busy.delete(w);
    try {
      if (msg.ok && msg.result) {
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
