import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../../src/core/database/db';
import { Repo } from '../../src/core/database/repo';
import { LibraryScanner } from '../../src/core/library/scanner';
import { exportEchoLiveJson, exportM3U8, exportRekordboxXml, importEchoLiveJson, importRekordboxXml } from '../../src/core/interchange/interchange';
import { fileUrlToPath, parseXml, pathToFileUrl, serialize, find, findAll } from '../../src/core/interchange/xml';
import { createBackup, listBackups, validateBackup } from '../../src/core/backup/backup';
import type { SetItem } from '../../src/shared/types';
import { synth, writeWav } from './helpers/synth';

const tmp = () => mkdtempSync(join(tmpdir(), 'echolive-ix-'));

async function library() {
  const root = tmp();
  mkdirSync(join(root, 'Blå mappe'), { recursive: true });
  writeWav(join(root, 'Blå mappe', 'Ærlig Talt – Natt & Dag.wav'), synth({ bpm: 124, seconds: 2 }));
  writeWav(join(root, 'Second Track.wav'), synth({ bpm: 122, seconds: 2 }));
  const repo = new Repo(openDatabase(join(tmp(), 'lib.sqlite')));
  const folder = repo.addFolder(root);
  await new LibraryScanner(repo).scan({ folder: root }, { rootId: folder.id, ownProductionRoots: [], artworkDir: join(tmp(), 'art'), stabilityWindowMs: 0 });
  return { root, repo };
}

function itemsFor(ids: string[]): SetItem[] {
  return ids.map((trackId, i) => ({
    uid: `u${i}`,
    trackId,
    locked: false,
    mandatory: false,
    role: i === 0 ? 'opener' : 'body',
    startSec: 0,
    endSec: null,
    explanation: 'test',
    transition: { template: 'smooth_blend', durationSec: 16, bars: 8, outStartSec: 0, inStartSec: 0, bassSwapAt: 0.5, approved: false, locked: false, showtimeAllowed: false, note: '' }
  })) as SetItem[];
}

describe('xml helpers', () => {
  it('parses, escapes and serialises', () => {
    const doc = find(parseXml('<?xml version="1.0"?><!-- c --><A x="1 &amp; 2"><B y=\'q&quot;\'/><C><![CDATA[<raw>]]></C></A>'), 'A')!;
    expect(doc.attrs.x).toBe('1 & 2');
    expect(find(doc, 'B')!.attrs.y).toBe('q"');
    const again = find(parseXml(serialize(doc)), 'A')!;
    expect(again.attrs.x).toBe('1 & 2');
    expect(findAll(again, 'B')).toHaveLength(1);
    expect(() => parseXml('<A><B></A>')).toThrow();
  });
  it('converts Windows paths to rekordbox file URLs and back', () => {
    const p = 'F:\\Musikk\\Blå mappe\\Ærlig Talt – Natt & Dag #1.wav';
    const url = pathToFileUrl(p);
    expect(url.startsWith('file://localhost/F:/')).toBe(true);
    expect(url).not.toContain(' ');
    expect(fileUrlToPath(url)).toBe(p);
  });
});

