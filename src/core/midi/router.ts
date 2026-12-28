// MIDI action router. Pure decision logic; the renderer injects the audio engine and Perform actions.
//
// Rules:
// - Manual input wins over automation: moving a control that automation owns (crossfader, low EQ of a
//   deck in a transition) triggers TAKE OVER first. TAKE OVER holds levels, so there is no jump.
// - The mixer is the truth. While nothing can be heard, a control takes over at once, wherever it sits.
//   While a track plays it uses soft takeover, so a mismatched fader never causes a sudden gain change.
// - A track is never loaded onto a deck that is playing.
// - Cheat Deck actions run only when the Perform pad is available; assigning a button does not make
//   an unavailable function available. TAKE OVER is always accepted.

import { ACTION_BY_ID } from './actions';
import { absoluteValue, findMapping, FourteenBit, isPress, relativeDelta, SoftTakeover, type HardwareProfile, type MidiMapping } from './mapping';
import type { ParsedMidi } from './parse';

export type Deck = 'A' | 'B';
type Band = 'low' | 'mid' | 'high';

export interface RouterDeckState {
  loaded: boolean;
  playing: boolean;
  gain: number;
  trim: number;
  eq: { low: number; mid: number; high: number };
  filter: number;
  rate: number;
  position: number;
}

export interface RouterSnapshot {
  ready: boolean;
  crossfader: number;
  automation: { from: Deck; to: Deck } | null;
  decks: Record<Deck, RouterDeckState>;
}

export interface RouterTarget {
  snapshot(): RouterSnapshot;
  togglePlay(d: Deck): void;
  /** CUE pressed and let go: a deck standing on its CUE point plays while the button is held. */
  cue(d: Deck): void;
  cueRelease(d: Deck): void;
  setDeckGain(d: Deck, v: number): void;
  setCrossfader(x: number): void;
  setEq(d: Deck, band: Band, db: number): void;
  setTrim(d: Deck, db: number): void;
  setFilter(d: Deck, v: number): void;
  setRate(d: Deck, r: number): void;
  seek(d: Deck, sec: number): void;
  setLoopIn(d: Deck): void;
  setLoopOut(d: Deck): boolean;
  reloop(d: Deck): void;
  togglePfl(d: Deck): void;
  takeOver(reason: string): void;
  load(d: Deck, trackId: string): void;
  browseRows(d: Deck): string[];
  getBrowseIndex(): number;
  setBrowseIndex(i: number): void;
  sync(d: Deck): boolean;
  hotCue(d: Deck, n: number): void;
  setPadMode(d: Deck, mode: 'HOT_CUE' | 'BEAT_LOOP'): void;
  /** Auto beat loop of n beats. Returns the reason when it cannot run. */
  beatLoop(d: Deck, beats: number): string | null;
  /** Runs a Perform pad if available. */
  cheat(padId: string): { ok: boolean; reason?: string };
  notify(kind: 'info' | 'warning', text: string): void;
}

// ------------------------------------------------------------------ value scales (0..1 <-> engine units)

export const EQ_KILL_DB = -26;
export const EQ_MAX_DB = 6;
export const TRIM_MIN_DB = -12;
export const TRIM_MAX_DB = 9;
export const TEMPO_RANGE = 0.08;

/** Centre (0.5) = 0 dB; left half to kill, right half to +max. */
export function normToDb(v: number, min: number, max: number): number {
  return v < 0.5 ? min * (1 - v / 0.5) : ((v - 0.5) / 0.5) * max;
}
export function dbToNorm(db: number, min: number, max: number): number {
  return db < 0 ? 0.5 * (1 - db / min) : 0.5 + (db / max) * 0.5;
}
export const normToFilter = (v: number) => v * 2 - 1;
export const filterToNorm = (f: number) => (f + 1) / 2;
export const normToRate = (v: number) => 1 + (v * 2 - 1) * TEMPO_RANGE;
export const rateToNorm = (r: number) => ((r - 1) / TEMPO_RANGE + 1) / 2;

