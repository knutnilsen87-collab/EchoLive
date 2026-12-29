// Measured audio analysis on a mono signal. Pure functions, no I/O, deterministic.
// Every estimate returns the method name so the UI can show how a value was obtained.

export const ANALYSIS_VERSION = 'echolive-dsp-1.2';

export interface WaveformResult {
  pointsPerSecond: number;
  peaks: number[];
  rms: number[];
  lows: number[];
}

export interface LevelResult {
  peakDb: number;
  rmsDb: number;
  audioStartSec: number;
  audioEndSec: number;
}

export interface TempoResult {
  bpm: number;
  confidence: number; // 0..1 salience of the winning tempo relative to alternatives (not a probability)
  firstBeatSec: number;
  method: string;
}

export interface KeyResult {
  camelot: string;
  name: string;
  confidence: number; // 0..1 margin between best and second-best key correlation
  method: string;
  /** Measured tuning offset from A440 in cents (optional for older results). */
  tuningCents?: number;
}

const db = (v: number) => (v > 0 ? 20 * Math.log10(v) : -120);

export function waveform(x: Float32Array, fs: number, pointsPerSecond = 50): WaveformResult {
  const hop = fs / pointsPerSecond;
  const n = Math.max(1, Math.floor(x.length / hop));
  const peaks = new Array<number>(n);
  const rms = new Array<number>(n);
  const lows = new Array<number>(n);
  const a = Math.exp((-2 * Math.PI * 180) / fs); // one-pole low-pass ~180 Hz
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.floor(i * hop);
    const e = Math.min(x.length, Math.floor((i + 1) * hop));
    let pk = 0;
    let sq = 0;
    let lsq = 0;
    for (let j = s; j < e; j++) {
      const v = x[j];
      const av = v < 0 ? -v : v;
      if (av > pk) pk = av;
      sq += v * v;
      lp = (1 - a) * v + a * lp;
      lsq += lp * lp;
    }
    const len = Math.max(1, e - s);
    peaks[i] = Math.min(1, pk);
    rms[i] = Math.min(1, Math.sqrt(sq / len) * 1.414);
    lows[i] = Math.min(1, Math.sqrt(lsq / len) * 2.0);
  }
  return { pointsPerSecond, peaks, rms, lows };
}

export function levels(x: Float32Array, fs: number, wf: WaveformResult): LevelResult {
  let peak = 0;
  let sq = 0;
  for (let i = 0; i < x.length; i++) {
    const v = Math.abs(x[i]);
    if (v > peak) peak = v;
    sq += x[i] * x[i];
  }
  const rmsAll = Math.sqrt(sq / Math.max(1, x.length));
  // Audible region: first/last waveform bucket above -30 dB relative to the loudest bucket.
  const maxRms = Math.max(1e-9, ...wf.rms);
  const thr = maxRms * Math.pow(10, -30 / 20);
  let first = wf.rms.findIndex((v) => v >= thr);
  let last = wf.rms.length - 1;
  while (last > 0 && wf.rms[last] < thr) last--;
  if (first < 0) first = 0;
  return {
    peakDb: Math.round(db(peak) * 10) / 10,
    rmsDb: Math.round(db(rmsAll) * 10) / 10,
    audioStartSec: Math.round((first / wf.pointsPerSecond) * 100) / 100,
    audioEndSec: Math.round(((last + 1) / wf.pointsPerSecond) * 100) / 100 || x.length / fs
  };
}

