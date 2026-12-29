import { autoGainDb, barAtOrAfter, blendBars, nearestBeat, quantizedJump, quantizedStart, smartBlend, suggestNext, type BlendShape, type Grid } from '@core/smart/companion';
import type { Track } from '@shared/types';
import { engine, type DeckId } from '../audio/engine';
import { api, useStore, type AssistLevel } from '../store/store';
import { nextBarCtx, other, trackOf, usePerform } from './performStore';

// Beginner aids that change the sound. They run at help level ASSIST only; MANUAL, GUIDE and Artist Mode
// leave every control exactly as the DJ sets it. Anything the DJ touches by hand wins at once.

/** Help level in effect. Artist Mode is always raw. */
export function helpLevel(): AssistLevel {
  const s = useStore.getState();
  return s.artistMode ? 'MANUAL' : s.assist;
}
const on = () => helpLevel() === 'ASSIST';

export const gridOf = (t: Track | undefined): Grid | null => (t?.bpm && t.firstBeatSec !== null ? { bpm: t.bpm, firstBeat: t.firstBeatSec } : null);
const deckGrid = (d: DeckId) => gridOf(trackOf(engine.snapshot().decks[d].trackId));

// ------------------------------------------------------------------ progress: guidance steps back once it is learnt

const MIXES_KEY = 'echolive.mixes';
const LEARNT_AFTER = 3;
let mixes = Number(localStorage.getItem(MIXES_KEY)) || 0;
export const isLearnt = () => mixes >= LEARNT_AFTER;

/** Tracks that have been on air since EchoLive started; never suggested again. */
const played = new Set<string>();

/** Called when the other deck takes over the sound. */
export function noteMix(outTrack: string | null): void {
  if (outTrack) played.add(outTrack);
  mixes++;
  localStorage.setItem(MIXES_KEY, String(mixes));
}

/** Has been on air since EchoLive started. */
export const wasPlayed = (id: string) => played.has(id);

/** A stopped deck that still holds a track already mixed out. For the next mix it is as good as empty. */
export function isSpent(d: DeckId): boolean {
  const s = engine.snapshot().decks[d];
  return !s.playing && !!s.trackId && played.has(s.trackId) && s.position - s.cuePoint > 8;
}

/** Next track: the prepared set decides; without one, the easiest match in the library. */
export function nextTrackFor(live: DeckId): Track | null {
  const p = usePerform.getState();
  const cur = trackOf(engine.snapshot().decks[live].trackId);
  if (!cur) return null;
  if (p.version) return trackOf(p.version.items[p.index + 1]?.trackId) ?? null;
  return suggestNext(cur, useStore.getState().tracks, played);
}

// ------------------------------------------------------------------ smart crossfader

interface Blend {
  out: DeckId;
  base: BlendShape;
  /** Controls the DJ has taken over by hand during this blend. */
  manual: Set<keyof BlendShape>;
  doneAt: number | null;
}
let blend: Blend | null = null;
let blendTimer = 0;

function shape(b: Blend, s: BlendShape): void {
  const inn = other(b.out);
  if (!b.manual.has('outLow')) engine.assistMove(b.out, 'low', s.outLow);
  if (!b.manual.has('inLow')) engine.assistMove(inn, 'low', s.inLow);
  if (!b.manual.has('outFilter')) engine.assistMove(b.out, 'filter', s.outFilter);
}

/** Every manual crossfader move goes through here, from the screen and from the controller. */
export function moveCrossfader(x: number): void {
  engine.setCrossfader(x);
  const s = engine.snapshot();
  if (!on() || s.automation) return endBlend();
  if (blend && !(s.decks.A.playing && s.decks.B.playing)) endBlend();
  if (!blend) {
    if (!s.decks.A.playing || !s.decks.B.playing) return;
    const out = usePerform.getState().liveDeck;
    blend = { out, base: { outLow: engine.home(out).low, inLow: engine.home(other(out)).low, outFilter: engine.home(out).filter }, manual: new Set(), doneAt: null };
    blendTimer = window.setInterval(watchBlend, 100);
  }
  const t = blend.out === 'A' ? s.crossfader : 1 - s.crossfader;
  if (t <= 0.02) {
    shape(blend, blend.base);
    return endBlend();
  }
  shape(blend, smartBlend(t, blend.base));
  blend.doneAt = t >= 0.98 ? (blend.doneAt ?? performance.now()) : null;
}

