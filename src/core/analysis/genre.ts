import { fft } from './dsp';

// Genre from sound. The listening is done by a trained model (MAEST, see assets/genre/README.md);
// this file prepares the audio for it and turns its 400 style scores into one everyday genre name.

/** Stored per track, so tracks are listened to again when the model or the rules below change. */
export const GENRE_VERSION = 'maest-30s-pw-2/r1';
export const GENRE_METHOD = 'maest-400-styles';

export const MODEL_RATE = 16000;
export const BANDS = 96;
export const WINDOW_FRAMES = 1876; // 30 seconds
const MEL_MEAN = 2.06755686098554;
const MEL_STD = 1.268292820667291;
const FRAME = 512;
const HOP = 256;
const WINDOW_SAMPLES = (WINDOW_FRAMES - 1) * HOP + FRAME;

export interface GenreGuess {
  genre: string;
  /** Mean model score 0..1. A ranking, not the chance of being right. */
  confidence: number;
  /** Second suggestion, when it was nearly as strong. */
  alternative: string | null;
}

// ---------------------------------------------------------------- audio -> model input

const slaneyHz = (mel: number) => (mel < 15 ? (mel * 200) / 3 : 1000 * Math.exp((mel - 15) * (Math.log(6.4) / 27)));
const slaneyMel = (hz: number) => (hz < 1000 ? (hz * 3) / 200 : 15 + Math.log(hz / 1000) / (Math.log(6.4) / 27));

/** Triangular mel filters 0..8 kHz with unit area, as [first bin, weights]. */
const FILTERS: Array<[number, Float64Array]> = (() => {
  const top = slaneyMel(MODEL_RATE / 2);
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => slaneyHz((top * i) / (BANDS + 1)));
  const binHz = MODEL_RATE / FRAME;
  return Array.from({ length: BANDS }, (_, b) => {
    const [lo, mid, hi] = [edges[b], edges[b + 1], edges[b + 2]];
    const first = Math.ceil(lo / binHz);
    const last = Math.min(FRAME / 2, Math.floor(hi / binHz));
    const w = new Float64Array(Math.max(0, last - first + 1));
    for (let k = first; k <= last; k++) {
      const f = k * binHz;
      w[k - first] = ((f < mid ? (f - lo) / (mid - lo) : (hi - f) / (hi - mid)) * 2) / (hi - lo);
    }
    return [first, w];
  });
})();

const WINDOW = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));

/** Log-compressed mel bands, one row of 96 per 16 ms, in the form the model was trained on. */
export function melFrames(x: Float32Array, frames: number): Float32Array {
  const out = new Float32Array(frames * BANDS);
  const re = new Float64Array(FRAME);
  const im = new Float64Array(FRAME);
  for (let t = 0; t < frames; t++) {
    for (let i = 0; i < FRAME; i++) {
      re[i] = (x[t * HOP + i] ?? 0) * WINDOW[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let b = 0; b < BANDS; b++) {
      const [first, w] = FILTERS[b];
      let e = 0;
      for (let k = 0; k < w.length; k++) e += w[k] * (re[first + k] ** 2 + im[first + k] ** 2);
      out[t * BANDS + b] = Math.log10(1 + 10000 * e);
    }
  }
  return out;
}

/** `count` samples at 16 kHz starting at `startSec`, band-limited (windowed sinc) so high hats do not fold down. */
export function resampleAt(x: Float32Array, fs: number, startSec: number, count: number): Float32Array {
  const out = new Float32Array(count);
  const step = fs / MODEL_RATE;
  const start = Math.round(startSec * fs);
  if (step === 1) {
    out.set(x.subarray(start, start + count));
    return out;
  }
  const cut = Math.min(1, 1 / step) * 0.95;
  const half = Math.ceil(16 / cut);
  for (let i = 0; i < count; i++) {
    const pos = start + i * step;
    const mid = Math.floor(pos);
    let s = 0;
    for (let j = Math.max(0, mid - half + 1); j <= Math.min(x.length - 1, mid + half); j++) {
      const d = pos - j;
      const p = Math.PI * d * cut;
      s += x[j] * (Math.abs(p) < 1e-9 ? 1 : Math.sin(p) / p) * (0.5 + 0.5 * Math.cos((Math.PI * d) / half));
    }
    out[i] = s * cut;
  }
  return out;
}

/** Where to listen: `max` excerpts of 30 seconds spread over the track, without the bare intro and outro. */
export function excerptStarts(durationSec: number, max = 4): number[] {
  const len = WINDOW_SAMPLES / MODEL_RATE;
  if (durationSec <= len) return [0];
  const margin = Math.min(durationSec * 0.1, (durationSec - len) / 2);
  const room = durationSec - 2 * margin - len;
  const count = Math.min(max, Math.floor(room / (len / 2)) + 1);
  return Array.from({ length: count }, (_, i) => margin + (count > 1 ? (room * i) / (count - 1) : room / 2));
}

/** One excerpt in the form the model was trained on. A track shorter than the excerpt is repeated. */
export function modelInput(x: Float32Array, fs: number, startSec: number): Float32Array {
  let audio = resampleAt(x, fs, startSec, WINDOW_SAMPLES);
  const have = Math.floor((x.length / fs - startSec) * MODEL_RATE);
  if (have < WINDOW_SAMPLES) audio = audio.map((_, i) => audio[i % Math.max(1, have)]);
  const mel = melFrames(audio, WINDOW_FRAMES);
  for (let i = 0; i < mel.length; i++) mel[i] = (mel[i] - MEL_MEAN) / (2 * MEL_STD);
  return mel;
}

// ---------------------------------------------------------------- scores -> one genre

// "House" is true of nearly everything in a house library, and so no help when sorting. When the model hears
// a broad style, the strongest narrower style inside it is used instead, if it is reasonably strong too.
const NARROWER: Record<string, RegExp> = {
  House: /^(Acid|Deep|Electro|Garage|Ghetto|Hard|Italo|Progressive|Tech|Tribal|Tropical) House$|^(UK|Speed) Garage$/,
  Techno: /^(Deep|Dub|Hard|Minimal) Techno$|^Minimal$|^Schranz$/,
  Trance: /Trance$/,
  Electro: /^Electro House$|^Electroclash$/,
  Disco: /^(Nu-Disco|Italo-Disco|Hi NRG)$/
};
const NARROWER_SHARE = 0.5;
/** Labels that say little about how a track is played, and that the model also hears in vocal house. */
const IGNORED = new Set(['Dance-pop', 'Disco Polo', 'Hands Up']);
const ALTERNATIVE_SHARE = 0.6;
/** Below this the model did not recognise anything, and the genre is left open. */
export const MIN_SCORE = 0.1;

/** `classes` are Discogs names such as "Electronic---Deep House". */
export function pickGenre(scores: ArrayLike<number>, classes: string[]): GenreGuess | null {
  const ranked = classes.map((c, i) => ({ name: c.split('---').pop()!, score: scores[i] })).filter((r) => !IGNORED.has(r.name)).sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top || !(top.score >= MIN_SCORE)) return null;
  const inside = NARROWER[top.name];
  const best = (inside && ranked.find((r) => r !== top && inside.test(r.name) && r.score >= top.score * NARROWER_SHARE)) || top;
  const next = ranked.find((r) => r.name !== best.name && !NARROWER[r.name] && r.score >= Math.max(MIN_SCORE, best.score * ALTERNATIVE_SHARE));
  return { genre: best.name, confidence: Math.round(best.score * 100) / 100, alternative: next?.name ?? null };
}
