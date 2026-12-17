// Simulated MIDI tests. Nothing here touches a physical device: results are "software tested" only.
import { describe, expect, it } from 'vitest';
import { parseMidi, addressOf, toHex } from '../../src/core/midi/parse';
import { RingBuffer } from '../../src/core/midi/ring';
import { classifyLearn } from '../../src/core/midi/learn';
import {
  absoluteValue,
  defaultXdjRxProfile,
  findMapping,
  FourteenBit,
  MappingError,
  relativeDelta,
  removeMapping,
  sanitizeProfile,
  setStatus,
  SoftTakeover,
  upsertMapping,
  type HardwareProfile,
  type MidiMapping
} from '../../src/core/midi/mapping';
import { dbToNorm, MidiRouter, normToDb, type RouterSnapshot, type RouterTarget } from '../../src/core/midi/router';

const cc = (ch: number, n: number, v: number) => parseMidi([0xb0 | (ch - 1), n, v]);
const noteOn = (ch: number, n: number, v = 127) => parseMidi([0x90 | (ch - 1), n, v]);
const noteOff = (ch: number, n: number) => parseMidi([0x80 | (ch - 1), n, 0]);

let seq = 0;
function mapping(action: string, address: MidiMapping['address'], valueMode: MidiMapping['valueMode'], extra: Partial<MidiMapping> = {}): MidiMapping {
  return { id: `m${++seq}`, action, layer: 'primary', address, valueMode, status: 'LEARNED', deviceName: 'PIONEER XDJ-RX MIDI', createdAt: '2026-01-01T00:00:00Z', ...extra };
}

describe('MIDI parsing', () => {
  it('parses channel messages with 1-based channels and raw hex', () => {
    expect(parseMidi([0x91, 0x0b, 0x7f])).toMatchObject({ type: 'noteOn', channel: 2, number: 11, value: 127, hex: '91 0B 7F' });
    expect(parseMidi([0x91, 0x0b, 0x00]).type).toBe('noteOff'); // velocity 0 = note off
    expect(parseMidi([0x80, 60, 64]).type).toBe('noteOff');
    expect(parseMidi([0xbf, 0x13, 0x40])).toMatchObject({ type: 'cc', channel: 16, number: 19, value: 64 });
    expect(parseMidi([0xe0, 0x00, 0x40])).toMatchObject({ type: 'pitchBend', channel: 1, value: 8192 });
    expect(parseMidi([0xf0, 0x00, 0xf7]).type).toBe('sysex');
    expect(parseMidi([0xf8]).channel).toBeNull();
    expect(toHex([0, 255, 16])).toBe('00 FF 10');
  });
  it('gives note on and note off the same address', () => {
    expect(addressOf(noteOn(1, 5))).toEqual(addressOf(noteOff(1, 5)));
    expect(addressOf(parseMidi([0xf8]))).toBeNull();
  });
});

describe('bounded monitor buffer', () => {
  it('never grows beyond capacity and keeps the newest entries', () => {
    const r = new RingBuffer<number>(3);
    for (let i = 1; i <= 1000; i++) r.push(i);
    expect(r.size).toBe(3);
    expect(r.toArray()).toEqual([998, 999, 1000]);
    expect(r.latest(2)).toEqual([1000, 999]);
    expect(r.dropped).toBe(997);
    r.clear();
    expect(r.size).toBe(0);
  });
});

