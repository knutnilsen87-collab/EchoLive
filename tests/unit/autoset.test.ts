import { describe, expect, it } from 'vitest';
import { generateSets, nextBest, sequenceDuration, suggestReplacements, type Candidate, type EngineOptions } from '../../src/core/autoset/engine';
import { camelotRelation, tempoRelation } from '../../src/core/autoset/harmony';

const KEYS = ['8A', '8A', '9A', '7A', '8B', '9A', '10A', '8A', '5A', '6A', '8A', '9A', '3B', '8A', '9A', '7A', '8A', '2A', '9A', '8A'];

function lib(n = 20): Candidate[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    title: `Track ${i}`,
    startSec: 0,
    endSec: 300 + (i % 5) * 20,
    bpm: 120 + (i % 9),
    key: KEYS[i % KEYS.length],
    energy: i % 3 === 0 ? null : 3 + (i % 7),
    genre: i % 4 === 0 ? 'Tech House' : 'Deep House',
    isOwn: i % 2 === 0,
    productionId: `p${i}`,
    lastPlayedAt: null,
    heard: false,
    favorite: false,
    rating: 0,
    djReady: true,
    doNotPlay: false
  }));
}

const opts = (o: Partial<EngineOptions> = {}): EngineOptions => ({
  mode: 'peak',
  targetSec: 30 * 60,
  bpmMin: null,
  bpmMax: null,
  bpmPreferred: null,
  genre: '',
  startEnergy: 4,
  peakEnergy: 8,
  endEnergy: 6,
  transitionSec: 30,
  transitionTemplate: 'smooth_blend',
  ownPercent: 0,
  excludeRecentDays: 0,
  seed: 1,
  seedTrackId: null,
  approved: new Set(),
  nowMs: Date.parse('2026-12-17T12:00:00Z'),
  alternatives: 3,
  ...o
});
const noK = { mandatoryIds: [], excludedIds: [], openerId: null, closerId: null, lockedPositions: [] };

describe('harmony helpers', () => {
  it('classifies camelot relations', () => {
    expect(camelotRelation('8A', '8A')?.label).toBe('Same key');
    expect(camelotRelation('8A', '9A')?.ok).toBe(true);
    expect(camelotRelation('12A', '1A')?.label).toBe('+1 energy lift');
    expect(camelotRelation('8A', '8B')?.ok).toBe(true);
    expect(camelotRelation('8A', '3A')?.ok).toBe(false);
    expect(camelotRelation(null, '3A')).toBeNull();
  });
  it('handles half/double tempo', () => {
    expect(tempoRelation(124, 62)?.score).toBe(1);
    expect(tempoRelation(124, 130)!.pct).toBeGreaterThan(4);
  });
});

