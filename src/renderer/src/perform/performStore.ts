import { create } from 'zustand';
import { syncRate } from '@core/smart/companion';
import { presetFx, type SetItem, type SetVersion, type Track, type TransitionPlan } from '@shared/types';
import { engine, type DeckId } from '../audio/engine';
import { api, errText, useStore } from '../store/store';
import { autoGain } from './helpers';

// Live performance state. Time-critical audio runs in the engine on the audio clock; this store only
// decides WHEN to schedule something, never computes audio itself. No model calls are involved.

export type Direction = 'NONE' | 'MORE_ENERGY' | 'GO_DEEPER' | 'KEEP_HERE';

export interface LogLine {
  t: number;
  text: string;
  kind: 'info' | 'action' | 'warning' | 'deviation' | 'crowd';
}

export interface NextBestOption {
  kind: 'SAFE' | 'LIFT' | 'WILD';
  id: string;
  reason: string;
}

interface PerformState {
  version: SetVersion | null;
  setName: string;
  sessionId: string | null;
  index: number; // set item currently on air (or about to start)
  liveDeck: DeckId;
  assistArmed: boolean;
  log: LogLine[];
  buyTime: { deck: DeckId; bars: number; startedAt: number } | null;
  direction: Direction;
  nextBest: NextBestOption[] | null;
  micOn: boolean;
  targetEnd: number | null; // epoch ms the set should end
  crowd: 'LOVE' | 'KEEP' | 'LOSING' | null;
  showtimeUntil: number | null;
  /** Deck that was just mixed out and still runs silently. */
  mixedOut: DeckId | null;

  openSet(version: SetVersion, setName: string): Promise<void>;
  closeSet(): Promise<void>;
  logLine(text: string, kind?: LogLine['kind'], event?: { type: string; payload?: Record<string, unknown> }): void;
  armAssist(): void;
  disarmAssist(reason: string): void;
  loadToDeck(deck: DeckId, trackId: string, fromPlan?: boolean): Promise<boolean>;
  loadNextFromSet(): Promise<void>;
  takeOver(): void;
  /** True when tempo matching can bring deck `to` to the tempo of deck `from`. */
  canMatch(from: DeckId, to: DeckId): boolean;
  runPlannedTransition(reason: string, startAt?: number, override?: Partial<TransitionPlan>): Promise<boolean>;
  set<K extends keyof PerformState>(k: K, v: PerformState[K]): void;
}

export const other = (d: DeckId): DeckId => (d === 'A' ? 'B' : 'A');

export function trackOf(id: string | null | undefined): Track | undefined {
  return id ? useStore.getState().byId.get(id) : undefined;
}

/** End of the playable part of an item (seconds in file). */
export function itemEnd(item: SetItem, t: Track | undefined): number {
  return item.endSec ?? (t?.audioEndSec && t.audioEndSec > 0 ? t.audioEndSec : (t?.durationSec ?? 0));
}

/** Planned start of the transition out of `item` (seconds in the outgoing file). */
export function plannedOutStart(item: SetItem, t: Track | undefined): number {
  const plan = item.transition;
  const end = itemEnd(item, t);
  if (!plan) return end;
  if (plan.outStartSec !== null && plan.outStartSec !== undefined) return plan.outStartSec;
  let s = end - plan.durationSec;
  if (t?.bpm && t.firstBeatSec !== null) {
    const bar = (4 * 60) / t.bpm;
    s = t.firstBeatSec + Math.floor((s - t.firstBeatSec) / bar) * bar;
  }
  return Math.max(item.startSec, s);
}

/** Context time of the next bar line on a deck, or now if no grid. */
export function nextBarCtx(deck: DeckId, minLead = 0.08): number | undefined {
  const ctx = engine.ctx;
  if (!ctx) return undefined;
  const snap = engine.snapshot().decks[deck];
  const t = trackOf(snap.trackId);
  if (!snap.playing || !t?.bpm || t.firstBeatSec === null) return undefined;
  const bar = (4 * 60) / t.bpm;
  const pos = snap.position;
  let next = t.firstBeatSec + Math.ceil((pos - t.firstBeatSec) / bar) * bar;
  if ((next - pos) / snap.rate < minLead) next += bar;
  return ctx.currentTime + (next - pos) / snap.rate;
}

/**
 * Sets the incoming deck's playback rate so its tempo matches the outgoing deck (±8 % range,
 * half/double-time aware). Pitch follows (no key lock). Returns the rate or null if not possible.
 */
