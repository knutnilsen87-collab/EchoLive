import type { Track } from '@shared/types';
import { isGuessed, isUnsure, mainGenre } from '@core/smart/genre';

/** Genre in a list. A guess from the sound has a dashed frame, and a "?" when EchoLive was not sure. */
export function GenreLabel({ t, dim = false }: { t: Track; dim?: boolean }) {
  const name = mainGenre(t);
  if (!name) return <span className="text-[13px] text-slate-500 italic">No genre</span>;
  const guessed = isGuessed(t);
  return (
    <span
      data-testid="genre-label"
      data-guessed={guessed}
      title={guessed ? `${name}: guessed from the sound${isUnsure(t) ? ', and not sure' : ''}. You can change it in Track DNA.` : t.genre}
      className={`block w-fit max-w-full truncate text-[14px] ${dim ? 'text-slate-500' : 'text-slate-200'} ${guessed ? 'rounded-md border border-dashed border-white/30 px-1.5' : ''}`}
    >
      {name}
      {isUnsure(t) ? '?' : ''}
    </span>
  );
}
