// Headphone cue routing decision. Pure: the audio engine applies the result.
// Falls back to "master only" (cue not routed) with a clear reason whenever isolation is not possible.

export type CueMode = 'off' | 'separate-device' | 'channel-pair';

export interface CuePlan {
  /** What will actually be built. */
  route: 'master-only' | 'separate-device' | 'channel-pair';
  error: string | null;
}

export function planCueRouting(mode: CueMode, cueSinkId: string, masterSinkId: string, maxChannelCount: number): CuePlan {
  if (mode === 'channel-pair') {
    if (maxChannelCount >= 4) return { route: 'channel-pair', error: null };
    return { route: 'master-only', error: `The master output reports ${maxChannelCount} channels; channels 3/4 are not available.` };
  }
  if (mode === 'separate-device') {
    if (!cueSinkId) return { route: 'master-only', error: 'Choose a headphone output device.' };
    const same = cueSinkId === masterSinkId || ((cueSinkId === 'default' || cueSinkId === '') && (masterSinkId === '' || masterSinkId === 'default'));
    if (same) return { route: 'master-only', error: 'Headphone output is the same device as the master — not isolated. Choose another device.' };
    return { route: 'separate-device', error: null };
  }
  return { route: 'master-only', error: null };
}
