// Hardware profile and mapping model. Pure and serialisable: stored as JSON in the local database.
//
// Status meanings (per mapping, never inferred for a whole profile):
//   DOCUMENTED  taken from the official manufacturer MIDI message list
//   DETECTED    message seen from the physical device, not yet confirmed by the user
//   LEARNED     the user moved the control in MIDI Learn and confirmed the assignment
//   VERIFIED    the user tested the action with the physical control and confirmed it works
//   UNSUPPORTED the action cannot be driven by MIDI in the chosen operating mode (e.g. hardware-only mixer)

import { ACTION_BY_ID } from './actions';
import { addressKey, type ControlAddress, type ParsedMidi, addressOf } from './parse';

export type MappingStatus = 'DOCUMENTED' | 'DETECTED' | 'LEARNED' | 'VERIFIED' | 'UNSUPPORTED';
export const MAPPING_STATUSES: MappingStatus[] = ['DOCUMENTED', 'DETECTED', 'LEARNED', 'VERIFIED', 'UNSUPPORTED'];

/** How the incoming value is interpreted. */
export type ValueMode = 'button' | 'toggle' | 'absolute' | 'absolute14' | 'relative-2c' | 'relative-64' | 'pitch';
export const VALUE_MODES: ValueMode[] = ['button', 'toggle', 'absolute', 'absolute14', 'relative-2c', 'relative-64', 'pitch'];

export type Layer = 'primary' | 'shift';

export interface MidiMapping {
  id: string;
  action: string;
  layer: Layer;
  /** null only for UNSUPPORTED entries. */
  address: ControlAddress | null;
  valueMode: ValueMode;
  /** LSB controller number for 14-bit absolute controls. */
  lsbNumber?: number;
  /** Second controller number for the same movement: the rim of a jog wheel next to its platter. */
  altNumber?: number;
  invert?: boolean;
  status: MappingStatus;
  deviceName: string;
  note?: string;
  createdAt: string;
  verifiedAt?: string;
}

export interface HardwareProfile {
  id: string;
  name: string;
  /** Port name the profile applies to (substring match, case-insensitive). */
  deviceMatch: string;
  schema: 1;
  mappings: MidiMapping[];
  updatedAt: string;
}

export const XDJ_RX_PROFILE_ID = 'pioneer-xdj-rx-original';
export const XDJ_RX_PROFILE_NAME = 'Pioneer XDJ-RX Original';

/**
 * The official original XDJ-RX MIDI message list could not be retrieved during development
 * (see docs/MIDI_MAPPING.md), so the default profile contains no DOCUMENTED numbers.
 * Mappings are created only from messages actually received from the device.
 */
export function defaultXdjRxProfile(now = new Date().toISOString()): HardwareProfile {
  return { id: XDJ_RX_PROFILE_ID, name: XDJ_RX_PROFILE_NAME, deviceMatch: 'XDJ-RX', schema: 1, mappings: [], updatedAt: now };
}

export function bindingKey(m: Pick<MidiMapping, 'address' | 'layer'>): string | null {
  return m.address ? `${m.layer}|${addressKey(m.address)}` : null;
}

export interface Conflict {
  kind: 'same-control' | 'same-action';
  existing: MidiMapping;
}

/** Conflicts a new/edited mapping would create. An entry never conflicts with itself (same id). */
export function findConflicts(profile: HardwareProfile, candidate: MidiMapping): Conflict[] {
  const out: Conflict[] = [];
  const key = bindingKey(candidate);
  for (const m of profile.mappings) {
    if (m.id === candidate.id) continue;
    if (key && bindingKey(m) === key) out.push({ kind: 'same-control', existing: m });
    else if (m.action === candidate.action && m.layer === candidate.layer) out.push({ kind: 'same-action', existing: m });
  }
  return out;
}

export class MappingError extends Error {}

/**
 * Adds or replaces a mapping. Refuses duplicates of the same physical control unless `replace` is set.
 * A Cheat Deck action may never take over a control already assigned to a primary DJ action.
 */
