import type { Track } from '@shared/types';
import { matchTracks, tempoChange } from './match';

// Everyday search phrases in English and Norwegian: "fits with Electric Ocean", "rolig", "litt raskere".

type QueryTrack = Pick<Track, 'id' | 'title' | 'bpm' | 'bpmSource' | 'bpmConfidence' | 'key' | 'keySource' | 'keyConfidence' | 'energy'>;

export interface PhraseQuery<T> {
  /** Track the search compares with, when the text names one ("fits with ..."). */
  reference: T | null;
  /** What EchoLive understood, shown under the search field. */
  understood: string[];
  /** Why part of the search could not be used. */
  problem: string | null;
  /** Words left over for the normal text, BPM and key search. */
  rest: string;
  test: (t: T) => boolean;
}

const word = (alternatives: string) => new RegExp(`(?<![\\p{L}\\d])(?:${alternatives})(?![\\p{L}\\d])`, 'iu');

const FITS = /(?<![\p{L}\d])(?:passer (?:sammen )?(?:med|til|etter)|fits? (?:with|after)|match(?:es)? with|goes with)\s+(.+)$/iu;
const LITTLE = '(?:(?:litt|a bit|a little|slightly) )?';
const PHRASES: Array<{ re: RegExp; text: string; needs: 'reference' | 'library'; test: (t: QueryTrack, ref: QueryTrack | null, calm: number, lively: number) => boolean }> = [
  { re: word(`${LITTLE}(?:raskere|fortere|faster)`), text: 'a little faster', needs: 'reference', test: (t, r) => within(tempoChange(r!.bpm, t.bpm), 0.3, 8) },
  { re: word(`${LITTLE}(?:saktere|tregere|slower)`), text: 'a little slower', needs: 'reference', test: (t, r) => within(tempoChange(r!.bpm, t.bpm), -8, -0.3) },
  { re: word(`${LITTLE}(?:roligere|calmer)`), text: 'calmer', needs: 'reference', test: (t, r) => t.energy !== null && r!.energy !== null && t.energy < r!.energy - 0.3 },
  { re: word(`${LITTLE}(?:mer (?:energi|driv)|more (?:energy|drive))`), text: 'more energy', needs: 'reference', test: (t, r) => t.energy !== null && r!.energy !== null && t.energy > r!.energy + 0.3 },
  { re: word('rolige?|calm|chill|mellow'), text: 'calm', needs: 'library', test: (t, _r, calm) => t.energy !== null && t.energy <= calm },
  { re: word('energiske?|mye energi|energetic|high energy'), text: 'high energy', needs: 'library', test: (t, _r, _c, lively) => t.energy !== null && t.energy >= lively }
];

const within = (v: number | null, lo: number, hi: number) => v !== null && v >= lo && v <= hi;

function findTitle<T extends QueryTrack>(tracks: T[], name: string): T | null {
  const q = name.trim().replace(/^["'«]|["'»]$/g, '').toLowerCase();
  if (!q) return null;
  const by = (f: (title: string) => boolean) => tracks.find((t) => f(t.title.toLowerCase()));
  return by((t) => t === q) ?? by((t) => t.startsWith(q)) ?? by((t) => t.includes(q)) ?? null;
}

/** Reads everyday phrases out of a search. Returns null when there are none, so normal search is unchanged. */
export function parsePhrases<T extends QueryTrack>(q: string, tracks: T[], selected: T | null): PhraseQuery<T> | null {
  let rest = q;
  const understood: string[] = [];
  let problem: string | null = null;
  let reference: T | null = null;
  const tests: Array<(t: T) => boolean> = [];

  const fits = FITS.exec(rest);
  if (fits) {
    rest = rest.slice(0, fits.index);
    reference = findTitle(tracks, fits[1]);
    if (reference) {
      const ref = reference;
      understood.push(`fits with ${ref.title}`);
      tests.push((t) => t.id !== ref.id && !['clash', 'unknown'].includes(matchTracks(ref, t).label));
    } else {
      problem = `No track called "${fits[1].trim()}".`;
      tests.push(() => false);
    }
  }

  const energies = tracks.map((t) => t.energy).filter((e): e is number => e !== null).sort((a, b) => a - b);
  const calm = energies[Math.floor((energies.length - 1) / 3)] ?? -1;
  const lively = energies[Math.ceil(((energies.length - 1) * 2) / 3)] ?? 11;
  for (const p of PHRASES) {
    if (!p.re.test(rest)) continue;
    rest = rest.replace(p.re, ' ');
    const base = reference ?? selected;
    if (p.needs === 'reference' && !base) {
      if (!problem) problem = `Click a track first, then search for "${p.text}".`;
      tests.push(() => false);
      continue;
    }
    understood.push(p.needs === 'reference' && !reference ? `${p.text} than ${base!.title}` : p.text);
    tests.push((t) => t.id !== (p.needs === 'reference' ? base!.id : '') && p.test(t, base, calm, lively));
  }
  if (!tests.length) return null;
  rest = rest.replace(/(?<![\p{L}\d])(?:og|and|men|but|som|that)(?![\p{L}\d])/giu, ' ').replace(/[,]/g, ' ').replace(/\s+/g, ' ').trim();
  return { reference, understood, problem, rest, test: (t) => tests.every((f) => f(t)) };
}
