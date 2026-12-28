import type { Track } from '@shared/types';
import { SYNC_PCT, tempoChange } from './match';

// Timing for "Hear the transition": the end of one track into the start of the next. Pure function.

export interface AuditionPlan {
  outFrom: number; // where the outgoing track starts playing, in its file
  inFrom: number; // where the incoming track starts, in its file
  lead: number; // seconds of the outgoing track alone
  overlap: number; // seconds both are heard
  tail: number; // seconds of the incoming track alone
  inRate: number; // playback rate that gives the incoming track the outgoing tempo
  onBeat: boolean; // both beat grids are known and lined up
}

type AuditionTrack = Pick<Track, 'bpm' | 'firstBeatSec' | 'audioStartSec' | 'audioEndSec' | 'durationSec'>;

const LEAD = 5;
const TAIL = 7;
const BLEND_BEATS = 16;

export function planAudition(a: AuditionTrack, b: AuditionTrack): AuditionPlan {
  const end = a.audioEndSec ?? a.durationSec;
  const pct = tempoChange(a.bpm, b.bpm);
  const plain = (): AuditionPlan => {
    const overlap = Math.min(2, end / 3);
    const lead = Math.min(LEAD + 3, end - overlap);
    return { outFrom: end - overlap - lead, inFrom: b.audioStartSec ?? 0, lead, overlap, tail: TAIL, inRate: 1, onBeat: false };
  };
  if (!a.bpm || pct === null || Math.abs(pct) > SYNC_PCT || a.firstBeatSec === null || b.firstBeatSec === null) return plain();
  const beat = 60 / a.bpm;
  const overlap = BLEND_BEATS * beat;
  // The blend starts on a bar line, so the first beats of both tracks land together.
  const bars = Math.floor((end - overlap - a.firstBeatSec) / (4 * beat));
  if (bars < 0) return plain();
  const blendAt = a.firstBeatSec + bars * 4 * beat;
  const lead = Math.min(LEAD, blendAt);
  return { outFrom: blendAt - lead, inFrom: b.firstBeatSec, lead, overlap, tail: TAIL, inRate: 1 / (1 + pct / 100), onBeat: true };
}
