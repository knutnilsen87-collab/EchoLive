// worker_threads entry: runs CPU-heavy analysis outside the main process event loop.
import { parentPort } from 'node:worker_threads';
import { analyzeFile, analyzeGenre } from './analyze';
import type { GenreGuess } from './genre';

interface Job {
  jobId: number;
  trackId: string;
  path: string;
  ffmpeg: string | null;
  modelDir: string;
  /** Everything, everything and genre, or genre alone for a track that is already analysed. */
  scope: 'basic' | 'all' | 'genre';
}

parentPort?.on('message', async (job: Job) => {
  try {
    const result = job.scope === 'genre' ? undefined : await analyzeFile(job.path, job.ffmpeg);
    let genre: GenreGuess | null | undefined;
    let genreError: string | undefined;
    if (job.scope !== 'basic') {
      try {
        genre = await analyzeGenre(job.path, job.ffmpeg, job.modelDir);
      } catch (err) {
        genreError = (err as Error).message; // BPM and key are still good
      }
    }
    parentPort?.postMessage({ jobId: job.jobId, trackId: job.trackId, ok: true, result, genre, genreError });
  } catch (err) {
    parentPort?.postMessage({ jobId: job.jobId, trackId: job.trackId, ok: false, error: (err as Error).message });
  }
});
