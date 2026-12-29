import type { Track } from '@shared/types';
import { camelotRelation } from '../autoset/harmony';

// The one answer to "does this track fit after that one?", in everyday words. Library, Track DNA and
// Perform all use it, so a track never gets two different answers. Pure functions: no audio, no UI.

export type MatchLabel = 'seamless' | 'lift' | 'short' | 'clash' | 'unknown';

export type MatchTrack = Pick<Track, 'id' | 'bpm' | 'bpmSource' | 'bpmConfidence' | 'key' | 'keySource' | 'keyConfidence' | 'energy'>;

export interface TrackMatch {
  label: MatchLabel;
  /** 0..100 for ranking and display; null when there is too little data. Not a probability. */
  score: number | null;
  /** Why, in one plain sentence without music theory. */
  reason: string;
  /** What the DJ should do about the tempo, if anything. */
  hint: string | null;
  /** Set when the answer rests on a weak BPM or key estimate. */
  caution: string | null;
  /** Tempo change from the first track to the second in percent (half and double time included). */
  tempoPct: number | null;
}

export const MATCH_NAME: Record<MatchLabel, string> = { seamless: 'Seamless', lift: 'Energy lift', short: 'Short mix', clash: 'Clash', unknown: 'Not sure' };

const CLOSE_PCT = 4; // up to here a long blend sounds natural
const LIFT_FROM_PCT = 2;
const LIFT_TO_PCT = 6;
export const SYNC_PCT = 8; // tempo range of the decks

const WEAK_KEY = 0.2;
const WEAK_BPM = 0.3;

/** Signed tempo change in percent from a to b, treating half and double time as the same tempo. */
export function tempoChange(a: number | null, b: number | null): number | null {
  if (!a || !b) return null;
  return [b, b * 2, b / 2].map((x) => ((x - a) / a) * 100).reduce((best, p) => (Math.abs(p) < Math.abs(best) ? p : best));
}

const isWeak = (source: Track['bpmSource'], confidence: number | null, limit: number) => source === 'estimated' && confidence !== null && confidence < limit;

function cautionFor(a: MatchTrack, b: MatchTrack): string | null {
  const key = [a, b].some((t) => t.key && isWeak(t.keySource, t.keyConfidence, WEAK_KEY));
  const bpm = [a, b].some((t) => t.bpm && isWeak(t.bpmSource, t.bpmConfidence, WEAK_BPM));
  if (key && bpm) return 'The analysis is unsure here. Trust your ears.';
  if (key) return 'The analysis is unsure about the melody. Trust your ears.';
  return bpm ? 'The analysis is unsure about the tempo. Trust your ears.' : null;
}

function tempoHint(pct: number): string | null {
  const p = Math.abs(pct);
  if (p < 0.3) return null;
  const amount = p < 2 ? 'Slightly' : p <= CLOSE_PCT ? 'A little' : 'Clearly';
  return `${amount} ${pct > 0 ? 'faster' : 'slower'}: use SYNC`;
}

function missing(a: MatchTrack, b: MatchTrack): string {
  const bpm = !a.bpm || !b.bpm;
  const key = !a.key || !b.key;
  return `${bpm && key ? 'Tempo and melody are' : bpm ? 'The tempo is' : 'The melody is'} not analysed yet, so listen before you mix.`;
}

