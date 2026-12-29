// Filename conventions used to *suggest* version relationships. Never used to merge automatically.

export const AUDIO_EXTENSIONS = ['wav', 'mp3', 'flac', 'aiff', 'aif', 'm4a', 'aac', 'ogg', 'opus'] as const;

/** Chromium's decoder (used for playback) supports these. AIFF is decoded by EchoLive's own PCM reader. */
export const CHROMIUM_DECODABLE = new Set(['wav', 'mp3', 'flac', 'm4a', 'aac', 'ogg', 'opus']);
export const PCM_DECODABLE = new Set(['wav', 'aiff', 'aif']);

export function extOf(path: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(path);
  return m ? m[1].toLowerCase() : '';
}

export function isAudioFile(path: string): boolean {
  return (AUDIO_EXTENSIONS as readonly string[]).includes(extOf(path));
}

const VERSION_PATTERNS: Array<[RegExp, string]> = [
  [/\b(?:master)\s*v?\s*(\d+)\b/i, 'Master $1'],
  [/\bmaster\s*(\d+)\b/i, 'Master $1'],
  [/\bmaster\b/i, 'Master'],
  [/\bfinal\b/i, 'Final'],
  [/\bextended(?:\s+mix)?\b/i, 'Extended'],
  [/\binstrumental\b/i, 'Instrumental'],
  [/\bacapella\b|\ba\s*cappella\b/i, 'Acapella'],
  [/\bradio\s*edit\b/i, 'Radio Edit'],
  [/\bdub(?:\s+mix)?\b/i, 'Dub'],
  [/\bremix\b/i, 'Remix'],
  [/\bstems?\b/i, 'Stems'],
  [/\bv\s?(\d+)\b/i, 'v$1']
];

const STRIP = [
  /\(([^)]*)\)/g,
  /\[([^\]]*)\]/g,
  /\b(?:master\s*v?\s*\d+|master\s*\d+|master|final|extended(?:\s+mix)?|instrumental|acapella|a\s*cappella|radio\s*edit|dub(?:\s+mix)?|remix|stems?|v\s?\d+|mix)\b/gi,
  /\b\d{2,3}\s*bpm\b/gi
];

export interface ParsedName {
  title: string;
  artist: string | null;
  versionLabel: string | null;
  productionName: string;
}

export function parseFileName(fileName: string): ParsedName {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  let artist: string | null = null;
  let title = base;
  const dash = base.split(/\s+-\s+/);
  if (dash.length >= 2 && dash[0].length < 60) {
    artist = dash[0].trim();
    title = dash.slice(1).join(' - ').trim();
  }
  let versionLabel: string | null = null;
  for (const [re, label] of VERSION_PATTERNS) {
    const m = re.exec(title);
    if (m) {
      versionLabel = label.replace('$1', m[1] ?? '');
      break;
    }
  }
  let production = title;
  for (const re of STRIP) production = production.replace(re, ' ');
  production = production.replace(/[-–_.,]+\s*$/g, '').replace(/\s+/g, ' ').trim();
  if (!production) production = title;
  return { title, artist, versionLabel, productionName: production };
}

// ---------------------------------------------------------------- keys

const CAMELOT_MAJOR: Record<string, string> = {
  B: '1B', 'F#': '2B', Gb: '2B', Db: '3B', 'C#': '3B', Ab: '4B', 'G#': '4B', Eb: '5B', 'D#': '5B', Bb: '6B', 'A#': '6B',
  F: '7B', C: '8B', G: '9B', D: '10B', A: '11B', E: '12B'
};
const CAMELOT_MINOR: Record<string, string> = {
  'G#': '1A', Ab: '1A', 'D#': '2A', Eb: '2A', 'A#': '3A', Bb: '3A', F: '4A', C: '5A', G: '6A', D: '7A', A: '8A', E: '9A',
  B: '10A', 'F#': '11A', Gb: '11A', 'C#': '12A', Db: '12A'
};
// Open Key notation (1m..12m / 1d..12d) maps onto Camelot with an offset of 7.
function openKeyToCamelot(n: number, mode: 'm' | 'd'): string {
  const c = ((n + 6) % 12) + 1;
  return `${c}${mode === 'm' ? 'A' : 'B'}`;
}

/** Normalise key text from tags / rekordbox ("Am", "A minor", "8A", "1m", "F#m") to Camelot. */
export function toCamelot(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;
  let m = /^(1[0-2]|[1-9])\s*([ABab])$/.exec(s);
  if (m) return `${Number(m[1])}${m[2].toUpperCase()}`;
  m = /^(1[0-2]|[1-9])\s*([mdMD])$/.exec(s);
  if (m) return openKeyToCamelot(Number(m[1]), m[2].toLowerCase() as 'm' | 'd');
  m = /^([A-Ga-g])\s*([#♯b♭]?)\s*(m|min|minor|maj|major|M)?$/.exec(s.replace(/\s+/g, ' '));
  if (m) {
    const note = m[1].toUpperCase() + (m[2] === '♯' ? '#' : m[2] === '♭' ? 'b' : m[2]);
    const q = m[3];
    const minor = q === 'm' || q === 'min' || q === 'minor';
    return (minor ? CAMELOT_MINOR[note] : CAMELOT_MAJOR[note]) ?? null;
  }
  return null;
}

export const CAMELOT_TO_NAME: Record<string, string> = {
  '1A': 'A♭m', '2A': 'E♭m', '3A': 'B♭m', '4A': 'Fm', '5A': 'Cm', '6A': 'Gm', '7A': 'Dm', '8A': 'Am', '9A': 'Em', '10A': 'Bm', '11A': 'F♯m', '12A': 'D♭m',
  '1B': 'B', '2B': 'F♯', '3B': 'D♭', '4B': 'A♭', '5B': 'E♭', '6B': 'B♭', '7B': 'F', '8B': 'C', '9B': 'G', '10B': 'D', '11B': 'A', '12B': 'E'
};
