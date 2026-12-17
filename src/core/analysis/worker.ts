// worker_threads entry: runs CPU-heavy analysis outside the main process event loop.
import { parentPort } from 'node:worker_threads';
import { analyzeFile } from './analyze';

interface Job {
  jobId: number;
  trackId: string;
  path: string;
  ffmpeg: string | null;
}

parentPort?.on('message', async (job: Job) => {
  try {
    const result = await analyzeFile(job.path, job.ffmpeg);
    parentPort?.postMessage({ jobId: job.jobId, trackId: job.trackId, ok: true, result });
  } catch (err) {
    parentPort?.postMessage({ jobId: job.jobId, trackId: job.trackId, ok: false, error: (err as Error).message });
  }
});
