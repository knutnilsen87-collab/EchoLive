import type { Track } from '@shared/types';

// Sorting and grouping the library by genre.

/** Model score below which a guessed genre is shown with a question mark. */
export const SURE_SCORE = 0.4;

type GenreTrack = Pick<Track, 'genre' | 'genreSource' | 'genreConfidence'>;

/** Offered when correcting a genre, together with the genres already in the library. */
export const COMMON_GENRES = ['Acid House', 'Afro House', 'Amapiano', 'Deep House', 'Disco', 'Drum n Bass', 'Electro House', 'Garage House', 'House', 'Melodic House', 'Minimal', 'Nu-Disco', 'Organic House', 'Progressive House', 'Tech House', 'Techno', 'Trance', 'Tribal House', 'UK Garage'];

/** The genre a track is filed under. File tags can hold several ("Deep House, House"); the first one counts. */
export const mainGenre = (t: Pick<Track, 'genre'>) => t.genre.split(/[,;]/)[0].trim();

const groupKey = (genre: string) => genre.toLowerCase().replace(/[\s-]+/g, ' ');

export const isGuessed = (t: GenreTrack) => t.genre !== '' && t.genreSource === 'estimated';
export const isUnsure = (t: GenreTrack) => isGuessed(t) && (t.genreConfidence ?? 0) < SURE_SCORE;

export interface GenreGroup<T> {
  /** Empty for tracks without a genre. */
  name: string;
  tracks: T[];
}

/** Tracks per genre in alphabetical order (reversed with dir -1). Tracks without a genre always come last. Order inside a group is kept. */
export function groupByGenre<T extends Pick<Track, 'genre'>>(tracks: T[], dir: 1 | -1 = 1): Array<GenreGroup<T>> {
  const groups = new Map<string, GenreGroup<T>>();
  for (const t of tracks) {
    const name = mainGenre(t);
    const key = groupKey(name);
    const g = groups.get(key);
    if (g) g.tracks.push(t);
    else groups.set(key, { name, tracks: [t] });
  }
  return [...groups.values()].sort((a, b) => (!a.name || !b.name ? Number(!a.name) - Number(!b.name) : a.name.localeCompare(b.name) * dir));
}

/** Genres to choose from: the library's own first spelling wins over the standard list. */
export function genreChoices(tracks: Array<Pick<Track, 'genre'>>): string[] {
  const all = new Map<string, string>();
  for (const g of [...tracks.map(mainGenre), ...COMMON_GENRES]) if (g && !all.has(groupKey(g))) all.set(groupKey(g), g);
  return [...all.values()].sort((a, b) => a.localeCompare(b));
}