/** How well `b` works right after `a`. */
export function matchTracks(a: MatchTrack, b: MatchTrack): TrackMatch {
  const pct = tempoChange(a.bpm, b.bpm);
  const caution = cautionFor(a, b);
  // Two tracks get along equally well in either order, so use the kinder of the two directions.
  const forward = camelotRelation(a.key, b.key);
  const back = camelotRelation(b.key, a.key);
  const key = forward && back ? Math.max(forward.score, back.score) : null;
  const energy = a.energy !== null && b.energy !== null ? b.energy - a.energy : null;

  const tempoFit = pct === null ? 0 : Math.max(0, 1 - Math.abs(pct) / 10);
  const energyFit = energy === null ? 0.5 : Math.max(0, 1 - Math.abs(energy) / 5);
  const fit = tempoFit * 0.45 + (key ?? 0) * 0.4 + energyFit * 0.15;
  // Each label has its own score range, so a better label always ranks higher.
  const result = (label: MatchLabel, lo: number, hi: number, reason: string, hint: string | null): TrackMatch => ({
    label,
    score: Math.round(Math.max(lo, lo + fit * (hi - lo) - (caution ? 10 : 0))),
    reason,
    hint,
    caution,
    tempoPct: pct
  });

  const tooFar = pct !== null && Math.abs(pct) > SYNC_PCT;
  const melodiesClash = key !== null && key < 0.4;
  if (tooFar || melodiesClash) {
    const speed = pct !== null && pct > 0 ? 'faster' : 'slower';
    const reason =
      tooFar && melodiesClash
        ? `Much ${speed}, and the melodies do not fit together.`
        : tooFar
          ? `Much ${speed}. Too big a jump for a normal mix.`
          : 'The melodies are likely to clash. Only mix over plain drums.';
    return result('clash', 0, 39, reason, null);
  }
  if (pct === null || key === null) return { label: 'unknown', score: null, reason: missing(a, b), hint: pct === null ? null : tempoHint(pct), caution: null, tempoPct: pct };

  const hint = tempoHint(pct);
  if (key < 0.8) return result('short', 40, 74, 'The melodies only partly fit. Mix over the drums and keep it short.', hint);

  const calmer = energy !== null && energy <= -1.5;
  const faster = pct >= LIFT_FROM_PCT && pct <= LIFT_TO_PCT;
  const harder = energy !== null && energy >= 1.5;
  if (!calmer && (faster || (harder && Math.abs(pct) <= CLOSE_PCT))) {
    const reason = faster && harder ? 'Faster and with more drive. Good when you want to build the party.' : faster ? 'Picks up the pace a little. Good when you want to build the party.' : 'Same feel with more drive. Good for getting people dancing.';
    return result('lift', 75, 100, reason, hint);
  }
  if (Math.abs(pct) > CLOSE_PCT) return result('short', 40, 74, `Fits in mood, but clearly ${pct > 0 ? 'faster' : 'slower'}. Keep the mix short.`, hint);
  const sameTempo = Math.abs(pct) < 1.5;
  const reason = calmer
    ? 'Fits well and takes the energy down. Good for a breather.'
    : sameTempo && key === 1
      ? 'Same mood and tempo. A safe transition.'
      : sameTempo
        ? 'Same tempo and the melodies fit. A safe transition.'
        : 'Close in tempo and the melodies fit. Easy to blend.';
  return result('seamless', 75, 100, reason, hint);
}

export interface Suggestion<T> {
  track: T;
  match: TrackMatch;
}

type Candidate = MatchTrack & Pick<Track, 'fileStatus' | 'playable' | 'versionRole' | 'productionId' | 'title'>;

/** Best next tracks after `from`. Clashes and tracks without enough data are left out, so the list can be short. */
export function nextTracks<T extends Candidate>(from: T, tracks: T[], count = 5): Array<Suggestion<T>> {
  const ranked = tracks
    .filter((t) => t.id !== from.id && t.fileStatus === 'ok' && t.playable && t.versionRole !== 'do_not_play' && t.versionRole !== 'archived')
    .filter((t) => !t.productionId || t.productionId !== from.productionId)
    .map((track) => ({ track, match: matchTracks(from, track) }))
    .filter((s) => s.match.label !== 'clash' && s.match.label !== 'unknown')
    .sort((x, y) => compareMatch(x.match, y.match) || x.track.title.localeCompare(y.track.title));
  const seen = new Set<string>();
  return ranked
    .filter(({ track }) => {
      if (!track.productionId) return true;
      if (seen.has(track.productionId)) return false; // one version of each production is enough
      seen.add(track.productionId);
      return true;
    })
    .slice(0, count);
}

/** Sort order: best match first, tracks without data between the usable ones and the clashes. */
export function compareMatch(x: TrackMatch, y: TrackMatch): number {
  return (y.score ?? 39.5) - (x.score ?? 39.5);
}
