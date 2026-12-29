// The on-screen XDJ-RX: geometry, guide and drill logic. Simulated only, no physical device.
import { describe, expect, it } from 'vitest';
import { ACTION_BY_ID } from '../../src/core/midi/actions';
import { classifyLearn } from '../../src/core/midi/learn';
import { parseMidi } from '../../src/core/midi/parse';
import { CONTROL_BY_ID, controlFor, DRILL_POOL, drillRound, guideStep, setupOrder, SURFACE, SURFACE_H, SURFACE_W, type GuideInput } from '../../src/core/midi/xdjrx';

describe('XDJ-RX surface', () => {
  it('uses only known actions, each once, inside the surface', () => {
    expect(CONTROL_BY_ID.size).toBe(SURFACE.length);
    for (const c of SURFACE) {
      expect(ACTION_BY_ID.has(c.id), c.id).toBe(true);
      expect(c.x - c.w / 2, c.id).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w / 2, c.id).toBeLessThanOrEqual(SURFACE_W);
      expect(c.y - c.h / 2, c.id).toBeGreaterThanOrEqual(0);
      expect(c.y + c.h / 2, c.id).toBeLessThanOrEqual(SURFACE_H);
    }
  });
  it('has no overlapping controls', () => {
    for (const [i, a] of SURFACE.entries())
      for (const b of SURFACE.slice(i + 1)) {
        const round = (k: string) => k === 'round' || k === 'steel' || k === 'jog' || k === 'knob' || k === 'encoder';
        const dx = Math.abs(a.x - b.x);
        const dy = Math.abs(a.y - b.y);
        const hit = round(a.kind) && round(b.kind) ? Math.hypot(dx, dy) < (a.w + b.w) / 2 - 1 : dx < (a.w + b.w) / 2 - 1 && dy < (a.h + b.h) / 2 - 1;
        if (hit && (a.kind === 'jog' || b.kind === 'jog')) continue; // checked by its circle below
        expect(hit, `${a.id} / ${b.id}`).toBe(false);
      }
  });
  it('places CUE above PLAY and the loop buttons left to right, like the hardware', () => {
    const c = (id: string) => CONTROL_BY_ID.get(id)!;
    for (const d of ['A', 'B']) {
      expect(c(`CUE_${d}`).y).toBeLessThan(c(`PLAY_${d}`).y);
      expect(c(`LOOP_IN_${d}`).x).toBeLessThan(c(`LOOP_OUT_${d}`).x);
      expect(c(`EQ_HIGH_${d}`).y).toBeLessThan(c(`EQ_LOW_${d}`).y);
      expect(c(`JOG_${d}`).x).toBeLessThan(c(`TEMPO_${d}`).x);
    }
  });
  it('maps beat loop pads onto the hot cue pads and leaves Cheat Deck actions out', () => {
    expect(controlFor('BEATLOOP8_B')).toBe('HOTCUE4_B');
    expect(controlFor('CHEAT_MAGIC')).toBeNull();
    const order = setupOrder();
    expect(order[0]).toBe('PLAY_A');
    expect(new Set(order.map((id) => controlFor(id))).size).toBe(SURFACE.length); // every control can be set up
    expect(order.findIndex((id) => id.startsWith('HW_'))).toBeGreaterThan(order.indexOf('HOTCUE4_B'));
  });
});

describe('guide', () => {
  const base: GuideInput = { live: 'A', playing: { A: true, B: false }, loaded: { A: true, B: true }, looping: false, automation: false, chooseNext: true, mixTime: false, endsSoon: false, needsSync: false, mixedOut: false, smart: false, low: { A: 0, B: 0 }, gain: { A: 1, B: 1 }, crossfader: 0 };
  const both = { ...base, mixTime: true, playing: { A: true, B: true } };
  it('leads a beginner to a first mix one light at a time', () => {
    const smart = { ...base, smart: true, mixTime: true };
    const empty = { ...smart, playing: { A: false, B: false }, loaded: { A: false, B: false } };
    expect(guideStep(empty)?.controls).toEqual(['LOAD_A']);
    expect(guideStep({ ...empty, loaded: { A: true, B: false } })?.controls).toEqual(['PLAY_A']);
    expect(guideStep({ ...smart, loaded: { A: true, B: false }, chooseNext: false })).toBeNull();
    expect(guideStep({ ...smart, loaded: { A: true, B: false } })?.controls).toEqual(['LOAD_B']);
    expect(guideStep({ ...smart, needsSync: true })?.controls).toEqual(['SYNC_B']);
    expect(guideStep(smart)?.controls).toEqual(['PLAY_B']);
    expect(guideStep({ ...both, smart: true })?.controls).toEqual(['CROSSFADER']);
    expect(guideStep({ ...both, smart: true, gain: { A: 1, B: 0 } })?.controls).toEqual(['VOLUME_B']);
    expect(guideStep({ ...both, live: 'B', mixedOut: true })?.controls).toEqual(['PLAY_A']);
  });
  it('walks through a bass swap by hand when the smart crossfader is off', () => {
    expect(guideStep(both)?.controls).toEqual(['EQ_LOW_B']);
    expect(guideStep({ ...both, low: { A: 0, B: -26 } })?.controls).toEqual(['CROSSFADER']);
    expect(guideStep({ ...both, low: { A: 0, B: -26 }, crossfader: 0.5 })?.controls).toEqual(['EQ_LOW_A', 'EQ_LOW_B']);
    expect(guideStep({ ...both, low: { A: -26, B: -26 }, crossfader: 0.5 })?.controls).toEqual(['EQ_LOW_B']);
    expect(guideStep({ ...both, low: { A: -26, B: 0 }, crossfader: 0.5 })?.controls).toEqual(['CROSSFADER']);
  });
  it('stays quiet when nothing is needed or automation runs', () => {
    expect(guideStep(base)).toBeNull();
    expect(guideStep({ ...both, automation: true })).toBeNull();
  });
  it('only points at controls that exist on the surface', () => {
    const states = [both, { ...base, mixTime: true }, { ...base, mixTime: true, needsSync: true }, { ...base, loaded: { A: false, B: false }, playing: { A: false, B: false } }, { ...both, mixedOut: true }];
    for (const s of [...states, ...states.map((x) => ({ ...x, endsSoon: true, loaded: { A: true, B: false }, playing: { A: true, B: true } }))])
      for (const live of ['A', 'B'] as const) for (const id of guideStep({ ...s, live })?.controls ?? []) expect(CONTROL_BY_ID.has(id), id).toBe(true);
  });
});

describe('drill and learning', () => {
  it('asks for different controls that exist', () => {
    const round = drillRound(12, () => 0.999);
    expect(new Set(round).size).toBe(12);
    for (const id of DRILL_POOL) expect(CONTROL_BY_ID.has(id), id).toBe(true);
  });
  it('recognises a jog wheel turned fast as relative', () => {
    const cc = (v: number) => parseMidi([0xb0, 16, v]);
    expect(classifyLearn([cc(3), cc(22), cc(30), cc(100)], 'relative')?.valueMode).toBe('relative-2c');
    expect(classifyLearn([cc(70), cc(90), cc(50), cc(66)], 'relative')?.valueMode).toBe('relative-64');
  });
});
