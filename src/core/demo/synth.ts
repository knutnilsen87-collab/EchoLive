import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// Generates test audio with known ground truth: a four-on-the-floor kick at `bpm`, off-beat hats,
// and a sustained chord (default A minor: A C E). Never uses the user's music.

export interface SynthOptions {
  bpm: number;
  seconds: number;
  sampleRate?: number;
  chordHz?: number[];
  firstBeatSec?: number;
  amplitude?: number;
}

export function synth(o: SynthOptions): Float32Array {
  const fs = o.sampleRate ?? 44100;
  const n = Math.floor(o.seconds * fs);
  const out = new Float32Array(n);
  const beat = 60 / o.bpm;
  const chord = o.chordHz ?? [220, 261.63, 329.63, 440, 523.25];
  const amp = o.amplitude ?? 0.5;
  const first = o.firstBeatSec ?? 0;
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    let s = 0;
    for (const f of chord) s += Math.sin(2 * Math.PI * f * t) * 0.06;
    const tb = t - first;
    if (tb >= 0) {
      const ph = tb % beat;
      // kick: pitch-swept sine with fast decay
      if (ph < 0.25) s += Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-ph * 30)) * ph) * Math.exp(-ph * 14) * 0.9;
      const off = (tb + beat / 2) % beat;
      if (off < 0.04) s += rnd() * Math.exp(-off * 90) * 0.15;
    }
    out[i] = Math.max(-1, Math.min(1, s * amp));
  }
  return out;
}

/**
 * A chord progression in a known key (major: I-IV-V-vi, minor: i-iv-V-VI) with bass, harmonic partials
 * and drums, optionally detuned from A440 by `cents`. Ground truth for key-estimation tests.
 */
export function synthProgression(tonic: number, minor: boolean, o: { cents?: number; seconds?: number; sampleRate?: number } = {}): Float32Array {
  const fs = o.sampleRate ?? 11025;
  const n = Math.floor((o.seconds ?? 32) * fs);
  const out = new Float32Array(n);
  const prog = minor
    ? [[0, 3, 7], [5, 8, 12], [7, 11, 14], [8, 12, 15]]
    : [[0, 4, 7], [5, 9, 12], [7, 11, 14], [9, 12, 16]];
  const hz = (m: number) => 440 * Math.pow(2, (m - 69 + (o.cents ?? 0) / 100) / 12);
  const beat = 60 / 124;
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    const ch = prog[Math.floor(t / (beat * 8)) % prog.length];
    const base = 48 + tonic;
    let s = 0;
    for (const iv of ch) {
      const f = hz(base + iv);
      for (let h = 1; h <= 4; h++) if (f * h < fs / 2) s += (Math.sin(2 * Math.PI * f * h * t) * 0.05) / h;
    }
    s += Math.sin(2 * Math.PI * hz(base - 12 + ch[0]) * t) * 0.12;
    const ph = t % beat;
    if (ph < 0.25) s += Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-ph * 30)) * ph) * Math.exp(-ph * 14) * 0.9;
    const off = (t + beat / 2) % beat;
    if (off < 0.05) s += rnd() * Math.exp(-off * 80) * 0.25;
    const sn = (t + beat) % (2 * beat);
    if (sn < 0.12) s += rnd() * Math.exp(-sn * 30) * 0.3;
    out[i] = Math.max(-1, Math.min(1, s * 0.6));
  }
  return out;
}

export function writeWav(path: string, mono: Float32Array, sampleRate = 44100, bits: 16 | 24 = 16, channels = 2): void {
  const bytes = bits / 8;
  const data = Buffer.alloc(mono.length * bytes * channels);
  let o = 0;
  for (let i = 0; i < mono.length; i++) {
    const v = Math.max(-1, Math.min(1, mono[i]));
    for (let c = 0; c < channels; c++) {
      if (bits === 16) data.writeInt16LE(Math.round(v * 32767), o);
      else data.writeIntLE(Math.round(v * 8388607), o, 3);
      o += bytes;
    }
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8, 'ascii');
  h.write('fmt ', 12, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * bytes * channels, 28);
  h.writeUInt16LE(bytes * channels, 32);
  h.writeUInt16LE(bits, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(data.length, 40);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([h, data]));
}

function writeExtended80(buf: Buffer, off: number, value: number): void {
  // Encodes a positive integer sample rate as IEEE 754 80-bit extended.
  let exp = 16383 + 31;
  let mant = value;
  while (mant < 0x80000000) {
    mant *= 2;
    exp--;
  }
  buf.writeUInt16BE(exp, off);
  buf.writeUInt32BE(Math.floor(mant), off + 2);
  buf.writeUInt32BE(0, off + 6);
}

export function writeAiff(path: string, mono: Float32Array, sampleRate = 44100): void {
  const channels = 2;
  const data = Buffer.alloc(mono.length * 2 * channels);
  let o = 0;
  for (let i = 0; i < mono.length; i++) {
    const v = Math.round(Math.max(-1, Math.min(1, mono[i])) * 32767);
    for (let c = 0; c < channels; c++) {
      data.writeInt16BE(v, o);
      o += 2;
    }
  }
  const comm = Buffer.alloc(8 + 18);
  comm.write('COMM', 0, 'ascii');
  comm.writeUInt32BE(18, 4);
  comm.writeUInt16BE(channels, 8);
  comm.writeUInt32BE(mono.length, 10);
  comm.writeUInt16BE(16, 14);
  writeExtended80(comm, 16, sampleRate);
  const ssnd = Buffer.alloc(16);
  ssnd.write('SSND', 0, 'ascii');
  ssnd.writeUInt32BE(8 + data.length, 4);
  const body = Buffer.concat([Buffer.from('AIFF', 'ascii'), comm, ssnd, data]);
  const form = Buffer.alloc(8);
  form.write('FORM', 0, 'ascii');
  form.writeUInt32BE(body.length, 4);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.concat([form, body]));
}
