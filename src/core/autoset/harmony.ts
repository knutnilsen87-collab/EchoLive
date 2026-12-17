export interface CamelotRelation {
  label: string;
  score: number; // 1 = perfect, 0 = clash
  ok: boolean;
}

function parse(k: string | null | undefined): { n: number; m: 'A' | 'B' } | null {
  if (!k) return null;
  const m = /^(1[0-2]|[1-9])([AB])$/.exec(k.trim().toUpperCase());
  return m ? { n: Number(m[1]), m: m[2] as 'A' | 'B' } : null;
}

export function camelotRelation(a: string | null | undefined, b: string | null | undefined): CamelotRelation | null {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return null;
  const diff = (y.n - x.n + 12) % 12;
  if (x.m === y.m) {
    if (diff === 0) return { label: 'Same key', score: 1, ok: true };
    if (diff === 1) return { label: '+1 energy lift', score: 0.85, ok: true };
    if (diff === 11) return { label: '−1 step down', score: 0.85, ok: true };
    if (diff === 2) return { label: '+2 lift', score: 0.5, ok: false };
    if (diff === 7) return { label: '+7 semitone lift', score: 0.45, ok: false };
    return { label: 'Key clash', score: 0.1, ok: false };
  }
  if (diff === 0) return { label: x.m === 'A' ? 'Relative major' : 'Relative minor', score: 0.8, ok: true };
  if ((x.m === 'A' && diff === 3) || (x.m === 'B' && diff === 9)) return { label: 'Mood shift', score: 0.4, ok: false };
  return { label: 'Key clash', score: 0.1, ok: false };
}

export function tempoRelation(a: number | null, b: number | null): { pct: number; label: string; score: number } | null {
  if (!a || !b) return null;
  // allow half/double time matches
  const candidates = [b, b * 2, b / 2];
  let best = Infinity;
  for (const c of candidates) best = Math.min(best, Math.abs(c - a) / a);
  const pct = best * 100;
  const score = pct <= 1 ? 1 : pct <= 3 ? 0.85 : pct <= 6 ? 0.55 : pct <= 10 ? 0.25 : 0.05;
  const label = pct <= 1 ? 'Tempo match' : pct <= 3 ? `±${pct.toFixed(1)}% tempo` : pct <= 6 ? `${pct.toFixed(1)}% tempo change` : `Large tempo gap (${pct.toFixed(0)}%)`;
  return { pct, label, score };
}
