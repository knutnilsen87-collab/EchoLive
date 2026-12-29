import type { GenerateResult, GeneratedAlternative, SetItem, SetMode, TransitionPlan, TransitionTemplate } from '@shared/types';
import { camelotRelation, tempoRelation } from './harmony';

// Pure AutoSet engine. Hard constraints (mandatory, locked, excluded, no duplicates) are enforced
// structurally; everything else is a weighted preference. Deterministic for a given seed.

export interface Candidate {
  id: string;
  title: string;
  startSec: number;
  endSec: number;
  bpm: number | null;
  key: string | null;
  energy: number | null; // measured / manual 0..10
  genre: string;
  isOwn: boolean;
  productionId: string | null;
  lastPlayedAt: string | null;
  heard: boolean;
  favorite: boolean;
  rating: number;
  djReady: boolean;
  doNotPlay: boolean;
}

export interface Constraints {
  mandatoryIds: string[];
  excludedIds: string[];
  openerId: string | null;
  closerId: string | null;
  lockedPositions: Array<{ index: number; trackId: string }>;
}

export interface EngineOptions {
  mode: SetMode;
  targetSec: number;
  bpmMin: number | null;
  bpmMax: number | null;
  bpmPreferred: number | null;
  genre: string;
  startEnergy: number;
  peakEnergy: number;
  endEnergy: number;
  transitionSec: number;
  transitionTemplate: TransitionTemplate;
  ownPercent: number;
  excludeRecentDays: number;
  seed: number;
  seedTrackId: string | null;
  approved: Set<string>; // "fromId>toId"
  nowMs: number;
  alternatives: number;
}

