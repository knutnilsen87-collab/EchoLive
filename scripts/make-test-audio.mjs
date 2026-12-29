// Generates synthetic test audio (kick + hats + chord) for manual testing. Never touches real music.
// Usage: node scripts/make-test-audio.mjs <outDir> [count]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
const count = Number(process.argv[3] ?? 6);
if (!out) {
  console.error('Usage: node scripts/make-test-audio.mjs <outDir> [count]');
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const sr = 44100;
const chords = [[110, 220, 261.63, 329.63], [164.81, 196, 246.94, 329.63], [130.81, 261.63, 329.63, 392], [146.83, 174.61, 220, 293.66], [123.47, 246.94, 293.66, 369.99], [196, 246.94, 293.66, 392]];
for (let k = 0; k < count; k++) {
  const bpm = 120 + k;
  const sec = 60;
  const n = sec * sr;
  const x = new Float32Array(n);
  const beat = (60 / bpm) * sr;
  const chord = chords[k % chords.length];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const pb = (i % beat) / sr;
    const kick = pb < 0.25 ? Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-pb * 30)) * pb) * Math.exp(-pb * 9) : 0;
    const ph = ((i + beat / 2) % beat) / sr;
    const hat = ph < 0.04 ? (Math.random() * 2 - 1) * Math.exp(-ph * 120) * 0.25 : 0;
    let c = 0;
    for (const f of chord) c += Math.sin(2 * Math.PI * f * t);
    x[i] = 0.55 * kick + hat + 0.06 * c;
  }
  const data = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, x[i])) * 32767;
    data.writeInt16LE(v | 0, i * 4);
    data.writeInt16LE(v | 0, i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(sr, 24);
  h.writeUInt32LE(sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(join(out, `Test Groove ${k + 1} (${bpm} BPM).wav`), Buffer.concat([h, data]));
}
console.log(`Wrote ${count} test files to ${out}`);
