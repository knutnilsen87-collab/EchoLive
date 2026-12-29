import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { excerptStarts, melFrames, modelInput, pickGenre, resampleAt, BANDS, WINDOW_FRAMES } from '../../src/core/analysis/genre';
import { migrate, openDatabase } from '../../src/core/database/db';
import { MIGRATIONS } from '../../src/core/database/migrations';
import { Repo, type NewTrackInput } from '../../src/core/database/repo';
import { genreChoices, groupByGenre, isGuessed, isUnsure } from '../../src/core/smart/genre';

const CLASSES = ['Electronic---House', 'Electronic---Deep House', 'Electronic---Tech House', 'Electronic---Techno', 'Rock---Indie Rock'];
const input = (path: string, genre = ''): NewTrackInput => ({
  path, fileName: path, format: 'wav', codec: null, sizeBytes: 1, mtimeMs: 1, sampleRate: 44100, bitDepth: 16, channels: 2, bitrate: null, hasArtwork: false, playable: true,
  rootId: null, title: path, artist: '', album: '', genre, comment: '', durationSec: 60, bpm: null, key: null, isOwnProduction: false, versionLabel: null, productionName: ''
});
const guess = { genre: 'Deep House', confidence: 0.5, alternative: 'Tech House' };

function library() {
  const repo = new Repo(openDatabase(join(mkdtempSync(join(tmpdir(), 'echolive-genre-')), 'lib.sqlite')));
  const add = (path: string, genre?: string) => {
    const id = repo.insertTrack(input(path, genre));
    repo.setAnalysisState(id, 'done');
    return id;
  };
  return { repo, add };
}

describe('choosing one genre from the model scores', () => {
  it('prefers a narrower style over plain House', () => {
    expect(pickGenre([0.6, 0.35, 0.31, 0.1, 0], CLASSES)).toEqual({ genre: 'Deep House', confidence: 0.35, alternative: 'Tech House' });
  });
  it('keeps House when nothing narrower is close', () => {
    expect(pickGenre([0.6, 0.1, 0.05, 0.1, 0], CLASSES)).toMatchObject({ genre: 'House', alternative: null });
  });
  it('skips labels that do not help a DJ', () => {
    expect(pickGenre([0.2, 0.3], ['Electronic---House', 'Electronic---Disco Polo'])).toMatchObject({ genre: 'House' });
  });
  it('says nothing when the model recognises nothing', () => {
    expect(pickGenre([0.05, 0.04, 0, 0, 0.02], CLASSES)).toBeNull();
    expect(pickGenre([NaN, NaN, NaN, NaN, NaN], CLASSES)).toBeNull();
  });
});

describe('audio for the model', () => {
  it('puts a tone in the right mel band and removes what is above 8 kHz', () => {
    const fs = 44100;
    const tone = (hz: number) => Float32Array.from({ length: fs * 3 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / fs));
    const loudest = (row: Float32Array) => row.indexOf(Math.max(...row));
    const band = (hz: number) => loudest(melFrames(resampleAt(tone(hz), fs, 0.5, 512), 1));
    expect(band(200)).toBeLessThan(band(1000));
    expect(band(1000)).toBeLessThan(band(6000));
    expect(Math.max(...resampleAt(tone(12000), fs, 0.5, 4000).map(Math.abs))).toBeLessThan(0.01);
  });
  it('spreads excerpts over a long track and handles short ones', () => {
    const long = excerptStarts(200);
    expect(long).toHaveLength(4);
    expect(long[0]).toBeCloseTo(20);
    expect(long[3] + 30).toBeLessThanOrEqual(181);
    expect(excerptStarts(35)).toHaveLength(1);
    expect(excerptStarts(5)).toEqual([0]);
  });
  it('repeats a short track instead of filling up with silence', () => {
    const noise = Float32Array.from({ length: 16000 * 5 }, (_, i) => Math.sin(i * i) * 0.5);
    const mel = modelInput(noise, 16000, 0);
    expect(mel).toHaveLength(WINDOW_FRAMES * BANDS);
    const row = (t: number) => mel.slice(t * BANDS, (t + 1) * BANDS).reduce((a, b) => a + b, 0);
    expect(row(1800)).toBeGreaterThan(row(10) * 0.5);
  });
});