/** The last physical control that was recognised: feeds the on-screen XDJ-RX mirror. */
export interface MappedTouch {
  action: string;
  /** Buttons: pressed (true) or released (false). Knobs and encoders: always true. */
  pressed: boolean;
  /** Physical position 0..1 of an absolute control, otherwise null. */
  value: number | null;
  /** Steps of a relative control, otherwise 0. */
  delta: number;
}

export class MidiRouter {
  readonly soft = new SoftTakeover(0.04);
  private fourteen = new FourteenBit();
  private toggles = new Map<string, boolean>();
  private shift = false;
  /** Last known physical position 0..1 per action. The unit does not report positions until a control is moved. */
  private physical = new Map<string, number>();
  private lastPress = new Map<string, number>();
  /** Set by handle() for every mapped message, including button releases; null for unmapped messages. */
  lastTouch: MappedTouch | null = null;
  private jog: Record<Deck, { base: number; timer: ReturnType<typeof setTimeout> | null } | null> = { A: null, B: null };

  constructor(
    private target: RouterTarget,
    private profile: () => HardwareProfile
  ) {}

  get shiftHeld(): boolean {
    return this.shift;
  }

  /** Returns a monitor label such as "Deck A Play/Pause" or null when unmapped. */
  handle(msg: ParsedMidi): string | null {
    this.lastTouch = null;
    const p = this.profile();
    const m = (this.shift ? findMapping(p, msg, 'shift') : null) ?? findMapping(p, msg, 'primary');
    if (!m) return null;
    const label = ACTION_BY_ID.get(m.action)?.label ?? m.action;
    this.lastTouch = { action: m.action, pressed: ACTION_BY_ID.get(m.action)?.shape === 'button' ? isPress(msg) : true, value: null, delta: 0 };
    if (msg.type === 'cc' && this.lastTouch.pressed && ACTION_BY_ID.get(m.action)?.shape === 'button') {
      // A CC button may repeat its "on" message; one press must not act twice.
      const now = Date.now();
      const repeat = now - (this.lastPress.get(m.id) ?? -Infinity) < 250;
      this.lastPress.set(m.id, now);
      if (repeat) return label;
    } else if (msg.type === 'cc') this.lastPress.delete(m.id);
    // The unit sends its own message for a pad in each pad mode, so a hot cue pad tells which mode it is in.
    const deck = ACTION_BY_ID.get(m.action)?.deck;
    if (deck && this.lastTouch.pressed && m.action.startsWith('HOTCUE') && p.mappings.some((x) => x.action === `BEATLOOP1_${deck}` && x.address)) this.target.setPadMode(deck, 'HOT_CUE');
    const note = this.dispatch(m, msg);
    return note ? `${label} — ${note}` : label;
  }

  /** Runs a mapping's action. Returns an optional note for the monitor. */
  dispatch(m: MidiMapping, msg: ParsedMidi): string | null {
    const def = ACTION_BY_ID.get(m.action);
    if (!def) return 'unknown action';
    if (m.action === 'LAYER_SHIFT') {
      this.shift = m.valueMode === 'toggle' ? (isPress(msg) ? !this.shift : this.shift) : isPress(msg);
      return this.shift ? 'secondary layer' : 'primary layer';
    }
    if (def.shape === 'button') {
      if (!isPress(msg)) {
        this.release(m.action);
        return null; // everything but CUE acts on press only
      }
      if (m.valueMode === 'toggle') this.toggles.set(m.id, !this.toggles.get(m.id));
      if (def.group === 'mirror') return 'mirror only';
      return this.button(m.action, def.deck);
    }
    if (def.shape === 'relative') {
      const delta = m.valueMode === 'relative-2c' || m.valueMode === 'relative-64' ? relativeDelta(msg.value ?? 0, m.valueMode) : (msg.value ?? 64) - 64;
      if (this.lastTouch) this.lastTouch.delta = delta;
      if (def.group === 'mirror') return 'mirror only';
      return this.relative(m.action, def.deck, delta);
    }
    const v = absoluteValue(m, msg, this.fourteen);
    if (v === null) return null;
    if (this.lastTouch) this.lastTouch.value = v;
    if (def.group === 'mirror') return 'mirror only';
    return this.continuous(m.action, def.deck, v);
  }