/** The DJ moved a knob the smart crossfader was using: it is theirs for the rest of the blend. */
export function manualKnob(d: DeckId, knob: 'low' | 'filter'): void {
  if (!blend) return;
  if (knob === 'low') blend.manual.add(d === blend.out ? 'outLow' : 'inLow');
  else if (d === blend.out) blend.manual.add('outFilter');
}

/** Ends the help. The engine then puts bass and filter back where the DJ had them. */
export function endBlend(): void {
  blend = null;
  window.clearInterval(blendTimer);
  engine.endAssist();
}

/** Runs during a blend, whatever page is open, so that no knob is left off its normal position. */
function watchBlend(): void {
  if (!blend) return;
  const s = engine.snapshot();
  if (!on() || s.automation || !s.decks.A.playing || !s.decks.B.playing) return endBlend();
  if (!blend.doneAt || performance.now() - blend.doneAt <= 1500) return;
  const { out } = blend;
  endBlend();
  if (!engine.deckAudible(out)) void engine.togglePlay(out); // the old track is silent: stop it
}

// ------------------------------------------------------------------ quantize

export async function playDeck(d: DeckId): Promise<void> {
  const s = engine.snapshot();
  const ref = s.decks[other(d)];
  const me = s.decks[d];
  const g = deckGrid(d);
  const rg = deckGrid(other(d));
  if (on() && s.ready && me.loaded && !me.playing && ref.playing && g && rg && me.position < me.duration - 8) {
    const q = quantizedStart({ position: ref.position, rate: ref.rate, grid: rg }, { position: me.position, grid: g });
    engine.playAt(d, q.delay, q.from);
    return;
  }
  await engine.togglePlay(d);
}

/** Nearest beat on the deck when quantize is on, otherwise the position unchanged. */
export function onBeat(d: DeckId, sec: number): number {
  const g = deckGrid(d);
  return on() && g ? nearestBeat(sec, g) : sec;
}

export function jumpTo(d: DeckId, sec: number): void {
  const s = engine.snapshot().decks[d];
  const g = deckGrid(d);
  engine.seek(d, on() && g && s.playing ? quantizedJump(s.position, sec, g) : sec);
}

// ------------------------------------------------------------------ auto gain

const autoTrim: Record<DeckId, number> = { A: 0, B: 0 };

/** Sets TRIM so the new track is as loud as the one playing. A TRIM the DJ has set by hand is left alone. */
export function autoGain(d: DeckId): void {
  if (!on()) return;
  const s = engine.snapshot();
  if (Math.abs(s.decks[d].trim - autoTrim[d]) > 0.1) return;
  const ref = s.decks[other(d)];
  const db = ref.playing ? autoGainDb(trackOf(ref.trackId)?.rmsDb ?? null, ref.trim, trackOf(s.decks[d].trackId)?.rmsDb ?? null) : 0;
  if (db === null) return;
  autoTrim[d] = db;
  engine.setTrim(d, db);
}

// ------------------------------------------------------------------ mix over

export async function ensureSession(): Promise<void> {
  const p = usePerform.getState();
  if (p.sessionId) return;
  const id = await api.startSession(null, useStore.getState().assist);
  usePerform.getState().set('sessionId', id);
  p.logLine('Manual session started (no prepared set open).', 'info', { type: 'session_started' });
}

/**
 * One button: finds and loads the next track if needed, then plays the whole transition with moving controls.
 * `bars` is the longest blend wanted; a prepared transition always runs as prepared.
 */
