import { spawn } from 'node:child_process';
import { decodePcmMono } from './pcm';
import { ANALYSIS_VERSION, energyIndicator, estimateKey, estimateTempo, levels, waveform } from './dsp';
import type { GenreGuess } from './genre';
import { MODEL_RATE } from './genre';
import { guessGenre } from './genre-model';
import { PCM_DECODABLE, extOf } from '../library/naming';

export interface AnalysisOutput {
  durationSec: number;
  decoder: string;
  waveform: { pointsPerSecond: number; peaks: number[]; rms: number[]; lows: number[] };
  peakDb: number;
  rmsDb: number;
  audioStartSec: number;
  audioEndSec: number;
  bpm: { value: number; confidence: number } | null;
  firstBeatSec: number | null;
  key: { value: string; confidence: number; name: string } | null;
  energy: { value: number; confidence: number } | null;
  method: string;
  version: string;
  elapsedMs: number;
}

export function decodeWithFfmpeg(ffmpeg: string, path: string, rate = 11025): Promise<{ samples: Float32Array; sampleRate: number; durationSec: number }> {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpeg, ['-v', 'error', '-nostdin', '-i', path, '-vn', '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1'], {
      windowsHide: true
    });
    const chunks: Buffer[] = [];
    let err = '';
    p.stdout.on('data', (c: Buffer) => chunks.push(c));
    p.stderr.on('data', (c: Buffer) => (err += c.toString()));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg failed (${code}): ${err.slice(0, 300)}`));
      const buf = Buffer.concat(chunks);
      const samples = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4)).slice();
      resolve({ samples, sampleRate: rate, durationSec: samples.length / rate });
    });
  });
}

export async function decodeForAnalysis(path: string, ffmpeg: string | null, rate = 11025): Promise<{ samples: Float32Array; sampleRate: number; durationSec: number; decoder: string }> {
  const ext = extOf(path);
  if (PCM_DECODABLE.has(ext)) {
    try {
      const r = await decodePcmMono(path, rate);
      return { ...r, decoder: 'echolive-pcm' };
    } catch (err) {
      if (!ffmpeg) throw err;
    }
  }
  if (!ffmpeg) throw new Error(`Analysis of .${ext} needs FFmpeg (not found). Set its path in Settings.`);
  const r = await decodeWithFfmpeg(ffmpeg, path, rate);
  return { ...r, decoder: 'ffmpeg' };
}

/** Genre needs the high hats, so the file is decoded again at a higher rate than for tempo and key. */
export async function analyzeGenre(path: string, ffmpeg: string | null, modelDir: string): Promise<GenreGuess | null> {
  // FFmpeg resamples to exactly the model's rate. The built-in reader only divides by whole numbers, so it keeps full quality.
  const full = MODEL_RATE * 2;
  const { samples, sampleRate } = PCM_DECODABLE.has(extOf(path)) ? await decodeForAnalysis(path, ffmpeg, full) : await decodeForAnalysis(path, ffmpeg, MODEL_RATE);
  return guessGenre(samples, sampleRate, modelDir);
}

export async function analyzeFile(path: string, ffmpeg: string | null): Promise<AnalysisOutput> {
  const t0 = Date.now();
  const { samples, sampleRate, durationSec, decoder } = await decodeForAnalysis(path, ffmpeg);
  if (samples.length < sampleRate) throw new Error('Audio shorter than one second or empty');
  const wf = waveform(samples, sampleRate, 50);
  const lv = levels(samples, sampleRate, wf);
  const tempo = estimateTempo(samples, sampleRate);
  const key = estimateKey(samples, sampleRate);
  const energy = energyIndicator(lv.rmsDb, samples, sampleRate);
  return {
    durationSec,
    decoder,
    waveform: wf,
    ...lv,
    bpm: tempo ? { value: tempo.bpm, confidence: tempo.confidence } : null,
    firstBeatSec: tempo ? tempo.firstBeatSec : null,
    key: key ? { value: key.camelot, confidence: key.confidence, name: key.name } : null,
    energy: { value: energy.value, confidence: 0 },
    method: [decoder, tempo?.method ?? 'tempo-n/a', key?.method ?? 'key-n/a', energy.method].join(' | '),
    version: ANALYSIS_VERSION,
    elapsedMs: Date.now() - t0
  };
}
