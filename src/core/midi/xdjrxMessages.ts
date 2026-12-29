// The messages the original XDJ-RX sends in MIDI mode, so its controls work without teaching EchoLive one by one.
//
// Sources, checked against each other on 2026-12-26 (Pioneer's own PDF could not be downloaded here):
// - the XDJ-RX device file in openDJ, written from AlphaTheta's list of MIDI messages
// - the Mixxx mapping by norayr, recorded from a real XDJ-RX
// - what Knut's own unit sent in the setup guide on 2026-12-22: 30 of 32 controls agree. The other two, PLAY on
//   both decks, had been saved from a status message (CC 100) instead of the button.
// Controls missing here (SHIFT, MEMORY, DELETE, MENU ...) are not in those sources: teach them, never guess.

import { ACTION_BY_ID } from './actions';
import { addressKey, type ControlAddress } from './parse';
import { bindingKey, type HardwareProfile, type MidiMapping, type ValueMode } from './mapping';

export interface KnownMessage {
  action: string;
  address: ControlAddress;
  valueMode: ValueMode;
  lsbNumber?: number;
  altNumber?: number;
}

const MIXER = 5;
const note = (action: string, channel: number, number: number): KnownMessage => ({ action, address: { kind: 'note', channel, number }, valueMode: 'button' });
const cc = (action: string, channel: number, number: number, valueMode: ValueMode = 'absolute'): KnownMessage => ({ action, address: { kind: 'cc', channel, number }, valueMode });

const DECK_NOTES: Array<[string, number]> = [
  ['PLAY', 0x00],
  ['CUE', 0x01],
  ['HW_SCAN_FWD', 0x02],
  ['HW_SCAN_BACK', 0x03],
  ['HW_SEARCH_FWD', 0x04],
  ['HW_SEARCH_BACK', 0x05],
  ['LOOP_IN', 0x06],
  ['LOOP_OUT', 0x07],
  ['RELOOP', 0x08],
  ['HW_CALL_FWD', 0x0b],
  ['HW_CALL_BACK', 0x0c],
  ['HW_TEMPO_RANGE', 0x10],
  ['HW_MASTER_TEMPO', 0x11],
  ['HW_VINYL', 0x12],
  ['HOTCUE1', 0x18],
  ['HOTCUE2', 0x19],
  ['HOTCUE3', 0x1a],
  ['HOTCUE4', 0x1b],
  ['HW_SYNC_MASTER', 0x1e],
  ['SYNC', 0x1f],
  ['HW_REV', 0x21],
  ['PADMODE_HOTCUE', 0x22],
  ['PADMODE_BEATLOOP', 0x23],
  ['HW_LOOP_SLICE', 0x24],
  ['HW_SLIP', 0x2c],
  ['LOAD', 0x51],
  ['BEATLOOP1', 0x55],
  ['BEATLOOP2', 0x56],
  ['BEATLOOP4', 0x57],
  ['BEATLOOP8', 0x58]
];

const deck = (d: 'A' | 'B'): KnownMessage[] => {
  const ch = d === 'A' ? 1 : 2;
  const knob = d === 'A' ? 0x01 : 0x06;
  return [
    ...DECK_NOTES.map(([key, n]) => note(`${key}_${d}`, ch, n)),
    // The platter and the rim of the jog wheel send separate messages.
    { ...cc(`JOG_${d}`, ch, 0x10, 'relative-64'), altNumber: 0x30 },
    { ...cc(`TEMPO_${d}`, ch, 0x1d, 'absolute14'), lsbNumber: 0x3d },
    ...['TRIM', 'EQ_HIGH', 'EQ_MID', 'EQ_LOW', 'FILTER'].map((key, i) => cc(`${key}_${d}`, MIXER, knob + i)),
    cc(`VOLUME_${d}`, MIXER, d === 'A' ? 0x11 : 0x12),
    cc(`HEADPHONE_CUE_${d}`, MIXER, d === 'A' ? 0x46 : 0x47, 'button')
  ];
};

export const XDJ_RX_MESSAGES: KnownMessage[] = [
  ...deck('A'),
  ...deck('B'),
  cc('CROSSFADER', MIXER, 0x0b),
  cc('BROWSE', 1, 0x4f, 'relative-2c'),
  note('HW_TAG_TRACK', 1, 0x30),
  note('HW_BACK', 1, 0x32),
  cc('HW_HP_LEVEL', MIXER, 0x1a),
  cc('HW_HP_MIX', MIXER, 0x1b),
  cc('HW_FX_ON', MIXER, 0x40, 'button'),
  cc('HW_BEAT_BACK', MIXER, 0x4c, 'button'),
  cc('HW_BEAT_FWD', MIXER, 0x4d, 'button'),
  cc('HW_TAP', MIXER, 0x4e, 'button'),
  cc('HW_FX_NOISE', MIXER, 0x55, 'button'),
  cc('HW_FX_CRUSH', MIXER, 0x56, 'button'),
  cc('HW_FX_FILTER', MIXER, 0x57, 'button'),
  cc('HW_FX_DEPTH', MIXER, 0x5b)
];

const KNOWN_BY_ACTION = new Map(XDJ_RX_MESSAGES.map((m) => [m.action, m]));
const KNOWN_ADDRESSES = new Set(XDJ_RX_MESSAGES.flatMap((m) => [m.address.number, m.altNumber ?? m.address.number].map((number) => addressKey({ ...m.address, number }))));

/**
 * Fills in every control the setup guide did not reach and repairs the ones it got wrong. The DJ's own choices stay:
 * a control moved to another job, anything VERIFIED, and controls marked as sending nothing.
 * Returns the same object when there is nothing to change.
 */
export function completeXdjRxProfile(p: HardwareProfile, now = new Date().toISOString()): HardwareProfile {
  let changed = false;
  const kept: MidiMapping[] = [];
  for (const m of p.mappings) {
    const known = m.layer === 'primary' ? KNOWN_BY_ACTION.get(m.action) : undefined;
    if (!known || !m.address || m.status === 'VERIFIED') {
      kept.push(m);
      continue;
    }
    // Learned from something no control on the unit sends: a status message that arrived at the wrong moment.
    if (!KNOWN_ADDRESSES.has(addressKey(m.address))) {
      changed = true;
      continue;
    }
    const jog = ACTION_BY_ID.get(m.action)?.shape === 'relative' && known.altNumber !== undefined;
    if (jog && (m.valueMode !== 'relative-64' || m.altNumber === undefined) && m.address.channel === known.address.channel && [known.address.number, known.altNumber].includes(m.address.number)) {
      const { lsbNumber: _lsb, ...rest } = m;
      kept.push({ ...rest, address: known.address, valueMode: 'relative-64', altNumber: known.altNumber });
      changed = true;
    } else kept.push(m);
  }
  const actions = new Set(kept.filter((m) => m.layer === 'primary').map((m) => m.action));
  const used = new Set(kept.map(bindingKey));
  for (const k of XDJ_RX_MESSAGES) {
    if (actions.has(k.action) || used.has(`primary|${addressKey(k.address)}`)) continue;
    const { action, ...how } = k;
    kept.push({ id: `rx-${action}`, action, layer: 'primary', ...how, status: 'DOCUMENTED', deviceName: 'PIONEER XDJ-RX MIDI', createdAt: now });
    changed = true;
  }
  return changed ? { ...p, mappings: kept, updatedAt: now } : p;
}
