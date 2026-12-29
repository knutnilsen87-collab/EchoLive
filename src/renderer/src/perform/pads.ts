import { create } from 'zustand';
import type { CuePoint } from '@shared/types';
import { engine, type DeckId } from '../audio/engine';
import { api, errText, useStore } from '../store/store';
import { jumpTo, onBeat } from './helpers';
import { trackOf } from './performStore';

// Performance pads, shared by the on-screen XDJ-RX and the physical one. They follow the hardware:
// HOT CUE pads store a cue when empty and jump to it when set; AUTO BEAT LOOP pads loop 1/2/4/8 beats.

export type PadMode = 'HOT_CUE' | 'BEAT_LOOP';

interface PadState {
  mode: Record<DeckId, PadMode>;
  cues: Record<DeckId, CuePoint[]>;
  setMode(d: DeckId, m: PadMode): void;
  refresh(d: DeckId): Promise<void>;
}

export const usePads = create<PadState>((set, get) => ({
  mode: { A: 'HOT_CUE', B: 'HOT_CUE' },
  cues: { A: [], B: [] },
  setMode(d, m) {
    set({ mode: { ...get().mode, [d]: m } });
  },
  async refresh(d) {
    const id = engine.snapshot().decks[d].trackId;
    const cues = id ? await api.listCues(id) : [];
    if (engine.snapshot().decks[d].trackId === id) set({ cues: { ...get().cues, [d]: cues } });
  }
}));

/** Runs a change to the saved cue points of the deck, then shows the result on the pads and the waveforms. */
async function change(fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
    await Promise.all((['A', 'B'] as DeckId[]).map((d) => usePads.getState().refresh(d))); // both decks can hold the same track
  } catch (e) {
    useStore.getState().toast('error', errText(e));
  }
}

/** Saves hot cue A-D at a spot in the track. A pad that is already in use is left alone. */
export async function storeHotCue(d: DeckId, slot: number, sec: number): Promise<void> {
  const trackId = engine.snapshot().decks[d].trackId;
  if (!trackId) return;
  await change(async () => {
    if ((await api.listCues(trackId)).some((x) => x.kind === 'hot' && x.slot === slot)) return;
    await api.saveCue({ trackId, kind: 'hot', slot, positionSec: sec, lengthSec: null, label: '', color: null, source: 'manual' });
    useStore.getState().toast('info', `Hot cue ${String.fromCharCode(65 + slot)} stored on deck ${d === 'A' ? 1 : 2}.`);
  });
}

export const moveCue = (cue: CuePoint, sec: number): Promise<void> => change(() => api.saveCue({ ...cue, positionSec: sec, source: 'manual' }));
export const deleteCue = (cue: CuePoint): Promise<void> => change(() => api.deleteCue(cue.id));

export async function hotCue(d: DeckId, slot: number): Promise<void> {
  const s = engine.snapshot().decks[d];
  if (!s.trackId || !s.loaded) return;
  const pos = onBeat(d, s.position);
  try {
    const existing = (await api.listCues(s.trackId)).find((x) => x.kind === 'hot' && x.slot === slot);
    if (engine.snapshot().decks[d].trackId !== s.trackId) return;
    if (existing) jumpTo(d, existing.positionSec);
    else await storeHotCue(d, slot, pos);
  } catch (e) {
    useStore.getState().toast('error', errText(e));
  }
}

/** Returns why the loop could not start, or null. Pressing the active loop length again leaves the loop. */
export function beatLoop(d: DeckId, beats: number): string | null {
  const s = engine.snapshot().decks[d];
  const t = trackOf(s.trackId);
  if (!s.loaded) return 'deck empty';
  if (!t?.bpm || t.firstBeatSec === null) return 'needs BPM and beatgrid';
  if (s.loop && Math.abs(s.loop.end - s.loop.start - (beats * 60) / t.bpm) < 0.01) {
    engine.reloop(d);
    return null;
  }
  return engine.startBeatLoop(d, t.bpm, t.firstBeatSec, beats) ? null : 'no room for the loop';
}
