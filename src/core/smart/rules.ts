import type { Rule, RuleGroup, Track } from '@shared/types';

const DAY = 86_400_000;

function fieldValue(t: Track, field: Rule['field'], nowMs: number): unknown {
  switch (field) {
    case 'dateAddedDays':
      return (nowMs - Date.parse(t.dateAdded)) / DAY;
    case 'lastPlayedDays':
      return t.lastPlayedAt ? (nowMs - Date.parse(t.lastPlayedAt)) / DAY : null;
    case 'tag':
      return t.tags;
    default:
      return (t as unknown as Record<string, unknown>)[field];
  }
}

export function evalRule(t: Track, r: Rule, nowMs = Date.now()): boolean {
  const v = fieldValue(t, r.field, nowMs);
  switch (r.op) {
    case 'is_unknown':
      return v === null || v === undefined || v === '';
    case 'is_known':
      return !(v === null || v === undefined || v === '');
    case 'is_true':
      return v === true;
    case 'is_false':
      return v === false;
  }
  if (r.field === 'tag') {
    const tags = (v as string[]).map((x) => x.toLowerCase());
    const q = String(r.value ?? '').toLowerCase();
    if (r.op === 'contains' || r.op === 'eq') return tags.some((x) => (r.op === 'eq' ? x === q : x.includes(q)));
    if (r.op === 'not_contains' || r.op === 'neq') return !tags.some((x) => x.includes(q));
    return false;
  }
  if (v === null || v === undefined) return r.op === 'not_contains' || r.op === 'neq';
  if (typeof v === 'string' || r.op === 'contains' || r.op === 'not_contains') {
    const s = String(v).toLowerCase();
    const q = String(r.value ?? '').toLowerCase();
    if (r.op === 'contains') return s.includes(q);
    if (r.op === 'not_contains') return !s.includes(q);
    if (r.op === 'eq') return s === q;
    if (r.op === 'neq') return s !== q;
  }
  const n = Number(v);
  const a = Number(r.value);
  switch (r.op) {
    case 'eq':
      return n === a;
    case 'neq':
      return n !== a;
    case 'gt':
      return n > a;
    case 'gte':
      return n >= a;
    case 'lt':
      return n < a;
    case 'lte':
      return n <= a;
    case 'between':
      return n >= a && n <= Number(r.value2);
  }
  return false;
}

function isGroup(x: Rule | RuleGroup): x is RuleGroup {
  return (x as RuleGroup).rules !== undefined;
}

export function evalGroup(t: Track, g: RuleGroup, nowMs = Date.now()): boolean {
  if (!g.rules.length) return true;
  const results = g.rules.map((r) => (isGroup(r) ? evalGroup(t, r, nowMs) : evalRule(t, r, nowMs)));
  return g.match === 'all' ? results.every(Boolean) : results.some(Boolean);
}

export function filterByRules(tracks: Track[], g: RuleGroup, nowMs = Date.now()): Track[] {
  return tracks.filter((t) => evalGroup(t, g, nowMs));
}

export interface BuiltinCollection {
  id: string;
  group: 'INBOX' | 'MY MUSIC' | 'DJ READY' | 'MAINTENANCE';
  name: string;
  rules: RuleGroup;
  hint: string;
}

const all = (...rules: Rule[]): RuleGroup => ({ match: 'all', rules });

