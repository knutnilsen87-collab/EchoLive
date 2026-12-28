// Loudness warning and build-up loop in Perform. Pure functions: no audio, no UI.

const LOUDNESS_LIMIT_DB = 3;

export interface Loudness {
  rmsDb: number | null;
  trim: number;
}

/** Difference that is still there after TRIM, from the measured loudness of both tracks. Null when it is small or unknown. */
export function loudnessGap(playing: Loudness, next: Loudness): 'louder' | 'quieter' | null {
  if (playing.rmsDb === null || next.rmsDb === null) return null;
  const gap = next.rmsDb + next.trim - (playing.rmsDb + playing.trim);
  return Math.abs(gap) < LOUDNESS_LIMIT_DB ? null : gap > 0 ? 'louder' : 'quieter';
}

const BUILD_UP: Array<{ until: number; length: number }> = [
  { until: 8, length: 4 },
  { until: 12, length: 2 },
  { until: 14, length: 1 },
  { until: 16, length: 0.5 }
];

/**
 * Build-up loop: the repeats get shorter over four bars. `beats` counts from the bar line the loop started on.
 * Returns the loop length in beats, or null when the track should run on: always on a bar line, so it stays in time.
 */
export function buildUpLength(beats: number, ending = false): number | null {
  if ((ending || beats >= 16) && beats >= 4 && beats % 4 < 0.4) return null;
  return BUILD_UP.find((s) => beats < s.until)?.length ?? 0.5;
}