describe('mapping model', () => {
  it('prevents duplicate assignments of the same control', () => {
    let p = defaultXdjRxProfile();
    p = upsertMapping(p, mapping('PLAY_A', { kind: 'note', channel: 1, number: 11 }, 'button'));
    expect(() => upsertMapping(p, mapping('CUE_A', { kind: 'note', channel: 1, number: 11 }, 'button'))).toThrow(MappingError);
    // explicit replace is allowed for DJ controls
    const replaced = upsertMapping(p, mapping('CUE_A', { kind: 'note', channel: 1, number: 11 }, 'button'), { replace: true });
    expect(replaced.mappings.map((m) => m.action)).toEqual(['CUE_A']);
  });
  it('never lets a Cheat Deck action replace a DJ control, but allows it on the secondary layer', () => {
    let p = upsertMapping(defaultXdjRxProfile(), mapping('PLAY_A', { kind: 'note', channel: 1, number: 11 }, 'button'));
    expect(() => upsertMapping(p, mapping('CHEAT_SAVE_ME', { kind: 'note', channel: 1, number: 11 }, 'button'), { replace: true })).toThrow(/never replace DJ controls/);
    p = upsertMapping(p, mapping('CHEAT_SAVE_ME', { kind: 'note', channel: 1, number: 11 }, 'button', { layer: 'shift' }));
    expect(p.mappings).toHaveLength(2);
  });
  it('re-learning an action replaces its previous mapping', () => {
    let p = upsertMapping(defaultXdjRxProfile(), mapping('CROSSFADER', { kind: 'cc', channel: 7, number: 31 }, 'absolute'));
    p = upsertMapping(p, mapping('CROSSFADER', { kind: 'cc', channel: 7, number: 30 }, 'absolute'));
    expect(p.mappings).toHaveLength(1);
    expect(p.mappings[0].address?.number).toBe(30);
  });
  it('persists through JSON and validation (restart) and drops invalid entries', () => {
    let p = upsertMapping(defaultXdjRxProfile(), mapping('VOLUME_A', { kind: 'cc', channel: 1, number: 19 }, 'absolute14', { lsbNumber: 51 }));
    p = setStatus(p, p.mappings[0].id, 'VERIFIED');
    const raw = JSON.parse(JSON.stringify(p)) as HardwareProfile & { mappings: unknown[] };
    raw.mappings.push({ id: 'bad', action: 'NOT_AN_ACTION', status: 'LEARNED', valueMode: 'button', address: { kind: 'cc', channel: 1, number: 1 } });
    raw.mappings.push({ id: 'bad2', action: 'PLAY_B', status: 'LEARNED', valueMode: 'button', address: { kind: 'cc', channel: 99, number: 1 } });
    const back = sanitizeProfile(raw);
    expect(back.mappings).toHaveLength(1);
    expect(back.mappings[0]).toMatchObject({ action: 'VOLUME_A', status: 'VERIFIED', lsbNumber: 51 });
    expect(back.mappings[0].verifiedAt).toBeTruthy();
    expect(removeMapping(back, back.mappings[0].id).mappings).toHaveLength(0);
    expect(() => sanitizeProfile({ nope: 1 })).toThrow();
  });
  it('ships no invented DOCUMENTED numbers', () => {
    expect(defaultXdjRxProfile().mappings).toEqual([]);
    expect(defaultXdjRxProfile().name).toBe('Pioneer XDJ-RX Original');
  });
  it('interprets values: relative encoders, 14-bit, pitch, invert', () => {
    expect(relativeDelta(1, 'relative-2c')).toBe(1);
    expect(relativeDelta(127, 'relative-2c')).toBe(-1);
    expect(relativeDelta(63, 'relative-64')).toBe(-1);
    const m = mapping('VOLUME_A', { kind: 'cc', channel: 1, number: 19 }, 'absolute14', { lsbNumber: 51 });
    const f = new FourteenBit();
    expect(absoluteValue(m, cc(1, 19, 127), f)).toBeCloseTo(127 * 128 / 16383, 5);
    expect(absoluteValue(m, cc(1, 51, 127), f)).toBe(1);
    expect(absoluteValue(mapping('TEMPO_A', { kind: 'pitchBend', channel: 1, number: 0 }, 'pitch'), parseMidi([0xe0, 0, 0]))).toBe(0);
    expect(absoluteValue(mapping('FILTER_A', { kind: 'cc', channel: 1, number: 23 }, 'absolute', { invert: true }), cc(1, 23, 127))).toBe(0);
  });
  it('finds the LSB half of a 14-bit control', () => {
    const p = upsertMapping(defaultXdjRxProfile(), mapping('VOLUME_A', { kind: 'cc', channel: 1, number: 19 }, 'absolute14', { lsbNumber: 51 }));
    expect(findMapping(p, cc(1, 51, 3), 'primary')?.action).toBe('VOLUME_A');
    expect(findMapping(p, cc(2, 51, 3), 'primary')).toBeNull();
  });
});

describe('soft takeover', () => {
  it('ignores a mismatched control until it reaches the software value', () => {
    const s = new SoftTakeover(0.04);
    expect(s.process('x', 0.1, 0.8)).toBeNull();
    expect(s.process('x', 0.5, 0.8)).toBeNull();
    expect(s.process('x', 0.79, 0.8)).toBe(0.79); // within threshold: picked up
    expect(s.process('x', 0.6, 0.79)).toBe(0.6); // engaged: follows
  });
  it('picks up when the control jumps across the software value', () => {
    const s = new SoftTakeover(0.02);
    expect(s.process('x', 0.2, 0.5)).toBeNull();
    expect(s.process('x', 0.7, 0.5)).toBe(0.7);
  });
  it('re-arms when something else changed the value', () => {
    const s = new SoftTakeover(0.04);
    expect(s.process('x', 0.5, 0.5)).toBe(0.5);
    expect(s.process('x', 0.52, 0.2)).toBeNull(); // UI moved it to 0.2
  });
});

