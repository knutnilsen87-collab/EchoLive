import type { Track } from '@shared/types';
import { matchTracks, nextTracks, type MatchTrack, type TrackMatch } from './match';

// "Build a flow": a chain where every track fits the one before it. Pure functions: no audio, no UI.

export type FlowMood = 'steady' | 'build' | 'calm';

export type FlowTrack = MatchTrack & Pick<Track, 'title' | 'fileStatus' | 'playable' | 'versionRole' | 'productionId'>;

const DIRECTION: Record<FlowMood, -1 | 0 | 1> = { steady: 0, build: 1, calm: -1 };
const BEAM = 12; // chains kept per step, so one good pick early does not lead into a dead end

/** How well the step from `a` to `b` moves in the wanted direction, -1..1. */
function moodFit(start: FlowTrack, a: FlowTrack, b: FlowTrack, m: TrackMatch, mood: FlowMood): number {
  const dir = DIRECTION[mood];
  const pct = Math.max(-1, Math.min(1, (m.tempoPct ?? 0) / 4));
  const from = dir ? a.energy : start.energy; // a steady flow stays close to where it started
  const energy = from !== null && b.energy !== null ? Math.max(-1, Math.min(1, (b.energy - from) / 2)) : 0;
  const way = dir * (energy * 0.6 + pct * 0.4);
  return dir ? (way < 0 ? way * 2 : way) : -(Math.abs(energy) * 0.6 + Math.abs(pct) * 0.4);
}

/** A clear step the wrong way, such as a big drop in energy while building up. */
function wrongWay(a: FlowTrack, b: FlowTrack, m: TrackMatch, mood: FlowMood): boolean {
  const dir = DIRECTION[mood];
  const energy = a.energy !== null && b.energy !== null ? (b.energy - a.energy) * dir : 0;
  return energy < -0.7 || (m.tempoPct ?? 0) * dir < -2;
}

/** Up to `count` tracks including the start. Shorter when nothing more fits: clashes and steps against the mood are never used to fill up. */
export function buildFlow<T extends FlowTrack>(start: T, tracks: T[], mood: FlowMood, count: number): T[] {
  let chains: Array<{ list: T[]; score: number }> = [{ list: [start], score: 0 }];
  for (let i = 1; i < count; i++) {
    const grown = chains.flatMap(({ list, score }) => {
      const last = list[list.length - 1];
      return nextTracks(last, unused(tracks, list), tracks.length)
        .filter(({ track, match }) => !wrongWay(last, track, match, mood))
        .map(({ track, match }) => ({
          list: [...list, track],
          score: score + match.score! / 100 + moodFit(start, last, track, match, mood) * 0.5
        }));
    });
    if (!grown.length) break;
    chains = grown.sort((x, y) => y.score - x.score).slice(0, BEAM);
  }
  return chains[0].list;
}

/** Tracks for one place in the flow, best first: each fits both the track before and the track after. */
export function flowOptions<T extends FlowTrack>(flow: T[], index: number, tracks: T[]): T[] {
  const prev = flow[index - 1];
  const next = flow[index + 1];
  const worst = (t: T) => Math.min(matchTracks(prev, t).score!, next ? matchTracks(t, next).score ?? 0 : 100);
  const rest = flow.filter((_, i) => i !== index);
  return nextTracks(prev, unused(tracks, rest), tracks.length)
    .map((s) => s.track)
    .filter((t) => !next || !['clash', 'unknown'].includes(matchTracks(t, next).label))
    .sort((x, y) => worst(y) - worst(x));
}

function unused<T extends FlowTrack>(tracks: T[], list: T[]): T[] {
  const ids = new Set(list.map((t) => t.id));
  const productions = new Set(list.map((t) => t.productionId).filter(Boolean));
  return tracks.filter((t) => !ids.has(t.id) && !productions.has(t.productionId));
}