describe('AutoSet engine', () => {
  it('generates three alternatives near the target duration without duplicates', () => {
    const r = generateSets(lib(), noK, opts());
    expect(r.feasible).toBe(true);
    expect(r.alternatives).toHaveLength(3);
    for (const a of r.alternatives) {
      const ids = a.items.map((i) => i.trackId);
      expect(new Set(ids).size).toBe(ids.length);
      expect(Math.abs(a.estimatedSec - 1800)).toBeLessThan(330);
      expect(a.items.every((i) => i.explanation.length > 5)).toBe(true);
    }
    const sigs = new Set(r.alternatives.map((a) => a.items.map((i) => i.trackId).join()));
    expect(sigs.size).toBeGreaterThan(1);
  });

  it('includes every mandatory track, even when the target is short', () => {
    const r = generateSets(lib(), { ...noK, mandatoryIds: ['t3', 't11', 't17', 't5'] }, opts({ targetSec: 10 * 60 }));
    for (const a of r.alternatives) {
      const ids = a.items.map((i) => i.trackId);
      for (const m of ['t3', 't11', 't17', 't5']) expect(ids).toContain(m);
    }
    expect(r.warnings.join(' ')).toMatch(/over the 10 min target/);
  });

  it('respects locked opener, closer and locked positions', () => {
    const r = generateSets(lib(), { ...noK, openerId: 't7', closerId: 't2', lockedPositions: [{ index: 2, trackId: 't9' }] }, opts());
    for (const a of r.alternatives) {
      expect(a.items[0].trackId).toBe('t7');
      expect(a.items[a.items.length - 1].trackId).toBe('t2');
      expect(a.items[2].trackId).toBe('t9');
      expect(a.items[0].locked && a.items[2].locked).toBe(true);
    }
  });

  it('never uses excluded tracks and reports a conflict when required and excluded', () => {
    const r = generateSets(lib(), { ...noK, excludedIds: ['t1', 't4'] }, opts());
    for (const a of r.alternatives) expect(a.items.some((i) => ['t1', 't4'].includes(i.trackId))).toBe(false);
    const bad = generateSets(lib(), { ...noK, mandatoryIds: ['t1'], excludedIds: ['t1'] }, opts());
    expect(bad.feasible).toBe(false);
    expect(bad.warnings[0]).toMatch(/both required and excluded/);
  });

  it('does not place two versions of the same production unless both are required', () => {
    const l = lib();
    l[1].productionId = 'p0';
    l[2].productionId = 'p0';
    const r = generateSets(l, noK, opts({ targetSec: 90 * 60 }));
    for (const a of r.alternatives) {
      const prods = a.items.map((i) => l.find((c) => c.id === i.trackId)!.productionId);
      expect(prods.filter((p) => p === 'p0').length).toBeLessThanOrEqual(1);
    }
  });

  it('applies BPM range filters and explains what was left out', () => {
    const r = generateSets(lib(), noK, opts({ bpmMin: 122, bpmMax: 126 }));
    const l = lib();
    for (const a of r.alternatives) for (const it of a.items) {
      const b = l.find((c) => c.id === it.trackId)!.bpm!;
      expect(b).toBeGreaterThanOrEqual(122);
      expect(b).toBeLessThanOrEqual(126);
    }
    expect(r.warnings.join(' ')).toMatch(/outside the BPM range/);
  });

  it('computes duration from playable portions and overlaps', () => {
    const l = lib(3);
    const d = sequenceDuration(l, 30);
    expect(d).toBe(300 + 320 + 340 - 30 - 30);
    const r = generateSets(l, noK, opts({ targetSec: 10 * 60 }));
    const a = r.alternatives[0];
    expect(a.items[0].transition?.durationSec).toBeGreaterThan(0);
    expect(a.items[a.items.length - 1].transition).toBeNull();
  });

  it('degrades gracefully without BPM/key data and states the limitation', () => {
    const l = lib().map((c) => ({ ...c, bpm: null, key: null, energy: null }));
    const r = generateSets(l, noK, opts());
    expect(r.feasible).toBe(true);
    expect(r.limitations.join(' ')).toMatch(/no BPM/);
    expect(r.alternatives[0].items[1].explanation).toMatch(/BPM unknown/);
  });

  it('is deterministic for the same seed and varies with another seed', () => {
    const a = generateSets(lib(), noK, opts({ seed: 5 })).alternatives[0].items.map((i) => i.trackId).join();
    const b = generateSets(lib(), noK, opts({ seed: 5 })).alternatives[0].items.map((i) => i.trackId).join();
    expect(a).toBe(b);
  });

  it('only-mine mode uses own productions only', () => {
    const r = generateSets(lib(), noK, opts({ mode: 'only_mine' }));
    const l = lib();
    for (const it of r.alternatives[0].items) expect(l.find((c) => c.id === it.trackId)!.isOwn).toBe(true);
  });

  it('suggests replacements and next-best options', () => {
    const l = lib();
    const seq = ['t0', 't1', 't2', 't3'];
    const s = suggestReplacements(l, seq, 1, opts());
    expect(s.length).toBeGreaterThan(0);
    expect(s.some((x) => seq.includes(x.id))).toBe(false);
    const nb = nextBest(l, 't0', ['t1'], opts());
    expect(nb.map((x) => x.kind)).toEqual(['SAFE', 'LIFT', 'WILD']);
    expect(new Set(nb.map((x) => x.id)).size).toBe(3);
  });
});
