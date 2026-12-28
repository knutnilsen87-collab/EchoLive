// The XDJ-RX message table against what a real unit sent, and the repair of a saved setup. Simulated messages only.
import { describe, expect, it } from 'vitest';
import { ACTION_BY_ID } from '../../src/core/midi/actions';
import { bindingKey, defaultXdjRxProfile, findMapping, sanitizeProfile, setStatus, type HardwareProfile, type MidiMapping, type ValueMode } from '../../src/core/midi/mapping';
import { addressKey, parseMidi } from '../../src/core/midi/parse';
import { completeXdjRxProfile, XDJ_RX_MESSAGES } from '../../src/core/midi/xdjrxMessages';

type Row = [string, 'note' | 'cc', number, number, ValueMode, number?];
// Saved by the setup guide from a physical XDJ-RX on 2026-12-22, with its three mistakes: PLAY on both decks and the jog mode of deck B.
const FROM_UNIT: Row[] = [
  ['PLAY_A', 'cc', 1, 100, 'button'], ['PLAY_B', 'cc', 2, 100, 'button'], ['CUE_A', 'note', 1, 1, 'button'], ['CUE_B', 'note', 2, 1, 'button'],
  ['VOLUME_A', 'cc', 5, 17, 'absolute'], ['VOLUME_B', 'cc', 5, 18, 'absolute'], ['CROSSFADER', 'cc', 5, 11, 'absolute'], ['BROWSE', 'cc', 1, 79, 'relative-2c'],
  ['LOAD_A', 'note', 1, 81, 'button'], ['LOAD_B', 'note', 2, 81, 'button'], ['EQ_HIGH_A', 'cc', 5, 2, 'absolute'], ['EQ_HIGH_B', 'cc', 5, 7, 'absolute'],
  ['EQ_MID_A', 'cc', 5, 3, 'absolute'], ['EQ_MID_B', 'cc', 5, 8, 'absolute'], ['EQ_LOW_A', 'cc', 5, 4, 'absolute'], ['EQ_LOW_B', 'cc', 5, 9, 'absolute'],
  ['TRIM_A', 'cc', 5, 1, 'absolute'], ['TRIM_B', 'cc', 5, 6, 'absolute'], ['FILTER_A', 'cc', 5, 5, 'absolute'], ['FILTER_B', 'cc', 5, 10, 'absolute'],
  ['TEMPO_A', 'cc', 1, 29, 'absolute14', 61], ['TEMPO_B', 'cc', 2, 29, 'absolute14', 61], ['LOOP_IN_A', 'note', 1, 6, 'button'], ['LOOP_IN_B', 'note', 2, 6, 'button'],
  ['LOOP_OUT_A', 'note', 1, 7, 'button'], ['LOOP_OUT_B', 'note', 2, 7, 'button'], ['RELOOP_A', 'note', 1, 8, 'button'], ['RELOOP_B', 'note', 2, 8, 'button'],
  ['JOG_A', 'cc', 1, 16, 'relative-64'], ['JOG_B', 'cc', 2, 16, 'absolute14', 48], ['SYNC_A', 'note', 1, 31, 'button'], ['SYNC_B', 'note', 2, 31, 'button']
];
const saved = (): HardwareProfile => ({
  ...defaultXdjRxProfile(),
  mappings: FROM_UNIT.map(([action, kind, channel, number, valueMode, lsbNumber]): MidiMapping => ({ id: action, action, layer: 'primary', address: { kind, channel, number }, valueMode, ...(lsbNumber ? { lsbNumber } : {}), status: 'LEARNED', deviceName: 'PIONEER XDJ-RX MIDI', createdAt: '2026-12-22T22:03:12Z' }))
});
const of = (p: HardwareProfile, action: string) => p.mappings.find((m) => m.action === action);
const hears = (p: HardwareProfile, ...raw: number[]) => findMapping(p, parseMidi(raw), 'primary')?.action ?? null;

describe('XDJ-RX messages', () => {
  it('agree with everything the real unit sent, except the two false PLAYs', () => {
    const known = new Map(XDJ_RX_MESSAGES.map((m) => [m.action, addressKey(m.address)]));
    const differ = FROM_UNIT.filter(([a, kind, channel, number]) => known.get(a) !== addressKey({ kind, channel, number })).map(([a]) => a);
    expect(differ).toEqual(['PLAY_A', 'PLAY_B']);
  });
  it('name real actions, each on its own message', () => {
    for (const m of XDJ_RX_MESSAGES) expect(ACTION_BY_ID.has(m.action), m.action).toBe(true);
    const keys = XDJ_RX_MESSAGES.map((m) => addressKey(m.address));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('completing a saved setup', () => {
  it('repairs PLAY and the jog wheel and adds what was never taught, without touching the rest', () => {
    const p = completeXdjRxProfile(saved());
    expect(hears(p, 0x90, 0x00, 0x7f)).toBe('PLAY_A');
    expect(hears(p, 0x91, 0x00, 0x7f)).toBe('PLAY_B');
    expect(hears(p, 0xb0, 100, 0x7f)).toBeNull(); // the status message starts nothing any more
    for (const n of [0x10, 0x30]) expect(hears(p, 0xb1, n, 65)).toBe('JOG_B');
    expect(of(p, 'JOG_B')).toMatchObject({ valueMode: 'relative-64', status: 'LEARNED' });
    expect(of(p, 'JOG_B')?.lsbNumber).toBeUndefined();
    expect(hears(p, 0x90, 0x18, 0x7f)).toBe('HOTCUE1_A');
    expect(hears(p, 0x91, 0x57, 0x7f)).toBe('BEATLOOP4_B');
    expect(hears(p, 0xb4, 0x46, 0x7f)).toBe('HEADPHONE_CUE_A');
    expect(of(p, 'CUE_A')).toEqual(of(saved(), 'CUE_A'));
    const keys = p.mappings.map(bindingKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('changes nothing the second time, also after saving', () => {
    const p = sanitizeProfile(JSON.parse(JSON.stringify(completeXdjRxProfile(saved()))));
    expect(completeXdjRxProfile(p)).toBe(p);
  });
  it('keeps the choices of the DJ', () => {
    let p = saved();
    p = setStatus(p, 'PLAY_A', 'VERIFIED');
    p.mappings.push({ id: 'own', action: 'CHEAT_SAVE_ME', layer: 'primary', address: { kind: 'note', channel: 1, number: 0x2c }, valueMode: 'button', status: 'LEARNED', deviceName: '', createdAt: '' });
    p.mappings.push({ id: 'none', action: 'HW_VINYL_A', layer: 'primary', address: null, valueMode: 'button', status: 'UNSUPPORTED', deviceName: '', createdAt: '' });
    const done = completeXdjRxProfile(p);
    expect(of(done, 'PLAY_A')?.address?.number).toBe(100);
    expect(hears(done, 0x90, 0x2c, 0x7f)).toBe('CHEAT_SAVE_ME');
    expect(of(done, 'HW_SLIP_A')).toBeUndefined();
    expect(of(done, 'HW_VINYL_A')?.status).toBe('UNSUPPORTED');
  });
  it('works from an empty profile', () => {
    expect(completeXdjRxProfile(defaultXdjRxProfile()).mappings).toHaveLength(XDJ_RX_MESSAGES.length);
  });
});