/** Onset strength envelope: half-wave rectified log-energy flux of full band + low band. */
export function onsetEnvelope(x: Float32Array, fs: number, frameRate = 200): { env: Float32Array; frameRate: number } {
  const hop = Math.max(1, Math.round(fs / frameRate));
  const fr = fs / hop;
  const n = Math.floor(x.length / hop);
  const env = new Float32Array(n);
  const aLow = Math.exp((-2 * Math.PI * 150) / fs);
  let lp = 0;
  let prevE = 0;
  let prevL = 0;
  for (let i = 0; i < n; i++) {
    let e = 0;
    let l = 0;
    const s = i * hop;
    for (let j = s; j < s + hop; j++) {
      const v = x[j];
      e += v * v;
      lp = (1 - aLow) * v + aLow * lp;
      l += lp * lp;
    }
    const le = Math.log(1e-9 + e);
    const ll = Math.log(1e-9 + l);
    const d = Math.max(0, le - prevE) + 1.5 * Math.max(0, ll - prevL);
    env[i] = i === 0 ? 0 : d;
    prevE = le;
    prevL = ll;
  }
  // Remove slow trend (local mean over ~1 s) and normalise.
  const w = Math.round(fr);
  const out = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += env[i];
    if (i >= w) sum -= env[i - w];
    const mean = sum / Math.min(i + 1, w);
    out[i] = Math.max(0, env[i] - mean);
  }
  let mx = 0;
  for (let i = 0; i < n; i++) if (out[i] > mx) mx = out[i];
  if (mx > 0) for (let i = 0; i < n; i++) out[i] /= mx;
  return { env: out, frameRate: fr };
}

function interp(a: Float32Array | number[], pos: number): number {
  const i = Math.floor(pos);
  const f = pos - i;
  if (i < 0 || i + 1 >= a.length) return 0;
  return a[i] * (1 - f) + a[i + 1] * f;
}

/**
 * Tempo estimate: autocorrelation of the onset envelope, scored with a comb over 1..4 beat multiples,
 * searched at 0.05 BPM resolution between 70 and 180 BPM and folded into 88..175 BPM.
 */
export function estimateTempo(x: Float32Array, fs: number): TempoResult | null {
  const { env, frameRate } = onsetEnvelope(x, fs);
  if (env.length < frameRate * 8) return null; // need at least ~8 s
  // Analyse up to 150 s from the middle of the track (skips long intros/outros).
  const span = Math.min(env.length, Math.round(frameRate * 150));
  const start = Math.max(0, Math.floor((env.length - span) / 2));
  const seg = env.subarray(start, start + span);
  const maxLag = Math.ceil(((frameRate * 60) / 70) * 4) + 2;
  const ac = new Float32Array(maxLag + 1);
  let mean = 0;
  for (let i = 0; i < seg.length; i++) mean += seg[i];
  mean /= seg.length;
  const z = new Float32Array(seg.length);
  for (let i = 0; i < seg.length; i++) z[i] = seg[i] - mean;
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i + lag < z.length; i++) s += z[i] * z[i + lag];
    ac[lag] = s / (z.length - lag);
  }
  let best = 0;
  let bestScore = -Infinity;
  const scores: number[] = [];
  for (let bpm = 70; bpm <= 180; bpm += 0.05) {
    const period = (frameRate * 60) / bpm;
    let s = 0;
    for (let k = 1; k <= 4; k++) s += interp(ac, period * k) / k;
    // half-beat (offbeat hats) support
    s += 0.25 * interp(ac, period / 2);
    scores.push(s);
    if (s > bestScore) {
      bestScore = s;
      best = bpm;
    }
  }
  if (!(bestScore > 0)) return null;
  // Octave folding toward the dance range.
  let bpm = best;
  while (bpm < 88) bpm *= 2;
  while (bpm > 175) bpm /= 2;
  // Refinement: the short-lag comb above is coarse (integer-lag interpolation biases it slightly).
  // A phase-aligned beat comb across the whole segment (hundreds of beats) resolves 0.01 BPM.
  bpm = refineTempo(seg, frameRate, bpm);
  const sorted = [...scores].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const confidence = Math.max(0, Math.min(1, (bestScore - median) / (Math.abs(bestScore) + 1e-9)));
  const firstBeatSec = beatPhase(env, frameRate, bpm);
  return { bpm: Math.round(bpm * 100) / 100, confidence: Math.round(confidence * 100) / 100, firstBeatSec, method: 'onset-autocorrelation-comb' };
}

