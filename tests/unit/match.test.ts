import { describe, expect, it } from 'vitest';
import { compareMatch, matchTracks, nextTracks, tempoChange, type MatchTrack } from '../../src/core/smart/match';
import { planAudition } from '../../src/core/smart/audition';

let n = 0;
const track = (bpm: number | null, key: string | null, energy: number | null = 6, extra: Partial<MatchTrack> = {}) => ({
  id: `t${++n}`,
  title: `Track ${n}`,
  bpm,
  bpmSource: 'estimated' as const,
  bpmConfidence: 0.8,
  key,
  keySource: 'estimated' as const,
  keyConfidence: 0.6,
  energy,
  fileStatus: 'ok' as const,
  playable: true,
  versionRole: 'none' as const,
  productionId: null as string | null,
  ...extra
});

describe('matchTracks', () => {
  it('calls same key and tempo seamless, with no tempo hint', () => {
    const m = matchTracks(track(124, '8A'), track(124, '8A'));
    expect(m).toMatchObject({ label: 'seamless', score: 100, hint: null, caution: null });
  });

  it('accepts neighbouring keys and small tempo differences, and says to sync', () => {
    const m = matchTracks(track(126.5, '2A'), track(125, '1A'));
    expect(m.label).toBe('seamless');
    expect(m.hint).toBe('Slightly slower: use SYNC');
  });

  it('calls a fitting faster or harder track an energy lift', () => {
    expect(matchTracks(track(122, '8A'), track(126, '9A')).label).toBe('lift');
    expect(matchTracks(track(124, '8A', 5), track(124, '8A', 7)).label).toBe('lift');
    expect(matchTracks(track(124, '8A', 7), track(124, '8A', 5)).label).toBe('seamless');
  });

  it('calls half-related keys and bigger tempo steps a short mix', () => {
    expect(matchTracks(track(124, '8A'), track(124, '10A')).label).toBe('short');
    expect(matchTracks(track(124, '10A'), track(124, '8A')).label).toBe('short');
    expect(matchTracks(track(126, '8A'), track(118, '8A')).label).toBe('short');
  });

  it("marks Knut's example, Electric Ocean into welcome to the carnival, as a clash", () => {
    const m = matchTracks(track(126.5, '2A'), track(133.6, '12B'));
    expect(m.label).toBe('clash');
    expect(m.reason).not.toMatch(/2A|12B|key|camelot/i);
  });

  it('marks a large tempo jump as a clash even when the key is missing', () => {
    expect(matchTracks(track(124, null), track(140, '8A')).label).toBe('clash');
  });

  it('counts half and double time as the same tempo', () => {
    expect(tempoChange(140, 70)).toBe(0);
    expect(matchTracks(track(87, '8A'), track(174, '8A')).label).toBe('seamless');
  });

  it('never guesses when tempo or key is missing', () => {
    expect(matchTracks(track(null, '8A'), track(124, '8A'))).toMatchObject({ label: 'unknown', score: null });
    expect(matchTracks(track(124, '8A'), track(124, null)).reason).toContain('not analysed');
  });

  it('warns and ranks lower on a weak estimate, but trusts values set by hand', () => {
    const sure = matchTracks(track(124, '8A'), track(124, '8A'));
    const weak = matchTracks(track(124, '8A'), track(124, '8A', 6, { keyConfidence: 0.05 }));
    expect(weak.caution).toContain('unsure');
    expect(weak.score!).toBeLessThan(sure.score!);
    expect(matchTracks(track(124, '8A'), track(124, '8A', 6, { keySource: 'manual', keyConfidence: null })).caution).toBeNull();
  });

  it('gives every better label a higher score, whatever the details', () => {
    const range: Record<string, [number, number]> = {};
    for (const bpm of [112, 116, 119, 122, 124, 126, 129, 133, 140])
      for (let k = 1; k <= 12; k++)
        for (const m of ['A', 'B'])
          for (const e of [1, 5, 9])
            for (const keyConfidence of [0.05, 0.6]) {
              const r = matchTracks(track(124, '8A', 5), track(bpm, `${k}${m}`, e, { keyConfidence }));
              const [lo, hi] = range[r.label] ?? [100, 0];
              range[r.label] = [Math.min(lo, r.score!), Math.max(hi, r.score!)];
            }
    expect(range.clash[1]).toBeLessThan(range.short[0]);
    expect(range.short[1]).toBeLessThan(Math.min(range.seamless[0], range.lift[0]));
  });
});

describe('nextTracks', () => {
  it('returns the best first and leaves out clashes, missing files, unknowns and other versions of the same track', () => {
    const from = { ...track(124, '8A'), productionId: 'p1' };
    const best = track(124, '8A');
    const ok = track(124, '10A');
    const list = [
      from,
      ok,
      track(124, '2A'),
      track(null, null),
      { ...track(124, '8A'), fileStatus: 'missing' as const },
      { ...track(124, '8A'), versionRole: 'do_not_play' as const },
      { ...track(124, '8A'), productionId: 'p1' },
      best
    ];
    expect(nextTracks(from, list as (typeof from)[]).map((s) => s.track.id)).toEqual([best.id, ok.id]);
  });

  it('shows at most one version of each production and respects the count', () => {
    const from = track(124, '8A');
    const versions = [1, 2, 3].map(() => ({ ...track(124, '8A'), productionId: 'p2' }));
    expect(nextTracks(from, [from, ...versions])).toHaveLength(1);
    expect(nextTracks(from, Array.from({ length: 9 }, () => track(124, '8A')))).toHaveLength(5);
  });

  it('sorts tracks without data above clashes and below usable ones', () => {
    const a = track(124, '8A');
    const ms = [track(124, '2A'), track(null, null), track(124, '10A')].map((t) => matchTracks(a, t)).sort(compareMatch);
    expect(ms.map((m) => m.label)).toEqual(['short', 'unknown', 'clash']);
  });
});

describe('planAudition', () => {
  const t = (bpm: number | null, firstBeatSec: number | null) => ({ bpm, firstBeatSec, audioStartSec: 0.2, audioEndSec: 298, durationSec: 300 });

  it('lines both tracks up on a bar line and matches the tempo', () => {
    const p = planAudition(t(120, 0.5), t(126, 1.25));
    expect(p.onBeat).toBe(true);
    expect(p.inFrom).toBe(1.25);
    expect(126 * p.inRate).toBeCloseTo(120);
    expect(((p.outFrom + p.lead - 0.5) / 2) % 1).toBeCloseTo(0);
    expect(p.outFrom + p.lead + p.overlap).toBeLessThanOrEqual(298);
  });

  it('falls back to a plain short fade without beats, or when the tempo is out of reach', () => {
    for (const p of [planAudition(t(null, null), t(126, 1)), planAudition(t(120, 0.5), t(150, 1))]) {
      expect(p).toMatchObject({ onBeat: false, inRate: 1, inFrom: 0.2 });
      expect(p.outFrom + p.lead + p.overlap).toBeCloseTo(298);
    }
  });

  it('never starts before the beginning of a short file', () => {
    const p = planAudition({ bpm: 120, firstBeatSec: 0, audioStartSec: 0, audioEndSec: 4, durationSec: 4 }, t(120, 0));
    expect(p.outFrom).toBeGreaterThanOrEqual(0);
  });
});