describe('rekordbox / M3U8 / JSON exchange', () => {
  it('exports a set to rekordbox XML and re-imports it into a fresh library without duplicates', async () => {
    const { repo } = await library();
    const tracks = repo.listTracks();
    repo.saveCue({ trackId: tracks[0].id, kind: 'hot', slot: 0, positionSec: 1.25, lengthSec: null, label: 'Drop', color: null, source: 'manual' });
    const set = repo.createSet('Fredag – Blå time');
    const v = repo.saveSetVersion(set.id, itemsFor(tracks.map((t) => t.id)), null, 4, 'v1');
    const out = join(tmp(), 'export.xml');
    const report = await exportRekordboxXml(repo, v, set.name, out);
    expect(report.items).toBe(2);
    expect(report.warnings.some((w) => w.includes('cannot be represented'))).toBe(true);
    const xml = readFileSync(out, 'utf8');
    expect(xml).toContain('DJ_PLAYLISTS');
    expect(xml).toContain('Fredag – Blå time');

    // Import into the same library: tracks match by path, cues are not duplicated.
    const r1 = await importRekordboxXml(repo, out, { artworkDir: join(tmp(), 'a'), ownProductionRoots: [] });
    expect(r1.tracksMatched).toBe(2);
    expect(r1.tracksAdded).toBe(0);
    expect(r1.cuesImported).toBe(0);
    expect(repo.listCues(tracks[0].id)).toHaveLength(1);
    expect(r1.playlistsAdded).toBe(1);
    const pl = repo.listPlaylists().find((p) => p.name === 'Fredag – Blå time')!;
    expect(pl.trackIds).toEqual(v.items.map((i) => i.trackId));

    // Fresh library: files exist on disk so they are added; cue comes along.
    const repo2 = new Repo(openDatabase(join(tmp(), 'lib2.sqlite')));
    const r2 = await importRekordboxXml(repo2, out, { artworkDir: join(tmp(), 'a2'), ownProductionRoots: [] });
    expect(r2.tracksAdded).toBe(2);
    expect(r2.cuesImported).toBe(1);
    expect(repo2.listTracks().map((t) => t.path).sort()).toEqual(tracks.map((t) => t.path).sort());
  });

  it('keeps manual BPM over imported values and marks absent files missing', async () => {
    const { repo } = await library();
    const t = repo.listTracks()[0];
    repo.patchTrack(t.id, { bpm: 125 });
    const xml = `<?xml version="1.0"?><DJ_PLAYLISTS Version="1.0.0"><COLLECTION Entries="2">
      <TRACK TrackID="1" Name="x" AverageBpm="99.00" Tonality="Am" Location="${pathToFileUrl(t.path)}"/>
      <TRACK TrackID="2" Name="Gone" Artist="Nobody" AverageBpm="128.00" Tonality="Fm" TotalTime="300" Location="file://localhost/Z:/nope/gone.wav"><POSITION_MARK Name="" Type="0" Start="12.5" Num="-1"/></TRACK>
    </COLLECTION><PLAYLISTS><NODE Type="0" Name="ROOT"/></PLAYLISTS></DJ_PLAYLISTS>`;
    const file = join(tmp(), 'rb.xml');
    writeFileSync(file, xml);
    const r = await importRekordboxXml(repo, file, { artworkDir: join(tmp(), 'a'), ownProductionRoots: [] });
    expect(r.tracksAdded).toBe(1);
    expect(repo.getTrack(t.id)!.bpm).toBe(125);
    const gone = repo.listTracks().find((x) => x.title === 'Gone')!;
    expect(gone.fileStatus).toBe('missing');
    expect(gone.bpm).toBe(128);
    expect(gone.bpmSource).toBe('imported');
    expect(gone.key).toBe('4A');
    expect(repo.listCues(gone.id)).toHaveLength(1);
  });

  it('writes M3U8 and round-trips EchoLive JSON', async () => {
    const { repo } = await library();
    const tracks = repo.listTracks();
    const set = repo.createSet('Test set');
    const v = repo.saveSetVersion(set.id, itemsFor(tracks.map((t) => t.id)), null, 4, 'v1');
    const m3u = join(tmp(), 'set.m3u8');
    await exportM3U8(repo, v, m3u);
    const lines = readFileSync(m3u, 'utf8').split(/\r\n/);
    expect(lines[0]).toBe('#EXTM3U');
    expect(lines.filter((l) => l.startsWith('#EXTINF'))).toHaveLength(2);
    expect(lines).toContain(tracks.find((t) => t.id === v.items[0].trackId)!.path);

    const json = join(tmp(), 'set.echolive.json');
    await exportEchoLiveJson(repo, v, set.name, json);
    const r = await importEchoLiveJson(repo, json);
    expect(r.tracksMatched).toBe(2);
    const imported = repo.listSets().find((s) => s.id === r.setId)!;
    const iv = repo.getSetVersion(imported.currentVersionId!)!;
    expect(iv.items.map((i) => i.trackId)).toEqual(v.items.map((i) => i.trackId));
    expect(iv.items[0].transition!.bars).toBe(8);
  });
});

describe('backup', () => {
  it('creates a validated snapshot and rejects non-EchoLive files', async () => {
    const { repo } = await library();
    const dir = tmp();
    const b = await createBackup(repo.db, dir, 'test');
    expect((await listBackups(dir))[0].file).toBe(b.file);
    const v = validateBackup(b.file);
    expect(v).toMatchObject({ ok: true, tracks: 2 });
    const bogus = join(dir, 'bogus.sqlite');
    writeFileSync(bogus, 'not a database at all');
    expect(validateBackup(bogus).ok).toBe(false);
  });
});
