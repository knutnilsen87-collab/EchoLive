import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { synth, synthProgression, writeAiff, writeWav } from './helpers/synth';
import { decodePcmMono, readPcmInfo, aiffToWav } from '../../src/core/analysis/pcm';
import { analyzeFile } from '../../src/core/analysis/analyze';
import { estimateKey, estimateTempo } from '../../src/core/analysis/dsp';

const dir = mkdtempSync(join(tmpdir(), 'echolive-analysis-'));

describe('PCM decoding', () => {
  it('reads 16-bit and 24-bit WAV headers', async () => {
    const x = synth({ bpm: 124, seconds: 3 });
    writeWav(join(dir, 'a16.wav'), x, 44100, 16);
    writeWav(join(dir, 'a24.wav'), x, 48000, 24);
    const i16 = await readPcmInfo(join(dir, 'a16.wav'));
    const i24 = await readPcmInfo(join(dir, 'a24.wav'));
    expect(i16).toMatchObject({ sampleRate: 44100, channels: 2, bitsPerSample: 16 });
    expect(i16.frames).toBe(x.length);
    expect(i24).toMatchObject({ sampleRate: 48000, bitsPerSample: 24 });
  });

  it('decodes WAV to decimated mono with correct duration', async () => {
    const x = synth({ bpm: 124, seconds: 4 });
    writeWav(join(dir, 'b.wav'), x);
    const r = await decodePcmMono(join(dir, 'b.wav'));
    expect(r.durationSec).toBeCloseTo(4, 2);
    expect(r.sampleRate).toBeCloseTo(11025, 0);
    expect(r.samples.length).toBe(Math.floor(x.length / 4));
  });

  it('reads AIFF (big-endian, 80-bit sample rate) and converts to WAV', async () => {
    const x = synth({ bpm: 120, seconds: 2 });
    writeAiff(join(dir, 'c.aiff'), x, 44100);
    const info = await readPcmInfo(join(dir, 'c.aiff'));
    expect(info).toMatchObject({ container: 'aiff', sampleRate: 44100, channels: 2, bitsPerSample: 16, bigEndian: true });
    expect(info.frames).toBe(x.length);
    const wav = await aiffToWav(join(dir, 'c.aiff'));
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.readUInt32LE(24)).toBe(44100);
    // first sample must round-trip after byte swap
    const aiffMono = await decodePcmMono(join(dir, 'c.aiff'), 44100);
    expect(aiffMono.samples[1000]).toBeCloseTo(x[1000], 3);
  });
});

describe('measured analysis on synthetic ground truth', () => {
  for (const bpm of [118, 124, 128, 132]) {
    it(`estimates ${bpm} BPM within 0.5 BPM`, () => {
      const fs = 11025;
      const x = synth({ bpm, seconds: 40, sampleRate: fs });
      const t = estimateTempo(x, fs);
      expect(t).not.toBeNull();
      expect(Math.abs(t!.bpm - bpm)).toBeLessThan(0.5);
    });
  }

  it('locates the first beat phase', () => {
    const fs = 11025;
    const x = synth({ bpm: 124, seconds: 40, sampleRate: fs, firstBeatSec: 0.2 });
    const t = estimateTempo(x, fs)!;
    const period = 60 / 124;
    const phaseErr = Math.abs(((t.firstBeatSec - 0.2) % period + period) % period);
    expect(Math.min(phaseErr, period - phaseErr)).toBeLessThan(0.03);
  });

  it('estimates A minor (8A) for an A-minor chord', () => {
    const fs = 11025;
    const x = synth({ bpm: 124, seconds: 30, sampleRate: fs, chordHz: [110, 220, 261.63, 329.63, 440] });
    const k = estimateKey(x, fs);
    expect(k?.camelot).toBe('8A');
  });

  it('estimates C major (8B) for a C-major chord', () => {
    const fs = 11025;
    const x = synth({ bpm: 124, seconds: 30, sampleRate: fs, chordHz: [130.81, 261.63, 329.63, 392, 523.25] });
    const k = estimateKey(x, fs);
    expect(k?.camelot).toBe('8B');
  });

  it('estimates all 24 keys from progressions, including detuned productions', () => {
    const MAJ = ['8B', '3B', '10B', '5B', '12B', '7B', '2B', '9B', '4B', '11B', '6B', '1B'];
    const MIN = ['5A', '12A', '7A', '2A', '9A', '4A', '11A', '6A', '1A', '8A', '3A', '10A'];
    const fails: string[] = [];
    for (const cents of [0, 30, -40]) {
      for (let tonic = 0; tonic < 12; tonic++) {
        for (const minor of [false, true]) {
          const truth = minor ? MIN[tonic] : MAJ[tonic];
          const k = estimateKey(synthProgression(tonic, minor, { cents }), 11025);
          if (k?.camelot !== truth) fails.push(`${truth}@${cents}c->${k?.camelot}`);
        }
      }
    }
    expect(fails).toEqual([]);
  });

  it('measures the tuning offset of a detuned production', () => {
    const k = estimateKey(synthProgression(9, true, { cents: -40 }), 11025)!;
    expect(Math.abs(k.tuningCents! + 40)).toBeLessThan(8);
  });

  it('runs the full pipeline on a WAV file', async () => {
    const x = synth({ bpm: 126, seconds: 45, firstBeatSec: 1.0 });
    const silence = new Float32Array(44100 * 2);
    const full = new Float32Array(silence.length + x.length);
    full.set(silence, 0);
    full.set(x, silence.length);
    writeWav(join(dir, 'full.wav'), full);
    const r = await analyzeFile(join(dir, 'full.wav'), null);
    expect(r.durationSec).toBeCloseTo(47, 1);
    expect(Math.abs(r.bpm!.value - 126)).toBeLessThan(0.5);
    expect(r.audioStartSec).toBeGreaterThan(1.5);
    expect(r.audioStartSec).toBeLessThan(3.5);
    expect(r.waveform.peaks.length).toBeGreaterThan(47 * 50 - 5);
    expect(r.peakDb).toBeLessThanOrEqual(0);
    expect(r.method).toContain('echolive-pcm');
  });

  it('rejects compressed formats without ffmpeg with a clear message', async () => {
    await expect(analyzeFile(join(dir, 'missing.mp3'), null)).rejects.toThrow(/FFmpeg/);
  });
});
