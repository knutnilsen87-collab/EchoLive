import { Heart } from 'lucide-react';
import type { Track } from '@shared/types';
import { api, errText, useStore } from '../store/store';

/** Marks the track as a favorite, the same mark as in Library and Prepare. Saved with the track at once. */
export function FavoriteButton({ track, size, testId }: { track: Track; size: number; testId?: string }) {
  const on = track.favorite;
  const label = on ? 'Remove from favorites' : 'Add to favorites, so you find it again in Library';
  const toggle = async () => {
    try {
      await api.patchTrack(track.id, { favorite: !on });
    } catch (e) {
      useStore.getState().toast('error', errText(e));
    }
  };
  return (
    <button type="button" data-testid={testId} aria-label={label} aria-pressed={on} title={label} onClick={() => void toggle()}
      className={`flex shrink-0 items-center justify-center rounded-lg transition-colors ${on ? 'text-pink-400' : 'text-slate-400 hover:bg-white/[0.1] hover:text-pink-300'}`} style={{ width: size * 1.45, height: size * 1.45 }}>
      <Heart className={on ? 'fill-pink-400' : ''} style={{ width: size, height: size }} />
    </button>
  );
}
