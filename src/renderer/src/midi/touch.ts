import { controlFor } from '@core/midi/xdjrx';
import type { MappedTouch } from '@core/midi/router';

// Live state of the physical controls for the on-screen XDJ-RX. A plain map, not a store: a spinning
// jog wheel sends hundreds of messages per second, and the mirror reads this on its own 30 fps redraw.

export interface TouchState {
  t: number;
  /** Button currently held. */
  down: boolean;
  /** Physical position 0..1 of a fader or knob, null when unknown. */
  value: number | null;
}

const touches = new Map<string, TouchState>();
const GLOW_MS = 450;
let last: { action: string; t: number } | null = null;

export function recordTouch(x: MappedTouch, isButton: boolean): void {
  const id = controlFor(x.action);
  if (!id) return;
  const prev = touches.get(id);
  const now = performance.now();
  touches.set(id, { t: x.pressed ? now : (prev?.t ?? now), down: isButton && x.pressed, value: x.value ?? prev?.value ?? null });
  if (x.pressed) noteUse(x.action, now);
}

// ------------------------------------------------------------------ what the DJ is touching, and how familiar it is

const USES_KEY = 'echolive.controlUses';
const FAMILIAR_AFTER = 3;
const uses: Record<string, number> = (() => {
  try {
    return JSON.parse(localStorage.getItem(USES_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
})();
const kindOf = (action: string) => action.replace(/_[AB]$/, '');
let hover: { action: string; t: number } | null = null;

/** Records that a control was used, on screen or on the hardware. One turn of a knob counts once. */
export function noteUse(action: string, now = performance.now()): void {
  if (!last || last.action !== action || now - last.t > 1500) {
    const k = kindOf(action);
    uses[k] = (uses[k] ?? 0) + 1;
    localStorage.setItem(USES_KEY, JSON.stringify(uses));
  }
  last = { action, t: now };
}

/** Used often enough that its everyday line is no longer needed. */
export const isFamiliar = (action: string) => (uses[kindOf(action)] ?? 0) > FAMILIAR_AFTER;

export function setHover(action: string | null): void {
  hover = action ? { action, t: performance.now() } : null;
}

/** The control to explain now: one just touched or pointed at. A pointer left lying there stops counting. */
export function inFocus(now = performance.now()): string | null {
  if (last && now - last.t < 2500) return last.action;
  return hover && now - hover.t < 5000 ? hover.action : null;
}

export function touchOf(id: string): TouchState | undefined {
  return touches.get(id);
}

export function isGlowing(id: string, now = performance.now()): boolean {
  const s = touches.get(id);
  return !!s && (s.down || now - s.t < GLOW_MS);
}

export function lastTouched(): { action: string; t: number } | null {
  return last;
}
