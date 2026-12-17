import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, schemaVersion } from '../../src/core/database/db';
import { Repo } from '../../src/core/database/repo';
import { LibraryScanner, listAudioFiles } from '../../src/core/library/scanner';
import { parseFileName, toCamelot } from '../../src/core/library/naming';
import { filterByRules, BUILTIN_COLLECTIONS } from '../../src/core/smart/rules';
import { synth, writeWav } from './helpers/synth';
import { hashFile } from '../../src/core/library/hash';

const tmp = () => mkdtempSync(join(tmpdir(), 'echolive-db-'));

function makeLibrary(root: string) {
  const x = synth({ bpm: 124, seconds: 3 });
  writeWav(join(root, 'Midnight Groove Master v4.wav'), x);
  writeWav(join(root, 'Midnight Groove Master v3.wav'), synth({ bpm: 124, seconds: 2 }));
  writeWav(join(root, 'sub', 'Øyeblikk – Blå Natt (Extended).wav'), synth({ bpm: 122, seconds: 3 }));
  writeWav(join(root, 'sub', 'copy of groove.wav'), x); // exact duplicate content
  writeFileSync(join(root, 'notes.txt'), 'not audio');
}

describe('naming helpers', () => {
  it('parses versions and production names', () => {
    expect(parseFileName('Midnight_Groove_Master_v4.wav')).toMatchObject({ versionLabel: 'Master 4', productionName: 'Midnight Groove' });
    expect(parseFileName('Echo Groove - Feel Good (Extended Mix).wav')).toMatchObject({ artist: 'Echo Groove', versionLabel: 'Extended', productionName: 'Feel Good' });
    expect(parseFileName('Song v2.mp3').versionLabel).toBe('v2');
  });
  it('normalises keys to Camelot', () => {
    expect(toCamelot('Am')).toBe('8A');
    expect(toCamelot('C')).toBe('8B');
    expect(toCamelot('F#m')).toBe('11A');
    expect(toCamelot('8a')).toBe('8A');
    expect(toCamelot('1m')).toBe('8A'); // Open Key 1m = A minor
    expect(toCamelot('nonsense')).toBeNull();
  });
});

