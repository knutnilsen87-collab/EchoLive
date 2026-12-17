// MIDI action router. Pure decision logic; the renderer injects the audio engine and Perform actions.
//
// Rules:
// - Manual input wins over automation: moving a control that automation owns (crossfader, low EQ of a
//   deck in a transition) triggers TAKE OVER first. TAKE OVER holds levels, so there is no jump.
// - Continuous controls use soft takeover: they only act once the physical position reaches the
//   software value, so a mismatched fader never causes a sudden gain change.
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
  cue(d: Deck): void;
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

export class MidiRouter {
  readonly soft = new SoftTakeover(0.04);
  private fourteen = new FourteenBit();
  private toggles = new Map<string, boolean>();
  private shift = false;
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
    const p = this.profile();
    const m = (this.shift ? findMapping(p, msg, 'shift') : null) ?? findMapping(p, msg, 'primary');
    if (!m) return null;
    const label = ACTION_BY_ID.get(m.action)?.label ?? m.action;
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
      if (!isPress(msg)) return null; // act on press only
      if (m.valueMode === 'toggle') this.toggles.set(m.id, !this.toggles.get(m.id));
      return this.button(m.action, def.deck);
    }
    if (def.shape === 'relative') {
      const delta = m.valueMode === 'relative-2c' || m.valueMode === 'relative-64' ? relativeDelta(msg.value ?? 0, m.valueMode) : (msg.value ?? 64) - 64;
      return this.relative(m.action, def.deck, delta);
    }
    const v = absoluteValue(m, msg, this.fourteen);
    if (v === null) return null;
    return this.continuous(m.action, def.deck, v);
  }

  private needAudio(): string | null {
    return this.target.snapshot().ready ? null : 'audio not enabled';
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
        t.hotCue(deck, Number(action.charAt(6)) - 1);
        return null;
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

  private continuous(action: string, deck: Deck | undefined, v: number): string | null {
    const t = this.target;
    let s = t.snapshot();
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
      const out = this.soft.process(action, v, sw);
      if (out === null) {
        const diff = sw - v;
        return `pickup: move ${diff > 0 ? 'up' : 'down'} to ${Math.round(sw * 100)}%`;
      }
      set(out);
      return null;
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
