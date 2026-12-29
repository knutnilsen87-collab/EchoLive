// When the controls EchoLive has moved go back to where the DJ had them. Pure functions: no audio, no UI.

export interface DeckState {
  playing: boolean;
  /** Reaches the room: playing, with its fader and the crossfader open. */
  heard: boolean;
}

/** `now`: nobody hears it. `glide`: this deck is alone on air, so the control moves slowly. `wait`: still mixing. */
export type GiveBack = 'now' | 'glide' | 'wait';

/** A deck must be silent this long before the mix counts as over: a quick flick of the crossfader does not. */
export const SETTLE_SEC = 1.5;

/**
 * @param mixed both decks have been heard together since the control was moved
 * @param aloneSec how long the two decks have not been heard together
 */
export function giveBack(own: DeckState, other: DeckState, mixed: boolean, aloneSec: number): GiveBack {
  if (!own.playing) return 'now';
  if (other.playing && (!mixed || (own.heard && other.heard) || aloneSec < SETTLE_SEC)) return 'wait';
  return own.heard ? 'glide' : 'now';
}

/** One step from `value` towards `home`; lands exactly on it. */
export function stepTowards(value: number, home: number, step: number): number {
  return Math.abs(home - value) <= step ? home : value + Math.sign(home - value) * step;
}
