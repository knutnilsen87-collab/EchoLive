import { addressKey, addressOf, type ParsedMidi } from '@core/midi/parse';
import { api } from '../store/store';

// Which messages the mixer really sends, one line per new message in the local log. When a control does not follow,
// the log shows whether it sent nothing, or something EchoLive did not know.

const seen = new Set<string>();
const MAX = 300;
const fresh: string[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

export function noteSeen(msg: ParsedMidi, label: string | null): void {
  const a = addressOf(msg);
  if (!a || seen.size >= MAX) return;
  const key = addressKey(a);
  if (seen.has(key)) return;
  seen.add(key);
  fresh.push(`${msg.hex} = ${label ?? 'UNKNOWN'}`);
  timer ??= setTimeout(flush, 5000);
}

function flush(): void {
  timer = null;
  // The log keeps 500 characters per field.
  const detail: Record<string, unknown> = { phase: 'midi-seen' };
  fresh.splice(0, 25).forEach((line, i) => (detail[`m${i + 1}`] = line.slice(0, 120)));
  void api.reportMidiDiagnostic(detail).catch(() => undefined);
  if (fresh.length) timer = setTimeout(flush, 100);
}