export const MODE_LABEL: Record<SetMode, string> = {
  smooth: 'Smooth',
  build: 'Build',
  peak: 'Peak',
  deep_journey: 'Deep Journey',
  surprise: 'Surprise Me',
  only_mine: 'Only My Music',
  fresh: 'Fresh Set',
  build_around: 'Build Around Track',
  same_vibe: 'Same Vibe'
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const playLen = (c: Candidate) => Math.max(1, c.endSec - c.startSec);

export function overlapSec(a: Candidate, b: Candidate, transitionSec: number): number {
  return Math.max(0, Math.min(transitionSec, playLen(a) * 0.4, playLen(b) * 0.4));
}

export function sequenceDuration(seq: Candidate[], transitionSec: number): number {
  let total = 0;
  seq.forEach((c, i) => {
    total += playLen(c);
    if (i > 0) total -= overlapSec(seq[i - 1], c, transitionSec);
  });
  return total;
}

/** Energy target on 0..10 at relative position x in 0..1 for each mode. */
export function energyTarget(mode: SetMode, x: number, o: Pick<EngineOptions, 'startEnergy' | 'peakEnergy' | 'endEnergy'>): number {
  const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
  switch (mode) {
    case 'smooth':
      return lerp(o.startEnergy, o.endEnergy, x);
    case 'build':
      return lerp(o.startEnergy, o.peakEnergy, x);
    case 'deep_journey': {
      const mid = (o.startEnergy + o.peakEnergy) / 2;
      return x < 0.6 ? lerp(o.startEnergy, mid, x / 0.6) : lerp(mid, o.endEnergy, (x - 0.6) / 0.4);
    }
    default:
      return x < 0.7 ? lerp(o.startEnergy, o.peakEnergy, x / 0.7) : lerp(o.peakEnergy, o.endEnergy, (x - 0.7) / 0.3);
  }
}

interface Prepared {
  pool: Candidate[];
  byId: Map<string, Candidate>;
  energyOf: (c: Candidate) => { value: number; source: 'measured' | 'tempo-proxy' | 'neutral' };
  warnings: string[];
  limitations: string[];
  errors: string[];
}

function prepare(all: Candidate[], k: Constraints, o: EngineOptions): Prepared {
  const warnings: string[] = [];
  const limitations: string[] = [];
  const errors: string[] = [];
  const byId = new Map(all.map((c) => [c.id, c]));
  const excluded = new Set(k.excludedIds);
  const pinned = new Set([...k.mandatoryIds, ...(k.openerId ? [k.openerId] : []), ...(k.closerId ? [k.closerId] : []), ...k.lockedPositions.map((l) => l.trackId)]);
  for (const id of pinned) {
    if (!byId.has(id)) errors.push('A required track is not in the selected source or is unavailable.');
    if (excluded.has(id)) errors.push(`"${byId.get(id)?.title ?? id}" is both required and excluded.`);
  }
  const idx = new Set<number>();
  const lockedTracks = new Set<string>();
  for (const l of k.lockedPositions) {
    if (idx.has(l.index)) errors.push(`Two tracks are locked to position ${l.index + 1}.`);
    if (lockedTracks.has(l.trackId)) errors.push('The same track is locked to two positions.');
    idx.add(l.index);
    lockedTracks.add(l.trackId);
  }
  const recentMs = o.excludeRecentDays * 86_400_000;
  const genreQ = o.genre.trim().toLowerCase();
  let droppedRecent = 0;
  let droppedBpm = 0;
  let droppedGenre = 0;
  const pool = all.filter((c) => {
    if (excluded.has(c.id)) return false;
    if (pinned.has(c.id)) return true;
    if (c.doNotPlay) return false;
    if (o.mode === 'only_mine' && !c.isOwn) return false;
    if (recentMs > 0 && c.lastPlayedAt && o.nowMs - Date.parse(c.lastPlayedAt) < recentMs) {
      droppedRecent++;
      return false;
    }
    if (c.bpm !== null && ((o.bpmMin !== null && c.bpm < o.bpmMin - 0.05) || (o.bpmMax !== null && c.bpm > o.bpmMax + 0.05))) {
      droppedBpm++;
      return false;
    }
    if (genreQ && !c.genre.toLowerCase().includes(genreQ)) {
      droppedGenre++;
      return false;
    }
    return true;
  });
  if (droppedRecent) warnings.push(`${droppedRecent} recently played track(s) left out.`);
  if (droppedBpm) warnings.push(`${droppedBpm} track(s) outside the BPM range left out.`);
  if (droppedGenre) warnings.push(`${droppedGenre} track(s) not matching genre "${o.genre}" left out.`);
  for (const id of pinned) {
    const c = byId.get(id);
    if (c && c.bpm !== null && ((o.bpmMin !== null && c.bpm < o.bpmMin) || (o.bpmMax !== null && c.bpm > o.bpmMax))) {
      warnings.push(`Required track "${c.title}" is outside the BPM range and was kept.`);
    }
  }
  const unknownBpm = pool.filter((c) => c.bpm === null).length;
  const unknownKey = pool.filter((c) => !c.key).length;
  const measuredEnergy = pool.filter((c) => c.energy !== null).length;
  if (unknownBpm) limitations.push(`${unknownBpm} of ${pool.length} tracks have no BPM — tempo matching is neutral for them.`);
  if (unknownKey) limitations.push(`${unknownKey} of ${pool.length} tracks have no key — harmonic matching is neutral for them.`);
  if (measuredEnergy < pool.length) limitations.push(`Energy curve uses measured energy for ${measuredEnergy} track(s); others use a tempo-based proxy or neutral value.`);
  limitations.push('Ranking uses metadata and measured loudness/tempo/key estimates. Vocals, phrases and drops are not analysed yet.');

  const bpms = pool.map((c) => c.bpm).filter((b): b is number => b !== null);
  const lo = bpms.length ? Math.min(...bpms) : 0;
  const hi = bpms.length ? Math.max(...bpms) : 0;
  const energyOf = (c: Candidate) => {
    if (c.energy !== null) return { value: c.energy, source: 'measured' as const };
    if (c.bpm !== null && hi > lo) return { value: 2 + ((c.bpm - lo) / (hi - lo)) * 7, source: 'tempo-proxy' as const };
    return { value: 5, source: 'neutral' as const };
  };
  return { pool, byId, energyOf, warnings, limitations, errors };
}

interface ScoreCtx {
  o: EngineOptions;
  p: Prepared;
  rnd: () => number;
  noise: number;
  diversity: Map<string, number>;
  seed: Candidate | null;
  ownSoFar: number;
  countSoFar: number;
}

function scoreCandidate(c: Candidate, prev: Candidate | null, x: number, ctx: ScoreCtx): number {
  const { o, p } = ctx;
  let s = 0;
  const e = p.energyOf(c).value;
  const target = energyTarget(o.mode, x, o);
  s += 2.2 * (1 - Math.min(1, Math.abs(e - target) / 6));
  if (prev) {
    const tr = tempoRelation(prev.bpm, c.bpm);
    s += 2.0 * (tr ? tr.score : 0.5);
    const kr = camelotRelation(prev.key, c.key);
    s += (o.mode === 'deep_journey' ? 1.8 : 1.2) * (kr ? kr.score : 0.45);
    if (o.approved.has(`${prev.id}>${c.id}`)) s += 1.2;
    if (prev.genre && c.genre && prev.genre.toLowerCase() === c.genre.toLowerCase()) s += 0.3;
  }
  if (o.bpmPreferred && c.bpm) s += 0.8 * Math.max(0, 1 - Math.abs(c.bpm - o.bpmPreferred) / 8);
  // preferences
  if (c.favorite) s += 0.35;
  if (c.djReady) s += 0.35;
  s += c.rating * 0.08;
  const ownShare = ctx.countSoFar ? ctx.ownSoFar / ctx.countSoFar : 0;
  if (o.ownPercent > 0) {
    const want = o.ownPercent / 100;
    if (c.isOwn && ownShare < want) s += 0.9 * (want - ownShare + 0.2);
    if (!c.isOwn && ownShare < want) s -= 0.4 * (want - ownShare);
  }
  if (o.mode === 'fresh') {
    if (!c.heard) s += 0.8;
    if (c.lastPlayedAt) s -= Math.max(0, 0.6 - (o.nowMs - Date.parse(c.lastPlayedAt)) / (86_400_000 * 60));
  }
  if ((o.mode === 'same_vibe' || o.mode === 'build_around') && ctx.seed && c.id !== ctx.seed.id) {
    const tr = tempoRelation(ctx.seed.bpm, c.bpm);
    const kr = camelotRelation(ctx.seed.key, c.key);
    const ed = Math.abs(p.energyOf(ctx.seed).value - e);
    s += 1.2 * (tr ? tr.score : 0.4) + 0.8 * (kr ? kr.score : 0.4) + 0.8 * (1 - Math.min(1, ed / 5));
    if (ctx.seed.genre && c.genre.toLowerCase() === ctx.seed.genre.toLowerCase()) s += 0.5;
  }
  s -= (ctx.diversity.get(c.id) ?? 0) * 0.9;
  s += (ctx.rnd() - 0.5) * ctx.noise;
  return s;
}

interface BuildResult {
  seq: Candidate[];
  score: number;
  forced: Set<string>;
}

function buildOnce(k: Constraints, ctx: ScoreCtx): BuildResult {
  const { o, p } = ctx;
  const T = o.targetSec;
  const used = new Set<string>();
  const usedProductions = new Set<string>();
  const seq: Candidate[] = [];
  const forced = new Set<string>();
  const locked = new Map(k.lockedPositions.map((l) => [l.index, l.trackId]));
  const maxLocked = k.lockedPositions.length ? Math.max(...k.lockedPositions.map((l) => l.index)) : -1;
  const closer = k.closerId ? p.byId.get(k.closerId) ?? null : null;
  const mandatoryLeft = new Set(k.mandatoryIds.filter((id) => id !== k.closerId && id !== k.openerId && !k.lockedPositions.some((l) => l.trackId === id)));
  const reserved = new Set([...(k.closerId ? [k.closerId] : []), ...k.lockedPositions.map((l) => l.trackId)]);
  const avgLen = p.pool.length ? p.pool.reduce((a, c) => a + playLen(c), 0) / p.pool.length : 300;
  let total = 0;
  let score = 0;
  const push = (c: Candidate, s: number) => {
    const prev = seq[seq.length - 1];
    total += playLen(c) - (prev ? overlapSec(prev, c, o.transitionSec) : 0);
    seq.push(c);
    used.add(c.id);
    if (c.productionId) usedProductions.add(c.productionId);
    mandatoryLeft.delete(c.id);
    reserved.delete(c.id);
    ctx.countSoFar++;
    if (c.isOwn) ctx.ownSoFar++;
    score += s;
  };
  ctx.countSoFar = 0;
  ctx.ownSoFar = 0;
  const closerLen = closer ? playLen(closer) : 0;
  for (let i = 0; i < 500; i++) {
    const prev = seq[seq.length - 1] ?? null;
    const x = Math.min(1, total / Math.max(1, T));
    const lockedId = i === 0 && k.openerId ? k.openerId : locked.get(i);
    if (lockedId) {
      const c = p.byId.get(lockedId)!;
      push(c, scoreCandidate(c, prev, x, ctx));
      forced.add(c.id);
      continue;
    }
    const remainingTime = T - total - closerLen;
    const mustContinue = i <= maxLocked || mandatoryLeft.size > 0;
    if (!mustContinue && seq.length > 0) {
      // Stop when adding another track would move us further from the target than stopping.
      const next = remainingTime - avgLen * 0.75;
      if (Math.abs(next) >= Math.abs(remainingTime) || remainingTime <= avgLen * 0.35) break;
    }
    const slotsLeft = Math.max(1, Math.round(Math.max(0, remainingTime) / Math.max(60, avgLen * 0.85)));
    const forceMandatory = mandatoryLeft.size > 0 && (mandatoryLeft.size >= slotsLeft || remainingTime <= avgLen);
    const options = p.pool.filter((c) => {
      if (used.has(c.id) || reserved.has(c.id)) return false;
      if (forceMandatory && !mandatoryLeft.has(c.id)) return false;
      if (!mandatoryLeft.has(c.id) && c.productionId && usedProductions.has(c.productionId)) return false;
      return true;
    });
    if (!options.length) {
      if (i <= maxLocked) continue; // gap before a later locked slot: skip index, keep order
      break;
    }
    let best = options[0];
    let bestS = -Infinity;
    for (const c of options) {
      let s = scoreCandidate(c, prev, x, ctx);
      if (mandatoryLeft.has(c.id)) s += 0.4; // gently pull mandatory tracks forward
      if (s > bestS) {
        bestS = s;
        best = c;
      }
    }
    if (forceMandatory) forced.add(best.id);
    push(best, bestS);
  }
  if (closer && !used.has(closer.id)) {
    const prev = seq[seq.length - 1] ?? null;
    push(closer, scoreCandidate(closer, prev, 1, ctx));
    forced.add(closer.id);
  }
  const durPenalty = Math.abs(sequenceDuration(seq, o.transitionSec) - T) / Math.max(60, T) * 6;
  return { seq, score: score / Math.max(1, seq.length) - durPenalty, forced };
}

function defaultTransition(a: Candidate, b: Candidate, o: Pick<EngineOptions, 'transitionSec' | 'transitionTemplate'>): TransitionPlan {
  let dur = overlapSec(a, b, o.transitionSec);
  let bars: number | null = null;
  if (a.bpm && b.bpm && Math.abs(a.bpm - b.bpm) / a.bpm < 0.08 && o.transitionTemplate !== 'cut') {
    const barSec = 240 / a.bpm;
    const raw = dur / barSec;
    const pow = [4, 8, 16, 32, 64].reduce((best, v) => (Math.abs(v - raw) < Math.abs(best - raw) ? v : best), 8);
    if (pow * barSec <= Math.min(playLen(a), playLen(b)) * 0.4) {
      bars = pow;
      dur = pow * barSec;
    }
  }
  if (o.transitionTemplate === 'cut') dur = 0.05;
  return {
    template: o.transitionTemplate,
    durationSec: Math.round(dur * 100) / 100,
    bars,
    outStartSec: null,
    inStartSec: b.startSec,
    bassSwapAt: 0.5,
    approved: false,
    locked: false,
    showtimeAllowed: false,
    note: ''
  };
}

export function explain(prev: Candidate | null, c: Candidate, next: Candidate | null, e: (c: Candidate) => { value: number; source: string }, flags: { mandatory: boolean; locked: boolean; opener: boolean; closer: boolean; approved: boolean }): string {
  const parts: string[] = [];
  if (flags.opener) parts.push('Locked opener');
  else if (flags.closer) parts.push('Locked closer');
  else if (flags.locked) parts.push('Locked position');
  if (flags.mandatory && !flags.opener && !flags.closer) parts.push('Must-play');
  if (prev) {
    const tr = tempoRelation(prev.bpm, c.bpm);
    parts.push(tr ? tr.label : 'BPM unknown');
    const kr = camelotRelation(prev.key, c.key);
    parts.push(kr ? kr.label.toLowerCase() : 'key unknown');
    const de = e(c).value - e(prev).value;
    const src = e(c).source === 'measured' && e(prev).source === 'measured' ? '' : ' (estimated)';
    parts.push((Math.abs(de) < 0.6 ? 'holds the energy' : de > 0 ? 'lifts the energy' : 'eases the energy') + src);
    if (flags.approved) parts.push('approved connection');
  } else if (!flags.opener) {
    parts.push('Opening track');
  }
  if (!next && !flags.closer) parts.push('ends the set');
  const s = parts.join(', ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}

function toItems(r: BuildResult, k: Constraints, p: Prepared, o: EngineOptions): SetItem[] {
  const mandatory = new Set(k.mandatoryIds);
  const lockedIdx = new Map(k.lockedPositions.map((l) => [l.trackId, l.index]));
  return r.seq.map((c, i) => {
    const prev = r.seq[i - 1] ?? null;
    const next = r.seq[i + 1] ?? null;
    const opener = c.id === k.openerId;
    const closer = c.id === k.closerId;
    return {
      uid: `${c.id}:${i}`,
      trackId: c.id,
      locked: opener || closer || lockedIdx.has(c.id),
      mandatory: mandatory.has(c.id) || opener || closer,
      role: opener ? 'opener' : closer ? 'closer' : null,
      startSec: c.startSec,
      endSec: c.endSec,
      explanation: explain(prev, c, next, p.energyOf, {
        mandatory: mandatory.has(c.id),
        locked: lockedIdx.has(c.id),
        opener,
        closer,
        approved: !!prev && o.approved.has(`${prev.id}>${c.id}`)
      }),
      transition: next ? defaultTransition(c, next, o) : null
    };
  });
}

export function generateSets(all: Candidate[], k: Constraints, o: EngineOptions): GenerateResult {
  const p = prepare(all, k, o);
  if (p.errors.length) return { alternatives: [], warnings: p.errors, limitations: p.limitations, feasible: false };
  if (!p.pool.length) return { alternatives: [], warnings: ['No playable tracks match the source and filters.', ...p.warnings], limitations: p.limitations, feasible: false };
  const seedTrack = o.seedTrackId ? p.byId.get(o.seedTrackId) ?? null : null;
  const k2: Constraints = { ...k, mandatoryIds: [...k.mandatoryIds] };
  if (o.mode === 'build_around' && seedTrack && !k2.mandatoryIds.includes(seedTrack.id)) k2.mandatoryIds.push(seedTrack.id);

  const warnings = [...p.warnings];
  const mandatoryTracks = [...new Set([...k2.mandatoryIds, ...(k2.openerId ? [k2.openerId] : []), ...(k2.closerId ? [k2.closerId] : []), ...k2.lockedPositions.map((l) => l.trackId)])]
    .map((id) => p.byId.get(id))
    .filter((c): c is Candidate => !!c);
  const mandatorySec = sequenceDuration(mandatoryTracks, o.transitionSec);
  if (mandatorySec > o.targetSec * 1.05) {
    warnings.push(`Required tracks alone run ${Math.round(mandatorySec / 60)} min — over the ${Math.round(o.targetSec / 60)} min target. All required tracks were kept.`);
  }

  const diversity = new Map<string, number>();
  const alternatives: GeneratedAlternative[] = [];
  const names = ['A', 'B', 'C', 'D', 'E'];
  const signatures = new Set<string>();
  for (let a = 0; a < Math.max(1, o.alternatives); a++) {
    let best: BuildResult | null = null;
    const restarts = 10;
    for (let r = 0; r < restarts; r++) {
      const ctx: ScoreCtx = {
        o,
        p,
        rnd: mulberry32(o.seed * 7919 + a * 104729 + r * 1299709),
        noise: (o.mode === 'surprise' ? 1.6 : 0.35) + a * 0.35 + (r === 0 ? 0 : 0.25),
        diversity,
        seed: seedTrack,
        ownSoFar: 0,
        countSoFar: 0
      };
      const res = buildOnce(k2, ctx);
      if (!best || res.score > best.score) best = res;
    }
    const res = best!;
    for (const c of res.seq) diversity.set(c.id, (diversity.get(c.id) ?? 0) + 1);
    const sig = res.seq.map((c) => c.id).join('|');
    const altWarnings: string[] = [];
    if (signatures.has(sig)) altWarnings.push('Same order as an earlier alternative — the source has too few tracks for more variety.');
    signatures.add(sig);
    const items = toItems(res, k2, p, o);
    const est = sequenceDuration(res.seq, o.transitionSec);
    const diff = est - o.targetSec;
    const known = res.seq.filter((c) => c.bpm !== null);
    const bpmText = known.length ? `${Math.min(...known.map((c) => c.bpm!)).toFixed(0)}–${Math.max(...known.map((c) => c.bpm!)).toFixed(0)} BPM` : 'BPM unknown';
    const keyOk = res.seq.slice(1).filter((c, i) => camelotRelation(res.seq[i].key, c.key)?.ok).length;
    alternatives.push({
      name: `${names[a]} · ${MODE_LABEL[o.mode]}`,
      items,
      estimatedSec: est,
      score: Math.round(res.score * 100) / 100,
      warnings: altWarnings,
      summary: `${res.seq.length} tracks · ${bpmText} · ${keyOk}/${Math.max(0, res.seq.length - 1)} harmonic transitions · ${Math.abs(diff) < 60 ? 'on target' : `${Math.round(Math.abs(diff) / 60)} min ${diff > 0 ? 'over' : 'under'}`}`
    });
  }
  return { alternatives, warnings, limitations: p.limitations, feasible: true };
}

/** Ranked replacement suggestions for one position, respecting neighbours. */
export function suggestReplacements(all: Candidate[], seqIds: string[], index: number, o: EngineOptions, count = 5): Array<{ id: string; reason: string; score: number }> {
  const p = prepare(all, { mandatoryIds: [], excludedIds: [], openerId: null, closerId: null, lockedPositions: [] }, o);
  const used = new Set(seqIds);
  const prev = index > 0 ? p.byId.get(seqIds[index - 1]) ?? null : null;
  const next = index + 1 < seqIds.length ? p.byId.get(seqIds[index + 1]) ?? null : null;
  const usedProd = new Set(seqIds.filter((_, i) => i !== index).map((id) => p.byId.get(id)?.productionId).filter(Boolean));
  const ctx: ScoreCtx = { o, p, rnd: mulberry32(o.seed), noise: 0, diversity: new Map(), seed: null, ownSoFar: 0, countSoFar: 0 };
  const x = seqIds.length > 1 ? index / (seqIds.length - 1) : 0.5;
  return p.pool
    .filter((c) => !used.has(c.id) && !(c.productionId && usedProd.has(c.productionId)))
    .map((c) => {
      let s = scoreCandidate(c, prev, x, ctx);
      if (next) {
        const tr = tempoRelation(c.bpm, next.bpm);
        const kr = camelotRelation(c.key, next.key);
        s += 1.5 * (tr ? tr.score : 0.5) + 1.0 * (kr ? kr.score : 0.45);
      }
      return { id: c.id, score: s, reason: explain(prev, c, next, p.energyOf, { mandatory: false, locked: false, opener: false, closer: false, approved: false }) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}

/** NEXT BEST: Safe / Lift / Wild options after the current track. */
export function nextBest(all: Candidate[], currentId: string, excludeIds: string[], o: EngineOptions): Array<{ kind: 'SAFE' | 'LIFT' | 'WILD'; id: string; reason: string }> {
  const p = prepare(all, { mandatoryIds: [], excludedIds: [], openerId: null, closerId: null, lockedPositions: [] }, o);
  const cur = p.byId.get(currentId);
  if (!cur) return [];
  const ex = new Set([...excludeIds, currentId]);
  const ce = p.energyOf(cur).value;
  const rows = p.pool
    .filter((c) => !ex.has(c.id) && !(c.productionId && c.productionId === cur.productionId))
    .map((c) => {
      const tr = tempoRelation(cur.bpm, c.bpm);
      const kr = camelotRelation(cur.key, c.key);
      const compat = (tr ? tr.score : 0.5) * 2 + (kr ? kr.score : 0.45) * 1.2;
      return { c, compat, de: p.energyOf(c).value - ce };
    });
  const pick = (f: (r: (typeof rows)[number]) => number, avoid: Set<string>) => rows.filter((r) => !avoid.has(r.c.id)).sort((a, b) => f(b) - f(a))[0];
  const out: Array<{ kind: 'SAFE' | 'LIFT' | 'WILD'; id: string; reason: string }> = [];
  const taken = new Set<string>();
  const add = (kind: 'SAFE' | 'LIFT' | 'WILD', r: (typeof rows)[number] | undefined) => {
    if (!r) return;
    taken.add(r.c.id);
    out.push({ kind, id: r.c.id, reason: explain(cur, r.c, null, p.energyOf, { mandatory: false, locked: false, opener: false, closer: false, approved: false }).replace(/, ends the set\.$/, '.') });
  };
  add('SAFE', pick((r) => r.compat - Math.abs(r.de) * 0.4, taken));
  add('LIFT', pick((r) => r.compat * 0.7 + Math.min(r.de, 3) * 0.6, taken));
  add('WILD', pick((r) => (tempoRelation(cur.bpm, r.c.bpm)?.score ?? 0.5) * 1.5 + Math.abs(r.de) * 0.4 + (camelotRelation(cur.key, r.c.key)?.ok ? 0 : 0.6), taken));
  return out;
}
