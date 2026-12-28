import type { Track } from '@shared/types';
import { camelotRelation, tempoRelation } from '../autoset/harmony';
import { matchTracks, nextTracks } from './match';

// Decisions behind the beginner aids in Perform. Pure functions: no audio, no UI.

export const EQ_KILL = -26;

/** True when `b` can be mixed after `a` without a trained ear. Same answer as the labels in Library; a weak analysis never counts. */
export function fitsTogether(a: Track, b: Track): boolean {
  const m = matchTracks(a, b);
  return a.id !== b.id && !m.caution && (m.label === 'seamless' || m.label === 'lift');
}

/** The best match after `cur`. When only clashes are left, the easiest of them: Perform should not run dry. Null when nothing has a usable tempo. */
export function suggestNext(cur: Track, tracks: Track[], exclude: ReadonlySet<string>): Track | null {
  const good = nextTracks(cur, tracks.filter((t) => !exclude.has(t.id)), 1)[0];
  if (good) return good.track;
  let best: { t: Track; s: number } | null = null;
  for (const t of tracks) {
    if (t.id === cur.id || exclude.has(t.id) || t.fileStatus !== 'ok' || !t.playable) continue;
    const tempo = tempoRelation(cur.bpm, t.bpm);
    if (!tempo || tempo.pct > 8) continue; // outside the tempo range SYNC can reach
    const key = camelotRelation(cur.key, t.key)?.score ?? 0.3;
    const energy = cur.energy !== null && t.energy !== null ? 1 - Math.min(1, Math.abs(cur.energy - t.energy) / 5) : 0.5;
    const s = (1 - tempo.pct / 8) * 0.5 + key * 0.4 + energy * 0.1;
    if (!best || s > best.s) best = { t, s };
  }
  return best?.t ?? null;
}

/** A first track that everything else in the app can work with: tempo and beats are known. */
export function firstTrack(tracks: Track[]): Track | null {
  const ok = tracks.filter((t) => t.fileStatus === 'ok' && t.playable);
  return ok.find((t) => t.bpm && t.firstBeatSec !== null) ?? ok[0] ?? null;
}

/** Playback rate that gives `inBpm` the tempo of `outBpm` (half and double time included), or null outside ±8 %. */
export function syncRate(outBpm: number | null | undefined, inBpm: number | null | undefined): number | null {
  if (!outBpm || !inBpm) return null;
  let target = outBpm;
  if (target / inBpm > 1.5) target /= 2;
  if (inBpm / target > 1.5) target *= 2;
  const r = target / inBpm;
  return r < 0.92 || r > 1.08 ? null : r;
}

const ramp = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));

export interface BlendShape {
  outLow: number;
  inLow: number;
  outFilter: number;
}

/**
 * Smart crossfader: what the bass and the filter do while the DJ only moves the crossfader. t = 0 is the
 * outgoing track alone, 1 the incoming alone. The basslines swap around the middle and never play together
 * at full level; the outgoing track thins out at the end.
 */
export function smartBlend(t: number, base: BlendShape): BlendShape {
  const mix = (from: number, to: number, k: number) => from + (to - from) * k;
  return {
    outLow: mix(base.outLow, Math.min(base.outLow, EQ_KILL), ramp(t, 0.4, 0.52)),
    inLow: mix(Math.min(base.inLow, EQ_KILL), base.inLow, ramp(t, 0.48, 0.6)),
    outFilter: Math.max(base.outFilter, 0.45 * ramp(t, 0.7, 1))
  };
}

export interface Grid {
  bpm: number;
  firstBeat: number;
}

const beatLen = (g: Grid) => 60 / g.bpm;

/** Nearest beat to `sec` in the file, never before the start of the file. */
export function nearestBeat(sec: number, g: Grid): number {
  const b = beatLen(g);
  let n = Math.round((sec - g.firstBeat) / b);
  while (g.firstBeat + n * b < 0) n++;
  return g.firstBeat + n * b;
}

/** First bar line at or after `sec` (a beat already within 30 ms counts). */
export function barAtOrAfter(sec: number, g: Grid): number {
  const bar = 4 * beatLen(g);
  return g.firstBeat + Math.ceil((sec - g.firstBeat - 0.03) / bar) * bar;
}

/**
 * Quantized start against a playing deck: wait for its next beat and start on the beat with the same place
 * in the bar, as close to the wanted position as possible.
 */
export function quantizedStart(ref: { position: number; rate: number; grid: Grid }, own: { position: number; grid: Grid }, minLead = 0.04): { delay: number; from: number } {
  const rb = beatLen(ref.grid);
  const beats = (ref.position - ref.grid.firstBeat) / rb;
  const n = Math.ceil(beats + (minLead * ref.rate) / rb);
  const delay = ((n - beats) * rb) / ref.rate;
  const ob = beatLen(own.grid);
  const near = Math.round((own.position - own.grid.firstBeat) / ob);
  let shift = (((n - near) % 4) + 4) % 4;
  if (shift === 3 && own.grid.firstBeat + (near - 1) * ob >= 0) shift = -1;
  let m = near + shift;
  while (own.grid.firstBeat + m * ob < 0) m += 4;
  return { delay, from: own.grid.firstBeat + m * ob };
}

/** Quantized jump while playing: land on the cue's beat but keep the place inside the beat, so the rhythm holds. */
export function quantizedJump(position: number, cue: number, g: Grid): number {
  const b = beatLen(g);
  let phase = (position - g.firstBeat) / b;
  phase -= Math.round(phase); // -0.5..0.5
  const to = nearestBeat(cue, g) + phase * b;
  return to < 0 ? to + b : to;
}

/** TRIM that brings a track to the loudness of the reference. Boost is limited so peaks stay under control. */
export function autoGainDb(refRms: number | null, refTrim: number, rms: number | null): number | null {
  if (refRms === null || rms === null) return null;
  return Math.round(Math.max(-8, Math.min(4, refRms + refTrim - rms)) * 10) / 10;
}

/** Longest bass-swap blend that fits in what is left of the outgoing track. */
export function blendBars(secondsLeft: number, barSec: number): number {
  return [16, 8, 4].find((b) => b * barSec <= secondsLeft - 1) ?? 2;
}

/** How much of the bass and of the rest is heard with these EQ and filter settings (approximation for the display). */
export function audibleBands(eq: { low: number; mid: number; high: number }, filter: number): { low: number; rest: number; bright: number } {
  const g = (db: number) => (db <= EQ_KILL + 0.5 ? 0 : Math.pow(10, db / 20));
  const lp = Math.max(0, -filter);
  const hp = Math.max(0, filter);
  const mid = g(eq.mid) * (1 - 0.6 * lp) * (1 - 0.6 * hp);
  const high = g(eq.high) * (1 - lp);
  return { low: g(eq.low) * Math.max(0, 1 - 3 * hp), rest: (mid + high) / 2, bright: Math.min(1, high) };
}