  private needAudio(): string | null {
    return this.target.snapshot().ready ? null : 'audio not enabled';
  }

  /** Runs a button action from the on-screen mirror, with the same rules as the physical button. */
  press(action: string): string | null {
    const def = ACTION_BY_ID.get(action);
    if (!def || def.shape !== 'button') return 'not a button';
    return def.group === 'mirror' ? 'no function in EchoLive yet' : this.button(action, def.deck);
  }

  /** A button was let go, on the unit or on screen. Only CUE cares. */
  release(action: string): void {
    const deck = ACTION_BY_ID.get(action)?.deck;
    if (deck && action === `CUE_${deck}`) this.target.cueRelease(deck);
  }

  private button(action: string, deck?: Deck): string | null {
    const t = this.target;
    const s = t.snapshot();
    if (action === 'CHEAT_TAKE_OVER') {
      t.takeOver('hardware TAKE OVER');
      return null;
    }
    if (action.startsWith('CHEAT_')) {
      const padId = ACTION_BY_ID.get(action)?.padId ?? '';
      const r = t.cheat(padId);
      if (!r.ok) {
        t.notify('warning', `${ACTION_BY_ID.get(action)?.label}: ${r.reason ?? 'unavailable'}`);
        return `not run: ${r.reason ?? 'unavailable'}`;
      }
      return null;
    }
    if (!deck) return null;
    const d = s.decks[deck];
    switch (action.replace(/_[AB]$/, '')) {
      case 'PLAY':
        if (!d.loaded) return 'deck empty';
        if (!s.ready) return this.needAudio();
        if (!d.playing) this.adopt(deck);
        t.togglePlay(deck);
        return null;
      case 'CUE':
        if (!d.loaded) return 'deck empty';
        t.cue(deck);
        return null;
      case 'LOAD': {
        if (d.playing) {
          t.notify('warning', `Deck ${deck} is playing. Stop it before loading another track.`);
          return 'refused: deck playing';
        }
        if (s.automation && (s.automation.from === deck || s.automation.to === deck)) return 'refused: deck in a transition';
        const rows = t.browseRows(deck);
        const id = rows[Math.min(Math.max(0, t.getBrowseIndex()), rows.length - 1)];
        if (!id) return 'no track selected';
        t.load(deck, id);
        return null;
      }
      case 'LOOP_IN':
        t.setLoopIn(deck);
        return null;
      case 'LOOP_OUT':
        return t.setLoopOut(deck) ? null : 'set Loop In first';
      case 'RELOOP':
        t.reloop(deck);
        return null;
      case 'SYNC':
        return t.sync(deck) ? null : 'tempo unknown, out of range or deck playing';
      case 'HOTCUE1':
      case 'HOTCUE2':
      case 'HOTCUE3':
      case 'HOTCUE4':
        t.hotCue(deck, Number(action.charAt(6)) - 1);
        return null;
      case 'PADMODE_HOTCUE':
        t.setPadMode(deck, 'HOT_CUE');
        return null;
      case 'PADMODE_BEATLOOP':
        t.setPadMode(deck, 'BEAT_LOOP');
        return null;
      case 'BEATLOOP1':
      case 'BEATLOOP2':
      case 'BEATLOOP4':
      case 'BEATLOOP8':
        return t.beatLoop(deck, Number(action.charAt(8)));
      case 'HEADPHONE_CUE':
        t.togglePfl(deck);
        return null;
    }
    return null;
  }

  private relative(action: string, deck: Deck | undefined, delta: number): string | null {
    const t = this.target;
    if (action === 'BROWSE') {
      const len = Math.max(t.browseRows('A').length, t.browseRows('B').length);
      const next = Math.max(0, Math.min(Math.max(0, len - 1), t.getBrowseIndex() + Math.sign(delta) * Math.min(8, Math.abs(delta))));
      t.setBrowseIndex(next);
      return `row ${next + 1}`;
    }
    if (action.startsWith('JOG_') && deck) {
      const d = t.snapshot().decks[deck];
      if (!d.loaded) return 'deck empty';
      if (!d.playing) {
        t.seek(deck, Math.max(0, d.position + delta * 0.02));
        return 'scrub';
      }
      // Pitch bend while playing: temporary rate change, restored 150 ms after the last tick.
      const j = this.jog[deck] ?? { base: d.rate, timer: null };
      if (j.timer) clearTimeout(j.timer);
      const bend = Math.max(-0.1, Math.min(0.1, delta * 0.004));
      t.setRate(deck, j.base * (1 + bend));
      j.timer = setTimeout(() => {
        t.setRate(deck, j.base);
        this.jog[deck] = null;
      }, 150);
      this.jog[deck] = j;
      return 'nudge';
    }
    return null;
  }