/** Built-in smart collections. Each uses only data that exists; none fabricates metadata. */
export const BUILTIN_COLLECTIONS: BuiltinCollection[] = [
  { id: 'all', group: 'MY MUSIC', name: 'All Tracks', rules: all(), hint: 'Everything in the library' },
  { id: 'recent', group: 'INBOX', name: 'Recently Added', rules: all({ field: 'dateAddedDays', op: 'lte', value: 14 }), hint: 'Added in the last 14 days' },
  { id: 'new-reason', group: 'INBOX', name: 'New From Reason', rules: all({ field: 'isOwnProduction', op: 'is_true' }, { field: 'dateAddedDays', op: 'lte', value: 30 }), hint: 'Own productions added in the last 30 days' },
  { id: 'not-heard', group: 'INBOX', name: 'Not Heard Yet', rules: all({ field: 'heard', op: 'is_false' }), hint: 'Never played in EchoLive' },
  { id: 'needs-analysis', group: 'INBOX', name: 'Needs Analysis', rules: { match: 'any', rules: [{ field: 'analysisState', op: 'eq', value: 'pending' }, { field: 'analysisState', op: 'eq', value: 'running' }] }, hint: 'Analysis queued or running' },
  { id: 'needs-review', group: 'INBOX', name: 'Needs Review', rules: { match: 'any', rules: [{ field: 'bpm', op: 'is_unknown' }, { field: 'key', op: 'is_unknown' }, { field: 'genre', op: 'is_unknown' }] }, hint: 'Missing BPM, key or genre' },
  { id: 'favorites', group: 'MY MUSIC', name: 'Favorites', rules: all({ field: 'favorite', op: 'is_true' }), hint: 'Marked as favorite' },
  { id: 'mine', group: 'MY MUSIC', name: 'My Productions', rules: all({ field: 'isOwnProduction', op: 'is_true' }), hint: 'Own productions' },
  { id: 'extended', group: 'MY MUSIC', name: 'Extended Mixes', rules: { match: 'any', rules: [{ field: 'title', op: 'contains', value: 'extended' }, { field: 'tag', op: 'eq', value: 'extended' }] }, hint: 'Title or tag says Extended' },
  { id: 'instrumentals', group: 'MY MUSIC', name: 'Instrumentals', rules: { match: 'any', rules: [{ field: 'title', op: 'contains', value: 'instrumental' }, { field: 'tag', op: 'eq', value: 'instrumental' }] }, hint: 'Title or tag says Instrumental' },
  { id: 'stems', group: 'MY MUSIC', name: 'Stems', rules: { match: 'any', rules: [{ field: 'title', op: 'contains', value: 'stem' }, { field: 'tag', op: 'eq', value: 'stems' }] }, hint: 'Title or tag mentions stems' },
  { id: 'dj-ready', group: 'DJ READY', name: 'Ready For DJ', rules: all({ field: 'djReady', op: 'is_true' }), hint: 'Marked DJ Ready' },
  { id: 'openers', group: 'DJ READY', name: 'Best Openers', rules: all({ field: 'tag', op: 'eq', value: 'opener' }), hint: 'Tagged "opener"' },
  { id: 'closers', group: 'DJ READY', name: 'Best Closers', rules: all({ field: 'tag', op: 'eq', value: 'closer' }), hint: 'Tagged "closer"' },
  { id: 'weapons', group: 'DJ READY', name: 'Secret Weapons', rules: all({ field: 'tag', op: 'eq', value: 'secret weapon' }), hint: 'Tagged "secret weapon"' },
  { id: 'emergency', group: 'DJ READY', name: 'Emergency Tracks', rules: all({ field: 'tag', op: 'eq', value: 'emergency' }), hint: 'Tagged "emergency"' },
  { id: 'missing', group: 'MAINTENANCE', name: 'Missing Files', rules: { match: 'any', rules: [{ field: 'fileStatus', op: 'eq', value: 'missing' }, { field: 'fileStatus', op: 'eq', value: 'offline' }, { field: 'fileStatus', op: 'eq', value: 'unavailable' }] }, hint: 'Files that could not be found' },
  { id: 'analysis-errors', group: 'MAINTENANCE', name: 'Analysis Errors', rules: { match: 'any', rules: [{ field: 'analysisState', op: 'eq', value: 'error' }, { field: 'analysisState', op: 'eq', value: 'unsupported' }] }, hint: 'Could not be analysed' }
];