/** Fine tempo search (±0.6 BPM, 0.01 steps) maximising mean onset strength on a phase-aligned beat grid. */
export function refineTempo(env: Float32Array, frameRate: number, bpm0: number): number {
  let best = bpm0;
  let bestScore = -Infinity;
  for (let i = -60; i <= 60; i++) {
    const bpm = bpm0 + i * 0.01;
    const period = (frameRate * 60) / bpm;
    const steps = Math.max(16, Math.round(period));
    let sc = -Infinity;
    for (let st = 0; st < steps; st++) {
      const off = (st / steps) * period;
      let sum = 0;
      let n = 0;
      for (let p = off; p < env.length - 1; p += period) {
        sum += interp(env, p);
        n++;
      }
      if (n && sum / n > sc) sc = sum / n;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = bpm;
    }
  }
  return best;
}

/** Phase of the beat grid: offset that maximises onset energy on beat positions over the full track. */
export function beatPhase(env: Float32Array, frameRate: number, bpm: number): number {
  const period = (frameRate * 60) / bpm;
  const steps = Math.max(8, Math.round(period));
  let bestOff = 0;
  let bestSum = -1;
  for (let s = 0; s < steps; s++) {
    const off = (s / steps) * period;
    let sum = 0;
    for (let p = off; p < env.length; p += period) sum += interp(env, p);
    if (sum > bestSum) {
      bestSum = sum;
      bestOff = off;
    }
  }
  return Math.round((bestOff / frameRate) * 1000) / 1000;
}

// ---------------------------------------------------------------- key

export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ar = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci;
        const ai = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j + len / 2] = re[i + j] - ar;
        im[i + j + len / 2] = im[i + j] - ai;
        re[i + j] += ar;
        im[i + j] += ai;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