  /** Nothing can be heard that this control would change. */
  private isFree(action: string, deck: Deck | undefined, s: RouterSnapshot): boolean {
    if (!s.ready || s.automation) return false;
    if (!deck) return !s.decks.A.playing && !s.decks.B.playing;
    // A tempo set by SYNC is kept, also before the deck starts.
    return !s.decks[deck].playing && (!action.startsWith('TEMPO_') || s.decks[deck].rate === 1);
  }

  /**
   * Sets silent controls to where they physically are: for one deck just before it starts, or for all when the
   * audio has just come on. TRIM is left alone for a single deck, because auto-gain has set it for the track.
   */
  adopt(deck?: Deck): void {
    for (const [action, v] of this.physical) {
      const d = ACTION_BY_ID.get(action)?.deck;
      if (deck && (d !== deck || action.startsWith('TRIM_') || action.startsWith('TEMPO_'))) continue;
      if (this.isFree(action, d, this.target.snapshot())) this.continuous(action, d, v);
    }
  }

  private continuous(action: string, deck: Deck | undefined, v: number): string | null {
    const t = this.target;
    this.physical.set(action, v);
    let s = t.snapshot();
    if (!s.ready) return this.needAudio();
    const owned = (d: Deck) => !!s.automation && (s.automation.from === d || s.automation.to === d);
    // Manual priority: touching a control automation owns hands control back to the DJ first.
    if (action === 'CROSSFADER' || (action.startsWith('EQ_LOW_') && deck && owned(deck)) || (action.startsWith('VOLUME_') && deck && owned(deck))) {
      if (s.automation) {
        t.takeOver(`hardware ${ACTION_BY_ID.get(action)?.label ?? action}`);
        this.soft.reset(action);
        s = t.snapshot();
      }
    }
    const apply = (sw: number, set: (x: number) => void): string | null => {
      const out = this.soft.process(action, v, sw, this.isFree(action, deck, s));
      if (out !== null) set(out);
      return this.soft.isEngaged(action) ? null : `catching up: mixer ${Math.round(v * 100)}%, sound ${Math.round((out ?? sw) * 100)}%`;
    };
    if (action === 'CROSSFADER') return apply(s.crossfader, (x) => t.setCrossfader(x));
    if (!deck) return null;
    const d = s.decks[deck];
    const base = action.replace(/_[AB]$/, '');
    switch (base) {
      case 'VOLUME':
        return apply(d.gain, (x) => t.setDeckGain(deck, x));
      case 'EQ_HIGH':
      case 'EQ_MID':
      case 'EQ_LOW': {
        const band = base.slice(3).toLowerCase() as Band;
        return apply(dbToNorm(d.eq[band], EQ_KILL_DB, EQ_MAX_DB), (x) => t.setEq(deck, band, normToDb(x, EQ_KILL_DB, EQ_MAX_DB)));
      }
      case 'TRIM':
        return apply(dbToNorm(d.trim, TRIM_MIN_DB, TRIM_MAX_DB), (x) => t.setTrim(deck, normToDb(x, TRIM_MIN_DB, TRIM_MAX_DB)));
      case 'FILTER':
        return apply(filterToNorm(d.filter), (x) => t.setFilter(deck, normToFilter(x)));
      case 'TEMPO':
        if (this.jog[deck]) return 'jog active';
        return apply(Math.max(0, Math.min(1, rateToNorm(d.rate))), (x) => t.setRate(deck, normToRate(x)));
    }
    return null;
  }

  reset(): void {
    this.soft.reset();
    this.shift = false;
  }
}