export async function mixOver(bars = 16): Promise<void> {
  const p = usePerform.getState();
  const toast = useStore.getState().toast;
  const from = p.liveDeck;
  const to = other(from);
  if (engine.snapshot().automation || engine.snapshot().buildUp || !engine.snapshot().decks[from].playing) return;
  await ensureSession();
  if (!engine.snapshot().decks[to].loaded || isSpent(to)) {
    const next = nextTrackFor(from);
    if (!next) return toast('info', 'No matching track found. Load one on the other deck first.');
    if (!(await p.loadToDeck(to, next.id, true))) return;
  }
  const s = engine.snapshot();
  if (s.automation || !s.decks[from].playing) return;
  endBlend();
  const now = usePerform.getState();
  if (now.version && now.version.items[now.index + 1]?.trackId === s.decks[to].trackId) {
    await now.runPlannedTransition('Mix over', nextBarCtx(from)); // the prepared transition, as planned
    return;
  }
  const g = deckGrid(from);
  const mine = deckGrid(to);
  const out = s.decks[from];
  const end = trackOf(out.trackId)?.audioEndSec || out.duration;
  const left = out.loop ? Infinity : (end - out.position) / out.rate;
  if (mine && !s.decks[to].playing) engine.seek(to, barAtOrAfter(s.decks[to].position, mine));
  if (g && mine && now.canMatch(from, to)) await now.runPlannedTransition('Mix over', nextBarCtx(from), { template: 'smooth_blend', bars: Math.min(bars, blendBars(left, (4 * 60) / g.bpm / out.rate)), bassSwapAt: 0.5 });
  // Tempos that cannot be matched would clatter in a long blend: let the old track echo away instead.
  else await now.runPlannedTransition('Mix over', nextBarCtx(from), { template: 'echo_out', bars: undefined, durationSec: Math.max(1, Math.min(6, left - 1)) });
}

// ------------------------------------------------------------------ watching the clock

const RESCUE_BARS = 16;
let rescued: string | null = null; // track that already got its safety loop

/** Repeats the last four bars of the live deck, or lets the track run on at the end of the repeat. */
export function toggleSafetyLoop(): void {
  const p = usePerform.getState();
  const s = engine.snapshot().decks[p.liveDeck];
  if (s.loop) {
    rescued = s.trackId; // the DJ wants the track to go on: auto-rescue must not catch it again
    engine.requestLoopExit(p.liveDeck);
    return;
  }
  const g = deckGrid(p.liveDeck);
  if (!g || !engine.startGridLoop(p.liveDeck, g.bpm, g.firstBeat, 4, null)) return useStore.getState().toast('warning', 'No room for a 4-bar repeat here.');
  p.logLine(`Safety loop: deck ${p.liveDeck} repeats 4 bars`, 'action', { type: 'cheat', payload: { id: 'SAFETY_LOOP' } });
}

/** Four bars of shorter and shorter repeats on the live deck. Pressed again, it ends at the next bar. */
export function toggleBuildUp(): void {
  if (engine.snapshot().buildUp) return engine.endBuildUp();
  const p = usePerform.getState();
  const g = deckGrid(p.liveDeck);
  if (!g || !engine.startBuildUp(p.liveDeck, g.bpm, g.firstBeat)) return useStore.getState().toast('warning', 'No room for a build-up here.');
  p.logLine(`Build-up loop on deck ${p.liveDeck}`, 'action', { type: 'cheat', payload: { id: 'BUILD_UP' } });
}

/** True while the safety loop of auto-rescue is holding the live deck. */
export function isRescued(d: DeckId): boolean {
  const s = engine.snapshot().decks[d];
  return !!s.loop && rescued !== null && rescued === s.trackId;
}

/** Runs ten times a second while Perform is open. */
export function helpersTick(): void {
  const s = engine.snapshot();
  const p = usePerform.getState();
  if (!on() || s.automation || p.assistArmed) return;
  const live = s.decks[p.liveDeck];
  if (!live.playing || live.previewing || live.loop || s.decks[other(p.liveDeck)].playing || rescued === live.trackId) {
    if (live.trackId !== rescued && !live.loop) rescued = null;
    return;
  }
  if (p.version && p.index >= p.version.items.length - 1) return; // the last track of a set is meant to end
  const t = trackOf(live.trackId);
  const g = gridOf(t);
  if (!g) return;
  const left = ((t?.audioEndSec || live.duration) - live.position) / live.rate;
  if (left > (RESCUE_BARS * 4 * 60) / g.bpm / live.rate) return;
  if (engine.startGridLoop(p.liveDeck, g.bpm, g.firstBeat, 4, null)) {
    rescued = live.trackId;
    p.logLine(`Auto-rescue: deck ${p.liveDeck} loops 4 bars until the next track is mixed in`, 'action', { type: 'auto_rescue', payload: { trackId: live.trackId } });
  }
}