describe('MIDI Learn classification', () => {
  it('detects buttons, absolute faders, relative encoders, 14-bit pairs and pitch bend', () => {
    expect(classifyLearn([noteOn(1, 11), noteOff(1, 11)], 'button')).toMatchObject({ valueMode: 'button', address: { kind: 'note', number: 11 } });
    expect(classifyLearn([cc(1, 20, 127), cc(1, 20, 0)], 'button')?.valueMode).toBe('button');
    expect(classifyLearn([0, 10, 30, 60, 90, 127].map((v) => cc(1, 19, v)), 'continuous')?.valueMode).toBe('absolute');
    expect(classifyLearn([1, 1, 2, 127, 126].map((v) => cc(1, 64, v)), 'relative')?.valueMode).toBe('relative-2c');
    expect(classifyLearn([65, 66, 63, 62].map((v) => cc(1, 33 + 40, v)), 'relative')?.valueMode).toBe('relative-64');
    const pair = classifyLearn([cc(1, 19, 10), cc(1, 51, 5), cc(1, 19, 20), cc(1, 51, 90)], 'continuous');
    expect(pair).toMatchObject({ valueMode: 'absolute14', lsbNumber: 51, address: { number: 19 } });
    expect(classifyLearn([parseMidi([0xe0, 0, 64]), parseMidi([0xe0, 0, 70])], 'continuous')?.valueMode).toBe('pitch');
  });
  it('prefers the turn message over the touch note for a jog wheel', () => {
    const msgs = [noteOn(1, 54), cc(1, 34, 65), cc(1, 34, 65), cc(1, 34, 66), noteOff(1, 54)];
    const p = classifyLearn(msgs, 'relative');
    expect(p?.address).toEqual({ kind: 'cc', channel: 1, number: 34 });
    expect(p?.others).toContain('Note 54 · ch 1');
  });
  it('returns null when nothing usable arrived', () => {
    expect(classifyLearn([parseMidi([0xf8])], 'button')).toBeNull();
  });
});

// ------------------------------------------------------------------ router with a fake engine

function fakeTarget(over: Partial<RouterSnapshot> = {}) {
  const deck = () => ({ loaded: true, playing: false, gain: 1, trim: 0, eq: { low: 0, mid: 0, high: 0 }, filter: 0, rate: 1, position: 10 });
  const state: RouterSnapshot = { ready: true, crossfader: 0.5, automation: null, decks: { A: deck(), B: deck() }, ...over };
  const calls: string[] = [];
  let browse = 0;
  const cheatState: Record<string, { ok: boolean; reason?: string }> = { MIX_NOW: { ok: false, reason: 'Load a track on deck B first' }, BUY_TIME: { ok: true } };
  const t: RouterTarget = {
    snapshot: () => state,
    togglePlay: (d) => calls.push(`play ${d}`),
    cue: (d) => calls.push(`cue ${d}`),
    setDeckGain: (d, v) => ((state.decks[d].gain = v), calls.push(`gain ${d} ${v.toFixed(2)}`)),
    setCrossfader: (x) => ((state.crossfader = x), calls.push(`xf ${x.toFixed(2)}`)),
    setEq: (d, b, db) => ((state.decks[d].eq[b] = db), calls.push(`eq ${d} ${b} ${db.toFixed(1)}`)),
    setTrim: (d, db) => calls.push(`trim ${d} ${db}`),
    setFilter: (d, v) => calls.push(`filter ${d} ${v}`),
    setRate: (d, r) => calls.push(`rate ${d} ${r.toFixed(3)}`),
    seek: (d, s) => calls.push(`seek ${d} ${s.toFixed(2)}`),
    setLoopIn: (d) => calls.push(`loopin ${d}`),
    setLoopOut: () => true,
    reloop: (d) => calls.push(`reloop ${d}`),
    togglePfl: (d) => calls.push(`pfl ${d}`),
    takeOver: (r) => ((state.automation = null), calls.push(`TAKEOVER ${r}`)),
    load: (d, id) => calls.push(`load ${d} ${id}`),
    browseRows: () => ['t1', 't2', 't3'],
    getBrowseIndex: () => browse,
    setBrowseIndex: (i) => (browse = i),
    sync: () => true,
    hotCue: (d, n) => calls.push(`hot ${d} ${n}`),
    cheat: (id) => cheatState[id] ?? { ok: false, reason: 'not available' },
    notify: (k, text) => calls.push(`notify ${k}: ${text}`)
  };
  return { t, state, calls };
}