export function upsertMapping(profile: HardwareProfile, m: MidiMapping, opts: { replace?: boolean } = {}): HardwareProfile {
  if (!ACTION_BY_ID.has(m.action)) throw new MappingError(`Unknown action ${m.action}`);
  const conflicts = findConflicts(profile, m);
  const control = conflicts.filter((c) => c.kind === 'same-control');
  if (control.length) {
    const cheat = ACTION_BY_ID.get(m.action)?.group === 'cheat';
    const primaryDj = control.some((c) => ACTION_BY_ID.get(c.existing.action)?.group !== 'cheat');
    if (cheat && primaryDj) throw new MappingError(`That control is already used for ${ACTION_BY_ID.get(control[0].existing.action)?.label}. Cheat Deck actions never replace DJ controls — use the secondary layer or another control.`);
    if (!opts.replace) throw new MappingError(`Duplicate: that control is already assigned to ${ACTION_BY_ID.get(control[0].existing.action)?.label ?? control[0].existing.action}.`);
  }
  const drop = new Set([m.id, ...(opts.replace ? control.map((c) => c.existing.id) : [])]);
  // One mapping per action and layer: a new assignment for the same action replaces the old one.
  for (const c of conflicts) if (c.kind === 'same-action') drop.add(c.existing.id);
  return { ...profile, mappings: [...profile.mappings.filter((x) => !drop.has(x.id)), m], updatedAt: new Date().toISOString() };
}

export function removeMapping(profile: HardwareProfile, id: string): HardwareProfile {
  return { ...profile, mappings: profile.mappings.filter((m) => m.id !== id), updatedAt: new Date().toISOString() };
}

export function setStatus(profile: HardwareProfile, id: string, status: MappingStatus): HardwareProfile {
  const now = new Date().toISOString();
  return { ...profile, mappings: profile.mappings.map((m) => (m.id === id ? { ...m, status, verifiedAt: status === 'VERIFIED' ? now : m.verifiedAt } : m)), updatedAt: now };
}

/** Mappings that are usable for control (UNSUPPORTED and address-less entries are not). */
export function activeMappings(profile: HardwareProfile): MidiMapping[] {
  return profile.mappings.filter((m) => m.status !== 'UNSUPPORTED' && m.address);
}

export function findMapping(profile: HardwareProfile, msg: ParsedMidi, layer: Layer): MidiMapping | null {
  const a = addressOf(msg);
  if (!a) return null;
  const key = `${layer}|${addressKey(a)}`;
  const direct = activeMappings(profile).find((m) => bindingKey(m) === key);
  if (direct) return direct;
  // The other half of a jog wheel, or the LSB half of a 14-bit control
  if (a.kind === 'cc') return activeMappings(profile).find((m) => m.layer === layer && m.address!.kind === 'cc' && m.address!.channel === a.channel && (m.altNumber === a.number || (m.valueMode === 'absolute14' && m.lsbNumber === a.number))) ?? null;
  return null;
}

// ------------------------------------------------------------------ values

/** Button press: note-on, or CC/pitch value above zero. Releases return false. */
export function isPress(msg: ParsedMidi): boolean {
  if (msg.type === 'noteOn') return true;
  if (msg.type === 'noteOff') return false;
  return (msg.value ?? 0) > 0;
}

/** Relative encoder step: positive = clockwise. */
export function relativeDelta(value: number, mode: 'relative-2c' | 'relative-64'): number {
  if (mode === 'relative-64') return value - 64;
  return value < 64 ? value : value - 128;
}

/** Tracks MSB/LSB pairs of 14-bit controls. */
export class FourteenBit {
  private msb = new Map<string, number>();
  private lsb = new Map<string, number>();
  /** Returns 0..1, or null if nothing usable yet. */
  update(m: MidiMapping, msg: ParsedMidi): number | null {
    const id = m.id;
    if (msg.number === m.lsbNumber) this.lsb.set(id, msg.value ?? 0);
    else this.msb.set(id, msg.value ?? 0);
    const hi = this.msb.get(id);
    if (hi === undefined) return null;
    return ((hi << 7) | (this.lsb.get(id) ?? 0)) / 16383;
  }
}

/** Absolute value 0..1 for continuous mappings, or null if the message carries none. */
export function absoluteValue(m: MidiMapping, msg: ParsedMidi, fourteen?: FourteenBit): number | null {
  let v: number | null = null;
  if (m.valueMode === 'pitch' && msg.type === 'pitchBend') v = (msg.value ?? 0) / 16383;
  else if (m.valueMode === 'absolute14') v = fourteen ? fourteen.update(m, msg) : (msg.value ?? 0) / 127;
  else if (m.valueMode === 'absolute') v = (msg.value ?? 0) / 127;
  if (v === null) return null;
  return m.invert ? 1 - v : v;
}

// ------------------------------------------------------------------ soft takeover

/**
 * Soft takeover: a physical control that sits elsewhere than the software value never causes a jump in gain.
 * Moving towards the value waits until they meet. Moving away takes the value along, in proportion, so the DJ is
 * never holding a dead fader. `free` means nothing can be heard: then it simply takes over.
 */
export class SoftTakeover {
  private engaged = new Map<string, { lastApplied: number }>();
  private lastHw = new Map<string, number>();
  constructor(private threshold = 0.04) {}

