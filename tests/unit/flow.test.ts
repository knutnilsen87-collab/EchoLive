import { describe, expect, it } from 'vitest';
import { buildFlow, flowOptions, type FlowTrack } from '../../src/core/smart/flow';
import { matchTracks } from '../../src/core/smart/match';
import { parsePhrases } from '../../src/core/smart/query';

const track = (id: string, bpm: number | null, key: string | null, energy: number | null, extra: Partial<FlowTrack> = {}): FlowTrack => ({
  id,
  title: id,
  bpm,
  bpmSource: 'manual',
  bpmConfidence: null,
  key,
  keySource: 'manual',
  keyConfidence: null,
  energy,
  fileStatus: 'ok',
  playable: true,
  versionRole: 'none',
  productionId: null,
  ...extra
});

// 48 tracks in a repeatable spread of keys, tempos and energies
const library = Array.from({ length: 48 }, (_, i) => track(`T${i}`, 120 + ((i * 7) % 11), `${1 + ((i * 5) % 12)}${(i * 11) % 5 < 3 ? 'A' : 'B'}`, 2 + ((i * 3) % 8)));

describe('buildFlow', () => {
  it.each(['steady', 'build', 'calm'] as const)('%s: starts with the chosen track, never repeats and never clashes', (mood) => {
    const start = library.find((t) => t.energy === (mood === 'calm' ? 9 : 2))!; // room to move in the wanted direction
    const flow = buildFlow(start, library, mood, 8);
    expect(flow[0]).toBe(start);
    expect(flow).toHaveLength(8);
    expect(new Set(flow.map((t) => t.id)).size).toBe(8);
    for (let i = 1; i < flow.length; i++) expect(['clash', 'unknown']).not.toContain(matchTracks(flow[i - 1], flow[i]).label);
  });

  it('goes up for build, down for calm and stays level for steady', () => {
    const start = track('start', 125, '8A', 5);
    const all = [start, ...library];
    const end = (mood: 'steady' | 'build' | 'calm') => buildFlow(start, all, mood, 5)[4].energy!;
    expect(end('build')).toBeGreaterThan(5);
    expect(end('calm')).toBeLessThan(5);
    expect(Math.abs(end('steady') - 5)).toBeLessThanOrEqual(2);
  });

  it('stops early instead of adding a clash, and skips other versions of a used track', () => {
    const start = track('a', 124, '8A', 5, { productionId: 'p' });
    const flow = buildFlow(start, [start, track('a2', 124, '8A', 5, { productionId: 'p' }), track('b', 124, '8A', 5), track('c', 150, '2B', 5)], 'steady', 6);
    expect(flow.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('would rather be short than go clearly the wrong way', () => {
    const start = track('a', 124, '8A', 5);
    const all = [start, track('up', 125, '8A', 6), track('down', 123, '8A', 2)];
    expect(buildFlow(start, all, 'build', 3).map((t) => t.id)).toEqual(['a', 'up']);
    expect(buildFlow(start, all, 'calm', 3).map((t) => t.id)).toEqual(['a', 'down']);
  });

  it('offers replacements that fit both neighbours', () => {
    const flow = buildFlow(library[0], library, 'steady', 6);
    for (const t of flowOptions(flow, 2, library)) {
      expect(flow.filter((_, i) => i !== 2).map((x) => x.id)).not.toContain(t.id);
      expect(matchTracks(flow[1], t).label).not.toBe('clash');
      expect(matchTracks(t, flow[3]).label).not.toBe('clash');
    }
  });
});

describe('parsePhrases', () => {
  const ocean = track('Electric Ocean', 126, '2A', 6);
  const list = [ocean, track('Harbour', 126, '2A', 3), track('Ferry', 129, '2A', 8), track('Rooftop', 122, '7B', 5)];
  const find = (q: string, selected: FlowTrack | null = null) => {
    const p = parsePhrases(q, list, selected);
    return p && { ...p, ids: list.filter(p.test).map((t) => t.id) };
  };

  it('leaves normal searches alone', () => {
    for (const q of ['', 'ocean', '124', '8A', 'Echo Groove', 'rock']) expect(find(q)).toBeNull();
  });

  it('finds tracks that fit a named track, in Norwegian and English', () => {
    for (const q of ['passer med Electric Ocean', 'fits with electric', 'Passer til «Electric Ocean»']) {
      const r = find(q)!;
      expect(r.reference).toBe(ocean);
      expect(r.ids).toEqual(['Harbour', 'Ferry']);
    }
  });

  it('understands tempo and energy compared with the selected track', () => {
    expect(find('litt raskere', ocean)!.ids).toEqual(['Ferry']);
    expect(find('a bit slower', ocean)!.ids).toEqual(['Rooftop']);
    expect(find('roligere', ocean)!.ids).toEqual(['Harbour', 'Rooftop']);
    expect(find('mer energi', ocean)!.ids).toEqual(['Ferry']);
  });

  it('understands calm on its own and combines phrases', () => {
    expect(find('rolig')!.ids).toContain('Harbour');
    expect(find('rolig')!.ids).not.toContain('Ferry');
    expect(find('litt raskere passer med Electric Ocean')!.ids).toEqual(['Ferry']);
    expect(find('rolig house')!.rest).toBe('house');
  });

  it('explains what is missing instead of showing wrong results', () => {
    expect(find('litt raskere')).toMatchObject({ ids: [], problem: expect.stringContaining('Click a track first') });
    expect(find('passer med Nothing Here')).toMatchObject({ ids: [], problem: 'No track called "Nothing Here".' });
  });
});
