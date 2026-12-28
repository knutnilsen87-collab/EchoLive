// MIDI Learn: identify which physical control the user moved and how its values behave.
// Input: the messages received during the learn window. Output: a proposal the user confirms.

import { addressKey, addressOf, describeAddress, type ControlAddress, type ParsedMidi } from './parse';
import { isPress, type ValueMode } from './mapping';

export interface LearnProposal {
  address: ControlAddress;
  valueMode: ValueMode;
  lsbNumber?: number;
  messages: number;
  values: number[];
  description: string;
  /** Plain-language explanation of why this mode was chosen. */
  reason: string;
  /** Other addresses that also moved (e.g. jog touch note alongside jog turn). */
  others: string[];
}

export function classifyLearn(messages: ParsedMidi[], shape: 'button' | 'continuous' | 'relative'): LearnProposal | null {
  const groups = new Map<string, { a: ControlAddress; msgs: ParsedMidi[] }>();
  for (const m of messages) {
    const a = addressOf(m);
    if (!a) continue;
    const k = addressKey(a);
    const g = groups.get(k) ?? { a, msgs: [] };
    g.msgs.push(m);
    groups.set(k, g);
  }
  if (!groups.size) return null;
  const all = [...groups.values()];
  // Pair 14-bit controls: CC n (MSB, 0-31) with CC n+32 (LSB) on the same channel.
  const lsbOf = (g: { a: ControlAddress }) => (g.a.kind === 'cc' && g.a.number < 32 ? all.find((x) => x.a.kind === 'cc' && x.a.channel === g.a.channel && x.a.number === g.a.number + 32) : undefined);
  const isLsb = (g: { a: ControlAddress }) => g.a.kind === 'cc' && g.a.number >= 32 && g.a.number < 64 && all.some((x) => x.a.kind === 'cc' && x.a.channel === g.a.channel && x.a.number === g.a.number - 32);
  let candidates = all.filter((g) => !isLsb(g));
  // Buttons prefer notes; continuous/relative controls prefer CC or pitch bend over touch notes.
  if (shape === 'button') {
    // The unit also sends status messages by itself. A button must at least have been pressed.
    candidates = candidates.filter((g) => g.msgs.some(isPress));
    const notes = candidates.filter((g) => g.a.kind === 'note');
    if (notes.length) candidates = notes;
    if (!candidates.length) return null;
  } else {
    const nonNote = candidates.filter((g) => g.a.kind !== 'note');
    if (nonNote.length) candidates = nonNote;
  }
  candidates.sort((x, y) => y.msgs.length - x.msgs.length);
  const best = candidates[0];
  const values = best.msgs.map((m) => m.value ?? 0);
  const distinct = [...new Set(values)];
  const others = all.filter((g) => g !== best && g !== lsbOf(best)).map((g) => describeAddress(g.a));
  const base = { address: best.a, messages: best.msgs.length, values: distinct.slice(0, 24), description: describeAddress(best.a), others };

  if (best.a.kind === 'pitchBend') return { ...base, valueMode: 'pitch', reason: '14-bit pitch bend message (0–16383).' };
  if (best.a.kind === 'note') return { ...base, valueMode: 'button', reason: 'Note on/off: momentary button. Choose Toggle if the action should latch.' };
  const lsb = lsbOf(best);
  // A jog wheel sends CC n and n+32 for its platter and its rim. That is not a 14-bit position.
  if (lsb && shape !== 'relative') return { ...base, valueMode: 'absolute14', lsbNumber: lsb.a.number, reason: `High-resolution control: CC ${best.a.number} (MSB) + CC ${lsb.a.number} (LSB).` };
  if (distinct.every((v) => v === 0 || v === 127) || (distinct.length <= 2 && distinct.includes(0))) return { ...base, valueMode: 'button', reason: 'Only on/off values seen: button sending CC.' };
  const near64 = distinct.every((v) => Math.abs(v - 64) <= 12 && v !== 64);
  if (near64) return { ...base, valueMode: 'relative-64', reason: 'Values around 64: relative encoder (64 = no movement).' };
  const twos = distinct.every((v) => v <= 12 || v >= 116) && !distinct.includes(0);
  if (twos) return { ...base, valueMode: 'relative-2c', reason: 'Small steps up (1, 2…) and down (127, 126…): relative encoder.' };
  if (shape === 'relative') {
    // A jog wheel turned quickly sends larger steps, so decide by where the values cluster.
    const around64 = values.filter((v) => Math.abs(v - 64) < 32).length;
    return around64 > values.length / 2
      ? { ...base, valueMode: 'relative-64', reason: 'Most values lie around 64: relative wheel (64 = no movement).' }
      : { ...base, valueMode: 'relative-2c', reason: 'Values cluster at both ends of the range: relative wheel (1 up, 127 down).' };
  }
  return { ...base, valueMode: 'absolute', reason: 'Spread of values 0–127: absolute fader or knob.' };
}