function routerWith(maps: MidiMapping[], over: Partial<RouterSnapshot> = {}) {
  let p = defaultXdjRxProfile();
  for (const m of maps) p = upsertMapping(p, m);
  const f = fakeTarget(over);
  return { ...f, r: new MidiRouter(f.t, () => p) };
}

describe('MIDI router', () => {
  it('runs buttons on press only and ignores unmapped messages', () => {
    const { r, calls } = routerWith([mapping('PLAY_A', { kind: 'note', channel: 1, number: 11 }, 'button')]);
    expect(r.handle(noteOn(1, 11))).toBe('Deck A Play/Pause');
    r.handle(noteOff(1, 11));
    expect(r.handle(noteOn(1, 12))).toBeNull();
    expect(calls).toEqual(['play A']);
  });
  it('applies soft takeover to faders (no gain jump)', () => {
    const { r, calls, state } = routerWith([mapping('VOLUME_A', { kind: 'cc', channel: 1, number: 19 }, 'absolute')]);
    state.decks.A.gain = 1;
    expect(r.handle(cc(1, 19, 0))).toMatch(/pickup/);
    expect(calls).toEqual([]);
    r.handle(cc(1, 19, 125)); // ~0.98: within threshold
    r.handle(cc(1, 19, 64));
    expect(calls).toEqual(['gain A 0.98', 'gain A 0.50']);
  });
  it('cancels automation when the DJ moves the crossfader (manual priority) without a level jump', () => {
    const { r, calls, state } = routerWith([mapping('CROSSFADER', { kind: 'cc', channel: 7, number: 31 }, 'absolute')], { automation: { from: 'A', to: 'B' }, crossfader: 0.4 });
    const label = r.handle(cc(7, 31, 127));
    expect(calls[0]).toMatch(/^TAKEOVER/);
    expect(state.automation).toBeNull();
    expect(label).toMatch(/pickup/); // physical fader at 1.0, software held at 0.4: no jump
    expect(state.crossfader).toBe(0.4);
  });
  it('takes over when the low EQ of a deck in a transition is moved', () => {
    const { r, calls } = routerWith([mapping('EQ_LOW_B', { kind: 'cc', channel: 2, number: 15 }, 'absolute')], { automation: { from: 'A', to: 'B' } });
    r.handle(cc(2, 15, 64));
    expect(calls[0]).toMatch(/^TAKEOVER/);
    expect(calls.some((c) => c.startsWith('eq B low'))).toBe(true);
  });
  it('never loads onto a playing deck', () => {
    const { r, calls, state } = routerWith([mapping('LOAD_A', { kind: 'note', channel: 7, number: 70 }, 'button'), mapping('BROWSE', { kind: 'cc', channel: 7, number: 64 }, 'relative-2c')]);
    r.handle(cc(7, 64, 1));
    state.decks.A.playing = true;
    expect(r.handle(noteOn(7, 70))).toMatch(/refused/);
    expect(calls.some((c) => c.startsWith('load'))).toBe(false);
    state.decks.A.playing = false;
    r.handle(noteOn(7, 70));
    expect(calls).toContain('load A t2');
  });
  it('does not run an unavailable Cheat Deck function just because a button is assigned', () => {
    const { r, calls } = routerWith([mapping('CHEAT_MIX_NOW', { kind: 'note', channel: 1, number: 90 }, 'button'), mapping('CHEAT_TAKE_OVER', { kind: 'note', channel: 1, number: 91 }, 'button')]);
    expect(r.handle(noteOn(1, 90))).toMatch(/not run: Load a track/);
    r.handle(noteOn(1, 91));
    expect(calls.some((c) => c.startsWith('TAKEOVER'))).toBe(true); // TAKE OVER always works
  });
  it('switches to the secondary layer while the layer control is held', () => {
    const { r, calls } = routerWith([
      mapping('LAYER_SHIFT', { kind: 'note', channel: 1, number: 100 }, 'button'),
      mapping('PLAY_A', { kind: 'note', channel: 1, number: 11 }, 'button'),
      mapping('CHEAT_BUY_TIME', { kind: 'note', channel: 1, number: 11 }, 'button', { layer: 'shift' })
    ]);
    r.handle(noteOn(1, 100));
    expect(r.handle(noteOn(1, 11))).toBe('BUY TIME');
    r.handle(noteOff(1, 100));
    r.handle(noteOn(1, 11));
    expect(calls).toEqual(['play A']);
  });
  it('maps EQ values with centre at 0 dB', () => {
    expect(normToDb(0.5, -26, 6)).toBe(0);
    expect(normToDb(0, -26, 6)).toBe(-26);
    expect(normToDb(1, -26, 6)).toBe(6);
    expect(dbToNorm(-13, -26, 6)).toBeCloseTo(0.25);
  });
});

