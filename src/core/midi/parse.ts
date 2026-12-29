// Pure MIDI 1.0 channel-message parser. No device access: used by the renderer's Web MIDI backend,
// by the monitor and by unit tests with simulated messages.

export type MidiMessageType = 'noteOn' | 'noteOff' | 'cc' | 'pitchBend' | 'programChange' | 'polyPressure' | 'channelPressure' | 'sysex' | 'system' | 'unknown';

export interface ParsedMidi {
  type: MidiMessageType;
  /** 1-16, null for system messages. */
  channel: number | null;
  /** Note number, CC number or program number. null when the message has none. */
  number: number | null;
  /** 7-bit value (velocity, CC value, pressure). For pitch bend: the 14-bit value 0..16383. */
  value: number | null;
  status: number;
  raw: number[];
  hex: string;
}

export function toHex(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (b) => (b & 0xff).toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

export function parseMidi(data: ArrayLike<number>): ParsedMidi {
  const raw = Array.from(data, (b) => b & 0xff);
  const status = raw[0] ?? 0;
  const base = { status, raw, hex: toHex(raw) };
  if (status < 0x80) return { ...base, type: 'unknown', channel: null, number: null, value: null };
  if (status === 0xf0) return { ...base, type: 'sysex', channel: null, number: null, value: null };
  if (status >= 0xf0) return { ...base, type: 'system', channel: null, number: null, value: null };
  const channel = (status & 0x0f) + 1;
  const d1 = raw[1] ?? 0;
  const d2 = raw[2] ?? 0;
  switch (status & 0xf0) {
    case 0x80:
      return { ...base, type: 'noteOff', channel, number: d1, value: d2 };
    case 0x90:
      // Note-on with velocity 0 is a note-off by the MIDI specification.
      return { ...base, type: d2 === 0 ? 'noteOff' : 'noteOn', channel, number: d1, value: d2 };
    case 0xa0:
      return { ...base, type: 'polyPressure', channel, number: d1, value: d2 };
    case 0xb0:
      return { ...base, type: 'cc', channel, number: d1, value: d2 };
    case 0xc0:
      return { ...base, type: 'programChange', channel, number: d1, value: null };
    case 0xd0:
      return { ...base, type: 'channelPressure', channel, number: null, value: d1 };
    case 0xe0:
      return { ...base, type: 'pitchBend', channel, number: null, value: (d2 << 7) | d1 };
    default:
      return { ...base, type: 'unknown', channel, number: null, value: null };
  }
}

/** Message "address" used for matching and duplicate detection. Note on/off share an address. */
export type ControlKind = 'note' | 'cc' | 'pitchBend';

export interface ControlAddress {
  kind: ControlKind;
  channel: number;
  number: number; // 0 for pitch bend
}

export function addressOf(m: ParsedMidi): ControlAddress | null {
  if (m.channel === null) return null;
  if (m.type === 'noteOn' || m.type === 'noteOff') return { kind: 'note', channel: m.channel, number: m.number ?? 0 };
  if (m.type === 'cc') return { kind: 'cc', channel: m.channel, number: m.number ?? 0 };
  if (m.type === 'pitchBend') return { kind: 'pitchBend', channel: m.channel, number: 0 };
  return null;
}

export function addressKey(a: ControlAddress): string {
  return `${a.kind}:${a.channel}:${a.number}`;
}

export function describeAddress(a: ControlAddress): string {
  if (a.kind === 'note') return `Note ${a.number} · ch ${a.channel}`;
  if (a.kind === 'cc') return `CC ${a.number} · ch ${a.channel}`;
  return `Pitch bend · ch ${a.channel}`;
}