describe('genre in the library', () => {
  it('fills in only missing genres and never replaces one from the file or the user', () => {
    const { repo, add } = library();
    const [none, file, own] = [add('a.wav'), add('b.wav', 'Afro House'), add('c.wav')];
    repo.patchTrack(own, { genre: 'My Style' });
    expect(repo.tracksNeedingGenre('v1')).toEqual([none]);
    for (const id of [none, file, own]) repo.applyGenre(id, guess, 'm', 'v1');
    expect(repo.getTrack(none)).toMatchObject({ genre: 'Deep House', genreSource: 'estimated', genreConfidence: 0.5, genreAlternative: 'Tech House' });
    expect(repo.getTrack(file)).toMatchObject({ genre: 'Afro House', genreSource: 'imported' });
    expect(repo.getTrack(own)).toMatchObject({ genre: 'My Style', genreSource: 'manual' });
    expect(repo.tracksNeedingGenre('v1')).toEqual([]);
    expect(repo.tracksNeedingGenre('v2')).toEqual([none]); // a newer model listens again
  });
  it('confirming a guess makes it the user\'s own, and clearing it does not bring the guess back', () => {
    const { repo, add } = library();
    const id = add('a.wav');
    repo.applyGenre(id, guess, 'm', 'v1');
    repo.patchTrack(id, { genre: 'Deep House' });
    repo.applyGenre(id, { ...guess, genre: 'Trance' }, 'm', 'v2');
    expect(repo.getTrack(id)).toMatchObject({ genre: 'Deep House', genreSource: 'manual', genreAlternative: null });
    repo.patchTrack(id, { genre: '' });
    expect(repo.getTrack(id)).toMatchObject({ genre: '', genreSource: 'unknown' });
    expect(repo.tracksNeedingGenre('v1')).toEqual([]);
  });
  it('remembers that nothing was recognised', () => {
    const { repo, add } = library();
    const id = add('a.wav');
    repo.applyGenre(id, null, 'm', 'v1');
    expect(repo.getTrack(id)).toMatchObject({ genre: '', genreSource: 'unknown' });
    expect(repo.tracksNeedingGenre('v1')).toEqual([]);
  });
  it('upgrades an existing library without losing genres', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
    db.exec(MIGRATIONS[0].sql);
    db.exec("INSERT INTO schema_migrations VALUES (1, 'x')");
    const add = db.prepare("INSERT INTO tracks (id, title, genre, manual_fields, date_added) VALUES (?, ?, ?, ?, 'x')");
    add.run('a', 'a', 'House', '[]');
    add.run('b', 'b', 'Techno', '["genre"]');
    add.run('c', 'c', '', '["title"]');
    migrate(db);
    expect(db.prepare('SELECT genre, genre_source AS s FROM tracks ORDER BY id').all().map((r) => [r.genre, r.s])).toEqual([['House', 'imported'], ['Techno', 'manual'], ['', 'unknown']]);
  });
});

describe('sorting by genre', () => {
  const t = (genre: string) => ({ genre });
  it('groups spellings together, uses the first genre in a tag, and puts unknown last both ways', () => {
    const list = [t(''), t('Tech House'), t('deep-house'), t('Deep House, House'), t('Afro House')];
    expect(groupByGenre(list).map((g) => [g.name, g.tracks.length])).toEqual([['Afro House', 1], ['deep-house', 2], ['Tech House', 1], ['', 1]]);
    expect(groupByGenre(list, -1).map((g) => g.name)).toEqual(['Tech House', 'deep-house', 'Afro House', '']);
  });
  it('marks guesses, and weak guesses as unsure', () => {
    const g = (genreConfidence: number) => ({ genre: 'House', genreSource: 'estimated' as const, genreConfidence });
    expect([isGuessed(g(0.5)), isUnsure(g(0.5)), isUnsure(g(0.3))]).toEqual([true, false, true]);
    expect(isUnsure({ genre: 'House', genreSource: 'imported', genreConfidence: null })).toBe(false);
  });
  it('offers each genre once', () => {
    expect(genreChoices([t('deep house'), t('Italo')]).filter((g) => /^(deep house|italo)$/i.test(g))).toEqual(['deep house', 'Italo']);
  });
});