  /** Returns the value to apply, or null when nothing should change. */
  process(key: string, hw: number, sw: number, free = false): number | null {
    if (free) {
      this.engaged.set(key, { lastApplied: hw });
      this.lastHw.set(key, hw);
      return hw;
    }
    const e = this.engaged.get(key);
    // Someone else (UI, automation, TAKE OVER hold) moved the value since we last applied it: re-arm pickup.
    if (e && Math.abs(sw - e.lastApplied) > this.threshold) this.engaged.delete(key);
    if (this.engaged.has(key)) {
      this.engaged.set(key, { lastApplied: hw });
      this.lastHw.set(key, hw);
      return hw;
    }
    const prev = this.lastHw.get(key);
    this.lastHw.set(key, hw);
    const near = Math.abs(hw - sw) <= this.threshold;
    const crossed = prev !== undefined && (prev - sw) * (hw - sw) <= 0;
    if (near || crossed) {
      this.engaged.set(key, { lastApplied: hw });
      return hw;
    }
    if (prev === undefined || prev === hw) return null;
    if ((hw - prev) * (sw - prev) > 0) return null;
    // Same share of the way left to the end stop: both reach it together.
    const out = hw > prev ? sw + (hw - prev) * ((1 - sw) / (1 - prev)) : sw - (prev - hw) * (sw / prev);
    if (Math.abs(out - hw) <= this.threshold) this.engaged.set(key, { lastApplied: out });
    return out;
  }

  isEngaged(key: string): boolean {
    return this.engaged.has(key);
  }

  /** Distance still to travel, for UI hints. */
  pending(key: string, sw: number): number | null {
    if (this.engaged.has(key)) return null;
    const hw = this.lastHw.get(key);
    return hw === undefined ? null : sw - hw;
  }

  reset(key?: string): void {
    if (key) {
      this.engaged.delete(key);
      this.lastHw.delete(key);
    } else {
      this.engaged.clear();
      this.lastHw.clear();
    }
  }
}

// ------------------------------------------------------------------ profile validation

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const int = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;

function validAddress(a: unknown): ControlAddress | null {
  if (!isObj(a)) return null;
  if (a.kind !== 'note' && a.kind !== 'cc' && a.kind !== 'pitchBend') return null;
  if (!int(a.channel, 1, 16) || !int(a.number, 0, 127)) return null;
  return { kind: a.kind, channel: a.channel, number: a.number };
}

/** Strict validation for profiles crossing the IPC boundary or loaded from disk. Unknown entries are dropped. */
export function sanitizeProfile(input: unknown): HardwareProfile {
  if (!isObj(input) || typeof input.id !== 'string' || typeof input.name !== 'string') throw new MappingError('Invalid hardware profile');
  const mappings: MidiMapping[] = [];
  for (const raw of Array.isArray(input.mappings) ? input.mappings.slice(0, 500) : []) {
    if (!isObj(raw) || typeof raw.id !== 'string' || typeof raw.action !== 'string' || !ACTION_BY_ID.has(raw.action)) continue;
    const status = MAPPING_STATUSES.includes(raw.status as MappingStatus) ? (raw.status as MappingStatus) : null;
    const valueMode = VALUE_MODES.includes(raw.valueMode as ValueMode) ? (raw.valueMode as ValueMode) : null;
    if (!status || !valueMode) continue;
    const address = raw.address === null ? null : validAddress(raw.address);
    if (!address && status !== 'UNSUPPORTED') continue;
    mappings.push({
      id: raw.id.slice(0, 64),
      action: raw.action,
      layer: raw.layer === 'shift' ? 'shift' : 'primary',
      address,
      valueMode,
      ...(int(raw.lsbNumber, 0, 127) ? { lsbNumber: raw.lsbNumber } : {}),
      ...(int(raw.altNumber, 0, 127) ? { altNumber: raw.altNumber } : {}),
      ...(raw.invert === true ? { invert: true } : {}),
      status,
      deviceName: typeof raw.deviceName === 'string' ? raw.deviceName.slice(0, 120) : '',
      ...(typeof raw.note === 'string' ? { note: raw.note.slice(0, 300) } : {}),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      ...(typeof raw.verifiedAt === 'string' ? { verifiedAt: raw.verifiedAt } : {})
    });
  }
  return {
    id: input.id.slice(0, 64),
    name: input.name.slice(0, 120),
    deviceMatch: typeof input.deviceMatch === 'string' ? input.deviceMatch.slice(0, 120) : '',
    schema: 1,
    mappings,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : new Date().toISOString()
  };
}
