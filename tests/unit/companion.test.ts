// Beginner aids: which track, which beat, which level. Pure logic, no audio.
import { describe, expect, it } from 'vitest';
import type { Track } from '../../src/shared/types';
import { audibleBands, autoGainDb, barAtOrAfter, blendBars, EQ_KILL, firstTrack, fitsTogether, nearestBeat, quantizedJump, quantizedStart, smartBlend, suggestNext, syncRate } from '../../src/core/smart/companion';
import { hintFor } from '../../src/core/midi/hints';

const track = (id: string, bpm: number | null, key: string | null, extra: Partial<Track> = {}) => ({ id, bpm, key, energy: 6, fileStatus: 'ok', playable: true, firstBeatSec: 0, ...extra }) as Track;

describe('choosing tracks', () => {
  const cur = track('cur', 126.5, '2A');
  it('marks close tempo and neighbouring keys only', () => {
    for (const k of ['1A', '2A', '3A', '2B']) expect(fitsTogether(cur, track('x', 126, k)), k).toBe(true);
    expect(fitsTogether(cur, track('x', 126, '8A'))).toBe(false);
    expect(fitsTogether(cur, track('x', 140, '2A'))).toBe(false);
    expect(fitsTogether(cur, cur)).toBe(false);
  });
  it('prefers the closest tempo and never repeats or suggests missing files', () => {
    const list = [cur, track('far', 133.6, '2A'), track('near', 126.3, '2A'), track('gone', 126.5, '2A', { fileStatus: 'missing' } as Partial<Track>)];
    expect(suggestNext(cur, list, new Set())?.id).toBe('near');
    expect(suggestNext(cur, list, new Set(['near']))?.id).toBe('far');
    expect(suggestNext(cur, [cur, track('x', null, null)], new Set())).toBeNull();
    expect(firstTrack([track('no', null, null), cur])?.id).toBe('cur');
  });
  it('matches tempo within 8 %, half and double time included', () => {
    expect(syncRate(126, 63)).toBeCloseTo(1);
    expect(syncRate(126, 124)).toBeCloseTo(126 / 124);
    expect(syncRate(126, 100)).toBeNull();
  });
});

describe('smart crossfader', () => {
  const base = { outLow: 0, inLow: 0, outFilter: 0 };
  it('swaps the bass and never plays both basslines at full level', () => {
    expect(smartBlend(0, base)).toEqual({ outLow: 0, inLow: EQ_KILL, outFilter: 0 });
    expect(smartBlend(1, base)).toMatchObject({ outLow: EQ_KILL, inLow: 0 });
    for (let t = 0; t <= 1; t += 0.01) expect(Math.min(smartBlend(t, base).outLow, smartBlend(t, base).inLow)).toBeLessThan(-15);
  });
  it('never raises a bass the DJ has turned down', () => {
    expect(smartBlend(1, { ...base, inLow: -10 }).inLow).toBe(-10);
  });
});

describe('quantize', () => {
  const g = { bpm: 120, firstBeat: 0.1 };
  it('starts on a beat of the playing track, at the same place in the bar', () => {
    for (let p = 5; p < 9; p += 0.13)
      for (const own of [0.1, 2.2, 3.3]) {
        const q = quantizedStart({ position: p, rate: 1.02, grid: g }, { position: own, grid: { bpm: 122, firstBeat: 0.3 } });
        const refBeat = (p + q.delay * 1.02 - 0.1) / 0.5;
        const ownBeat = (q.from - 0.3) / (60 / 122);
        expect(refBeat).toBeCloseTo(Math.round(refBeat), 6);
        expect(ownBeat).toBeCloseTo(Math.round(ownBeat), 6);
        expect((((Math.round(refBeat) - Math.round(ownBeat)) % 4) + 4) % 4).toBe(0);
        expect(q.delay).toBeGreaterThan(0.03);
        expect(q.delay).toBeLessThan(0.6);
        expect(q.from).toBeGreaterThanOrEqual(0);
      }
  });
  it('keeps the rhythm when jumping to a cue', () => {
    const to = quantizedJump(10.2, 4.1, g); // 0.1 s after a beat
    expect(to).toBeCloseTo(4.2);
    expect(quantizedJump(10.0, 0.1, g)).toBeGreaterThanOrEqual(0);
    expect(nearestBeat(4.3, g)).toBeCloseTo(4.1);
    expect(barAtOrAfter(0.2, g)).toBeCloseTo(2.1);
    expect(barAtOrAfter(0.12, g)).toBeCloseTo(0.1);
  });
});

describe('levels', () => {
  it('evens out loudness within safe limits', () => {
    expect(autoGainDb(-12, 0, -9)).toBe(-3);
    expect(autoGainDb(-9, 0, -20)).toBe(4);
    expect(autoGainDb(null, 0, -9)).toBeNull();
  });
  it('fits the blend into what is left', () => {
    expect(blendBars(100, 2)).toBe(16);
    expect(blendBars(20, 2)).toBe(8);
    expect(blendBars(3, 2)).toBe(2);
  });
  it('shows a removed bass as gone', () => {
    expect(audibleBands({ low: EQ_KILL, mid: 0, high: 0 }, 0)).toMatchObject({ low: 0, rest: 1 });
    expect(audibleBands({ low: 0, mid: 0, high: 0 }, -1).bright).toBe(0);
  });
});

it('explains the knobs in everyday words and says nothing about lights-only controls', () => {
  expect(hintFor('EQ_LOW_A')).toContain('bass');
  expect(hintFor('HOTCUE3_B')).toBeTruthy();
  expect(hintFor('HW_FX_NOISE')).toBeNull();
});