export function matchTempo(from: DeckId, to: DeckId): number | null {
  const s = engine.snapshot();
  const tOut = trackOf(s.decks[from].trackId);
  const tIn = trackOf(s.decks[to].trackId);
  if (!tOut?.bpm || !tIn?.bpm || s.decks[to].playing) return null;
  const r = syncRate(tOut.bpm * (s.decks[from].playing ? s.decks[from].rate : 1), tIn.bpm);
  if (r === null) return null;
  engine.setRate(to, r);
  return r;
}

export const usePerform = create<PerformState>((set, get) => ({
  version: null,
  setName: '',
  sessionId: null,
  index: 0,
  liveDeck: 'A',
  assistArmed: false,
  log: [],
  buyTime: null,
  direction: 'NONE',
  nextBest: null,
  micOn: false,
  targetEnd: null,
  crowd: null,
  showtimeUntil: null,
  mixedOut: null,

  async openSet(version, setName) {
    const prev = get().sessionId;
    if (prev) await api.endSession(prev).catch(() => undefined);
    const sessionId = await api.startSession(version.id, useStore.getState().assist);
    // Start from clean decks when nothing is on air (e.g. tracks left over from a Prepare preview).
    const snap = engine.snapshot();
    let liveDeck: DeckId = 'A';
    if (!snap.decks.A.playing && !snap.decks.B.playing && !snap.automation) {
      engine.eject('A');
      engine.eject('B');
      if (engine.ctx) engine.setCrossfader(0);
    } else if (snap.decks.B.playing && engine.deckAudible('B')) liveDeck = 'B';
    set({ version, setName, sessionId, index: 0, liveDeck, assistArmed: false, log: [], buyTime: null, nextBest: null });
    useStore.getState().set('loadedVersion', version);
    get().logLine(`Opened "${setName}" v${version.versionNo} (${version.items.length} tracks). Same version as in Prepare.`, 'info', { type: 'set_opened', payload: { versionId: version.id } });
  },

  async closeSet() {
    const id = get().sessionId;
    if (id) await api.endSession(id).catch(() => undefined);
    set({ version: null, sessionId: null, assistArmed: false });
    useStore.getState().set('loadedVersion', null);
  },

  logLine(text, kind = 'info', event) {
    set({ log: [{ t: Date.now(), text, kind }, ...get().log].slice(0, 300) });
    const sid = get().sessionId;
    if (sid && event) void api.logSessionEvent(sid, event.type, { ...(event.payload ?? {}), text });
  },

  armAssist() {
    const st = useStore.getState();
    if (st.assist !== 'ASSIST') {
      st.toast('warning', 'Switch the help level to ASSIST first.');
      return;
    }
    if (!get().version) {
      st.toast('warning', 'Open a saved set first. Assist only runs prepared transitions from a saved set.');
      return;
    }
    if (!engine.ready) {
      st.toast('warning', 'Enable audio first.');
      return;
    }
    set({ assistArmed: true });
    get().logLine('ASSIST armed by DJ. Prepared transitions will run at their planned points.', 'action', { type: 'assist_armed' });
  },

  disarmAssist(reason) {
    if (!get().assistArmed) return;
    set({ assistArmed: false });
    get().logLine(`ASSIST disarmed: ${reason}`, 'action', { type: 'assist_disarmed', payload: { reason } });
  },

  async loadToDeck(deck, trackId, fromPlan = false) {
    const st = useStore.getState();
    const t = trackOf(trackId);
    if (!t) return false;
    if (t.fileStatus !== 'ok') {
      st.toast('error', `"${t.title}" is ${t.fileStatus}. Relink it in the Library.`);
      return false;
    }
    // Never over the track people are dancing to, whatever asked for it: click, drag, LOAD key or a cheat pad.
    const now = engine.snapshot();
    const n = deck === 'A' ? 1 : 2;
    if (now.decks[deck].playing && (deck === get().liveDeck || engine.deckAudible(deck))) {
      st.toast('warning', `Deck ${n} is on air, so it is locked. Load on deck ${n === 1 ? 2 : 1} instead.`);
      return false;
    }
    if (now.automation && (now.automation.from === deck || now.automation.to === deck)) {
      st.toast('warning', `Deck ${n} is in a mix. Wait until it is done, or press Take over.`);
      return false;
    }
    try {
      await engine.load(deck, trackId);
      const v = get().version;
      const planned = v?.items.some((i) => i.trackId === trackId);
      get().logLine(`Loaded "${t.title}" on deck ${deck}${planned ? '' : ' (not in the prepared set)'}`, planned || fromPlan ? 'info' : 'deviation', {
        type: planned || fromPlan ? 'load' : 'deviation',
        payload: { deck, trackId, inPlan: !!planned }
      });
      // Start at the planned in-point / audible start
      const item = v?.items.find((i) => i.trackId === trackId);
      const prevItem = v && item ? v.items[v.items.indexOf(item) - 1] : undefined;
      const start = prevItem?.transition?.inStartSec ?? item?.startSec ?? t.audioStartSec ?? 0;
      if (start > 0) engine.seek(deck, start);
      engine.decks[deck].cuePoint = start;
      autoGain(deck);
      return true;
    } catch (e) {
      st.toast('error', errText(e));
      return false;
    }
  },

  async loadNextFromSet() {
    const { version, index, liveDeck } = get();
    if (!version) return;
    const snap = engine.snapshot();
    const live = snap.decks[liveDeck];
    // Before anything plays, deck A gets the first track.
    if (!live.trackId && !snap.decks[other(liveDeck)].trackId) {
      await get().loadToDeck(liveDeck, version.items[index].trackId, true);
      return;
    }
    const next = version.items[index + 1];
    if (!next) {
      useStore.getState().toast('info', 'This is the last track of the set.');
      return;
    }
    await get().loadToDeck(other(liveDeck), next.trackId, true);
  },

  canMatch(from, to) {
    const s = engine.snapshot();
    return syncRate((trackOf(s.decks[from].trackId)?.bpm ?? 0) * s.decks[from].rate, trackOf(s.decks[to].trackId)?.bpm) !== null;
  },

  takeOver() {
    const r = engine.takeOver();
    const wasArmed = get().assistArmed;
    set({ assistArmed: false });
    if (get().buyTime) set({ buyTime: { ...get().buyTime!, bars: 0 } });
    get().logLine(
      r.cancelled ? 'TAKE OVER: automation cancelled, levels held where they were. Full manual control.' : 'TAKE OVER: no automation was running. Full manual control.',
      'action',
      { type: 'take_over', payload: { cancelled: r.cancelled, assistWasArmed: wasArmed, crossfader: r.crossfader } }
    );
    useStore.getState().toast('success', 'TAKE OVER — you have full manual control. Re-arm Assist to resume automation.');
  },

  async runPlannedTransition(reason, startAt, override) {
    const { version, index, liveDeck } = get();
    const from = liveDeck;
    const to = other(liveDeck);
    const snap = engine.snapshot();
    if (!snap.decks[to].loaded) {
      useStore.getState().toast('warning', `Load the next track on deck ${to} first.`);
      return false;
    }
    const item = version?.items[index];
    const inPlan = !!version && version.items[index + 1]?.trackId === snap.decks[to].trackId;
    const base: TransitionPlan = (inPlan && item?.transition) || {
      template: 'smooth_blend',
      durationSec: 30,
      bars: null,
      outStartSec: null,
      inStartSec: snap.decks[to].position,
      bassSwapAt: 0.5,
      approved: false,
      locked: false,
      showtimeAllowed: false,
      note: ''
    };
    const plan = { ...base, ...override };
    // A pad that picks its own transition type also gets that type's effects, not the prepared ones.
    if (override?.template && !override.fx) plan.fx = presetFx(override.template);
    // bars -> seconds at the outgoing tempo when known
    const tOut = trackOf(snap.decks[from].trackId);
    if (override?.bars && tOut?.bpm) plan.durationSec = (override.bars * 4 * 60) / tOut.bpm / snap.decks[from].rate;
    plan.inStartSec = snap.decks[to].playing ? snap.decks[to].position : (snap.decks[to].position ?? plan.inStartSec);
    const rate = matchTempo(from, to);
    try {
      await engine.runTransition(from, to, { ...plan, beatSec: tOut?.bpm ? 60 / (tOut.bpm * snap.decks[from].rate) : null }, startAt, reason);
      if (rate && Math.abs(rate - 1) > 0.0005) get().logLine(`Tempo matched: deck ${to} at ${((rate - 1) * 100).toFixed(2)} %`, 'info');
      get().logLine(`${reason}: ${plan.template.replace('_', ' ')} ${Math.round(plan.durationSec)} s, deck ${from} → ${to}${inPlan ? '' : ' (outside the plan)'}`, inPlan ? 'action' : 'deviation', {
        type: inPlan ? 'transition' : 'deviation',
        payload: { from, to, template: plan.template, durationSec: plan.durationSec, reason, inPlan }
      });
      return true;
    } catch (e) {
      useStore.getState().toast('error', errText(e));
      return false;
    }
  },

  set(k, v) {
    set({ [k]: v } as Partial<PerformState>);
  }
}));