export function chromagram(x: Float32Array, fs: number, size = 4096, tuning = 0): number[] {
  const chroma = new Array(12).fill(0);
  const win = new Float64Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const binPc: number[] = [];
  const binW: number[] = [];
  for (let k = 0; k < size / 2; k++) {
    const f = (k * fs) / size;
    if (f < 60 || f > 2000) {
      binPc.push(-1);
      binW.push(0);
      continue;
    }
    const midi = 69 + 12 * Math.log2(f / 440) - tuning;
    const nearest = Math.round(midi);
    // Only bins close to a semitone centre contribute (reduces smearing).
    const dev = Math.abs(midi - nearest);
    binPc.push(((nearest % 12) + 12) % 12);
    binW.push(dev < 0.35 ? 1 - dev / 0.35 : 0);
  }
  const frames = Math.floor(x.length / size);
  const stride = Math.max(1, Math.floor(frames / 400)); // cap work at ~400 frames
  for (let fi = 0; fi < frames; fi += stride) {
    const off = fi * size;
    for (let i = 0; i < size; i++) {
      re[i] = x[off + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    const frame = new Array(12).fill(0);
    for (let k = 0; k < size / 2; k++) {
      if (binPc[k] < 0 || binW[k] === 0) continue;
      frame[binPc[k]] += Math.sqrt(re[k] * re[k] + im[k] * im[k]) * binW[k];
    }
    const sum = frame.reduce((a, b) => a + b, 0);
    if (sum > 0) for (let p = 0; p < 12; p++) chroma[p] += frame[p] / sum;
  }
  return chroma;
}

// Krumhansl-Kessler key profiles
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
// Camelot by pitch class (C=0)
const CAMELOT_MAJ = ['8B', '3B', '10B', '5B', '12B', '7B', '2B', '9B', '4B', '11B', '6B', '1B'];
const CAMELOT_MIN = ['5A', '12A', '7A', '2A', '9A', '4A', '11A', '6A', '1A', '8A', '3A', '10A'];

function corr(a: number[], b: number[]): number {
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0;
  let da = 0;
  let dbb = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    dbb += (b[i] - mb) ** 2;
  }
  return num / Math.sqrt(da * dbb + 1e-12);
}

export function estimateKey(x: Float32Array, fs: number): KeyResult | null {
  if (x.length < fs * 10) return null;
  // Compensate for productions not tuned to A440 (measured from spectral peaks).
  const tuning = estimateTuning(spectralPeaks(x, fs, 4096, 55, 2500));
  const chroma = chromagram(x, fs, 4096, tuning);
  if (chroma.every((v) => v === 0)) return null;
  const results: Array<{ score: number; tonic: number; minor: boolean }> = [];
  for (let tonic = 0; tonic < 12; tonic++) {
    const rot = (p: number[]) => p.map((_, i) => p[(i - tonic + 12) % 12]);
    results.push({ score: corr(chroma, rot(MAJOR)), tonic, minor: false });
    results.push({ score: corr(chroma, rot(MINOR)), tonic, minor: true });
  }
  results.sort((a, b) => b.score - a.score);
  const best = results[0];
  const margin = best.score - results[1].score;
  return {
    camelot: best.minor ? CAMELOT_MIN[best.tonic] : CAMELOT_MAJ[best.tonic],
    name: `${NOTE[best.tonic]}${best.minor ? 'm' : ''}`,
    confidence: Math.round(Math.max(0, Math.min(1, margin * 5)) * 100) / 100,
    method: 'tuned-chroma-krumhansl-kessler',
    tuningCents: Math.round(tuning * 100)
  };
}

/**
 * Energy indicator 0..10 from measured loudness (RMS dBFS) and onset density.
 * It is a coarse measured estimate, not a perceptual "energy" model.
 */
export function energyIndicator(rmsDb: number, x: Float32Array, fs: number): { value: number; method: string } {
  const loud = Math.max(0, Math.min(1, (rmsDb + 26) / 18)); // -26 dBFS -> 0, -8 dBFS -> 1
  const { env } = onsetEnvelope(x, fs, 100);
  let strong = 0;
  for (let i = 0; i < env.length; i++) if (env[i] > 0.25) strong++;
  const density = Math.max(0, Math.min(1, strong / Math.max(1, env.length) / 0.08));
  return { value: Math.round((loud * 0.6 + density * 0.4) * 100) / 10, method: 'rms-loudness+onset-density' };
}

// ---------------------------------------------------------------- tuning

/** Spectral peaks per frame (local maxima above the frame median), as [frequency Hz, log-magnitude]. */
function spectralPeaks(x: Float32Array, fs: number, size: number, fmin: number, fmax: number): Array<Array<[number, number]>> {
  const win = new Float64Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const mag = new Float64Array(size / 2);
  const frames = Math.floor(x.length / size);
  const stride = Math.max(1, Math.floor(frames / 400));
  const kmin = Math.max(2, Math.floor((fmin * size) / fs));
  const kmax = Math.min(size / 2 - 2, Math.ceil((fmax * size) / fs));
  const out: Array<Array<[number, number]>> = [];
  for (let fi = 0; fi < frames; fi += stride) {
    const off = fi * size;
    for (let i = 0; i < size; i++) {
      re[i] = x[off + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k < size / 2; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    const band = Array.from(mag.subarray(kmin, kmax + 1)).sort((a, b) => a - b);
    const floor = band[Math.floor(band.length / 2)] * 2 + 1e-9;
    const peaks: Array<[number, number]> = [];
    for (let k = kmin; k <= kmax; k++) {
      const m = mag[k];
      if (m <= floor || m < mag[k - 1] || m < mag[k + 1]) continue;
      // parabolic interpolation on log magnitude for sub-bin frequency
      const a = Math.log(mag[k - 1] + 1e-12), b = Math.log(m + 1e-12), c = Math.log(mag[k + 1] + 1e-12);
      const d = a - 2 * b + c;
      const p = d !== 0 ? (0.5 * (a - c)) / d : 0;
      peaks.push([((k + p) * fs) / size, Math.log1p(m / floor)]);
    }
    out.push(peaks);
  }
  return out;
}

/** Tuning offset in semitones (-0.5..0.5) from the weighted circular mean of peak deviations. */
function estimateTuning(frames: Array<Array<[number, number]>>): number {
  let sx = 0;
  let sy = 0;
  for (const peaks of frames)
    for (const [f, w] of peaks) {
      const midi = 69 + 12 * Math.log2(f / 440);
      const ang = 2 * Math.PI * (midi - Math.round(midi));
      sx += w * Math.cos(ang);
      sy += w * Math.sin(ang);
    }
  if (sx === 0 && sy === 0) return 0;
  return Math.atan2(sy, sx) / (2 * Math.PI);
}