describe('database + scanner', () => {
  it('migrates a fresh database', () => {
    const db = openDatabase(join(tmp(), 'lib.sqlite'));
    expect(schemaVersion(db)).toBeGreaterThanOrEqual(1);
  });

  it('imports a folder recursively, persists across reopen, and rescans incrementally', async () => {
    const root = tmp();
    makeLibrary(root);
    const files = await listAudioFiles(root);
    expect(files).toHaveLength(4);
    const dbFile = join(tmp(), 'lib.sqlite');
    let db = openDatabase(dbFile);
    let repo = new Repo(db);
    const folder = repo.addFolder(root);
    const scanner = new LibraryScanner(repo);
    const opts = { rootId: folder.id, ownProductionRoots: [root], artworkDir: join(tmp(), 'art'), stabilityWindowMs: 0 };
    const p1 = await scanner.scan({ folder: root }, opts);
    expect(p1).toMatchObject({ state: 'done', added: 4, errors: 0 });
    const tracks = repo.listTracks();
    const unicode = tracks.find((t) => t.path.includes('Øyeblikk'))!;
    expect(unicode.title).toContain('Blå Natt');
    expect(unicode.sampleRate).toBe(44100);
    expect(unicode.isOwnProduction).toBe(true);
    expect(unicode.durationSec).toBeCloseTo(3, 1);
    // version grouping suggestion
    const groups = repo.versionGroups();
    expect(groups.some((g) => g.name === 'Midnight Groove' && g.trackIds.length === 2)).toBe(true);
    db.close();

    // restart persistence
    db = openDatabase(dbFile);
    repo = new Repo(db);
    expect(repo.listTracks()).toHaveLength(4);
    const p2 = await new LibraryScanner(repo).scan({ folder: root }, opts);
    expect(p2).toMatchObject({ added: 0, skipped: 4 });

    // moved-away file is marked missing, never deleted
    mkdirSync(join(root, 'moved'));
    renameSync(join(root, 'Midnight Groove Master v3.wav'), join(root, 'moved', 'x.wav.bak'));
    await new LibraryScanner(repo).scan({ folder: root }, opts);
    const after = repo.listTracks();
    expect(after).toHaveLength(4);
    expect(after.find((t) => t.fileName === 'Midnight Groove Master v3.wav')!.fileStatus).toBe('missing');
  });

  it('detects exact duplicates by SHA-256', async () => {
    const root = tmp();
    makeLibrary(root);
    const repo = new Repo(openDatabase(':memory:'));
    await new LibraryScanner(repo).scan({ folder: root }, { rootId: null, ownProductionRoots: [], artworkDir: join(tmp(), 'a'), stabilityWindowMs: 0 });
    for (const t of repo.tracksNeedingHash(100)) repo.setHash(t.id, await hashFile(t.path));
    const dups = repo.duplicateGroups();
    expect(dups).toHaveLength(1);
    expect(dups[0].trackIds).toHaveLength(2);
  });

  it('keeps manual values over later analysis', async () => {
    const root = tmp();
    makeLibrary(root);
    const repo = new Repo(openDatabase(':memory:'));
    await new LibraryScanner(repo).scan({ folder: root }, { rootId: null, ownProductionRoots: [], artworkDir: join(tmp(), 'a'), stabilityWindowMs: 0 });
    const t = repo.listTracks()[0];
    repo.patchTrack(t.id, { bpm: 125.5, key: '9A' });
    repo.applyAnalysis(t.id, { bpm: { value: 124, confidence: 0.8 }, key: { value: '8A', confidence: 0.5 }, method: 'test', version: 'x' });
    const after = repo.getTrack(t.id)!;
    expect(after.bpm).toBe(125.5);
    expect(after.bpmSource).toBe('manual');
    expect(after.key).toBe('9A');
    expect(repo.analysisDetails(t.id).find((d) => d.field === 'bpm')?.value).toBe(124);
  });

  it('manages playlists, smart rules, set versions and demo removal', async () => {
    const root = tmp();
    makeLibrary(root);
    const repo = new Repo(openDatabase(':memory:'));
    await new LibraryScanner(repo).scan({ folder: root }, { rootId: null, ownProductionRoots: [root], artworkDir: join(tmp(), 'a'), stabilityWindowMs: 0 });
    const ids = repo.listTracks().map((t) => t.id);
    const pl = repo.createPlaylist('Warm-up', 'playlist');
    repo.addToPlaylist(pl.id, [ids[0], ids[1], ids[0]]);
    expect(repo.listPlaylists()[0].trackIds).toEqual([ids[0], ids[1]]);
    repo.setPlaylistTracks(pl.id, [ids[1], ids[0]]);
    expect(repo.listPlaylists()[0].trackIds).toEqual([ids[1], ids[0]]);
    const dup = repo.duplicatePlaylist(pl.id)!;
    expect(dup.trackIds).toEqual([ids[1], ids[0]]);
    repo.renamePlaylist(dup.id, 'Renamed');
    expect(repo.listPlaylists().find((p) => p.id === dup.id)!.name).toBe('Renamed');

    repo.patchTrack(ids[0], { favorite: true, rating: 4, bpm: 124, genre: 'Deep House' });
    const smart = filterByRules(repo.listTracks(), {
      match: 'all',
      rules: [
        { field: 'genre', op: 'contains', value: 'deep' },
        { field: 'bpm', op: 'between', value: 122, value2: 126 },
        { field: 'rating', op: 'gte', value: 4 },
        { match: 'any', rules: [{ field: 'favorite', op: 'is_true' }, { field: 'djReady', op: 'is_true' }] }
      ]
    });
    expect(smart.map((t) => t.id)).toEqual([ids[0]]);
    const mine = BUILTIN_COLLECTIONS.find((c) => c.id === 'mine')!;
    expect(filterByRules(repo.listTracks(), mine.rules)).toHaveLength(4);

    const set = repo.createSet('Rooftop');
    const items = ids.slice(0, 3).map((id, i) => ({ uid: `u${i}`, trackId: id, locked: i === 0, mandatory: false, role: null, startSec: 0, endSec: null, explanation: 'x', transition: null }));
    const v1 = repo.saveSetVersion(set.id, items, null, 500);
    const v2 = repo.saveSetVersion(set.id, items.slice(0, 2), null, 300);
    expect(v2.versionNo).toBe(2);
    expect(repo.getSetVersion(v1.id)!.items).toHaveLength(3);
    expect(repo.getSetVersion(v1.id)!.items[0].locked).toBe(true);
    expect(repo.listSets()[0].currentVersionId).toBe(v2.id);
    // track referenced by a saved set cannot be deleted
    expect(repo.deleteTrackRecord(ids[0]).ok).toBe(false);
    expect(repo.removeDemoData()).toBe(0);
  });
});
