import { promises as fs } from 'node:fs';
import type { Repo } from '../database/repo';
import type { ExportReport, ImportReport, SetItem, SetVersion, Track } from '@shared/types';
import { readTrackInput } from '../library/scanner';
import { CAMELOT_TO_NAME, isAudioFile, toCamelot } from '../library/naming';
import { fileUrlToPath, find, findAll, parseXml, pathToFileUrl, serialize, type XmlNode } from './xml';

// rekordbox XML exchange (read-only on the source file; never touches the rekordbox database),
// M3U8 and EchoLive JSON. Every import/export returns a report of what could not be represented.

const exists = (p: string) => fs.stat(p).then((s) => s.isFile(), () => false);

export async function importRekordboxXml(repo: Repo, xmlPath: string, opts: { artworkDir: string; ownProductionRoots: string[] }): Promise<ImportReport> {
  const report: ImportReport = { kind: 'rekordbox-xml', sourcePath: xmlPath, tracksAdded: 0, tracksMatched: 0, playlistsAdded: 0, cuesImported: 0, skipped: 0, warnings: [] };
  const doc = parseXml(await fs.readFile(xmlPath, 'utf8'));
  const top = find(doc, 'DJ_PLAYLISTS');
  if (!top) throw new Error('Not a rekordbox XML file (DJ_PLAYLISTS missing)');
  const collection = find(top, 'COLLECTION');
  if (!collection) throw new Error('rekordbox XML has no COLLECTION');
  const idMap = new Map<string, string>(); // rekordbox TrackID -> EchoLive track id
  for (const t of findAll(collection, 'TRACK')) {
    const a = t.attrs;
    const path = a.Location ? fileUrlToPath(a.Location) : null;
    if (!path || !isAudioFile(path)) {
      report.skipped++;
      continue;
    }
    let trackId = repo.findFileByPath(path)?.trackId ?? null;
    if (trackId) {
      report.tracksMatched++;
    } else {
      const onDisk = await exists(path);
      if (onDisk) {
        const st = await fs.stat(path);
        const input = await readTrackInput(path, st, { rootId: null, ownProductionRoots: opts.ownProductionRoots });
        trackId = repo.insertTrack(input);
      } else {
        trackId = repo.insertTrack({
          path,
          fileName: path.split(/[\\/]/).pop() ?? path,
          format: (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? '').toLowerCase(),
          codec: null,
          sizeBytes: Number(a.Size ?? 0),
          mtimeMs: 0,
          sampleRate: a.SampleRate ? Number(a.SampleRate) : null,
          bitDepth: null,
          channels: null,
          bitrate: a.BitRate ? Number(a.BitRate) : null,
          hasArtwork: false,
          playable: false,
          rootId: null,
          title: a.Name || path,
          artist: a.Artist ?? '',
          album: a.Album ?? '',
          genre: a.Genre ?? '',
          comment: a.Comments ?? '',
          durationSec: Number(a.TotalTime ?? 0),
          bpm: null,
          key: null,
          isOwnProduction: false,
          versionLabel: null,
          productionName: a.Name || '',
          status: 'missing'
        });
        report.warnings.push(`File not found, kept as missing: ${path}`);
      }
      report.tracksAdded++;
    }
    idMap.set(a.TrackID, trackId);
    // Fill unknown values from rekordbox; never override manual edits.
    const tr = repo.getTrack(trackId)!;
    const manual = repo.manualFields(trackId);
    const bpm = Number(a.AverageBpm);
    if (bpm > 40 && bpm < 250 && !manual.includes('bpm') && tr.bpmSource !== 'manual') {
      repo.db.prepare("UPDATE tracks SET bpm = ?, bpm_source = 'imported', bpm_confidence = NULL WHERE id = ?").run(bpm, trackId);
    }
    const key = toCamelot(a.Tonality);
    if (key && !manual.includes('key') && tr.keySource !== 'manual') {
      repo.db.prepare("UPDATE tracks SET musical_key = ?, key_source = 'imported', key_confidence = NULL WHERE id = ?").run(key, trackId);
    }
    const genre = a.Genre?.trim();
    if (genre && ['unknown', 'estimated'].includes(tr.genreSource)) {
      repo.db.prepare("UPDATE tracks SET genre = ?, genre_source = 'imported', genre_confidence = NULL, genre_alternative = NULL WHERE id = ?").run(genre, trackId);
    }
    if (a.Rating && tr.rating === 0) {
      const stars = Math.round(Number(a.Rating) / 51); // rekordbox: 0,51,102,153,204,255
      if (stars > 0) repo.patchTrack(trackId, { rating: stars });
    }
    const tempo = findAll(t, 'TEMPO')[0];
    if (tempo && Number(tempo.attrs.Bpm) > 0) {
      repo.db
        .prepare(
          `INSERT INTO beatgrids (track_id, first_beat_sec, bpm, source, created_at) VALUES (?, ?, ?, 'imported', ?)
           ON CONFLICT(track_id) DO UPDATE SET first_beat_sec = excluded.first_beat_sec, bpm = excluded.bpm, source = 'imported' WHERE beatgrids.source != 'manual'`
        )
        .run(trackId, Number(tempo.attrs.Inizio ?? 0), Number(tempo.attrs.Bpm), new Date().toISOString());
    }
    const existingCues = repo.listCues(trackId);
    for (const pm of findAll(t, 'POSITION_MARK')) {
      const start = Number(pm.attrs.Start);
      if (!Number.isFinite(start)) continue;
      const num = Number(pm.attrs.Num ?? -1);
      const isLoop = pm.attrs.Type === '4' && pm.attrs.End !== undefined;
      if (existingCues.some((c) => Math.abs(c.positionSec - start) < 0.005 && c.slot === (num >= 0 ? num : null))) continue;
      repo.saveCue({
        trackId,
        kind: isLoop ? 'loop' : num >= 0 ? 'hot' : 'memory',
        slot: num >= 0 ? num : null,
        positionSec: start,
        lengthSec: isLoop ? Number(pm.attrs.End) - start : null,
        label: pm.attrs.Name ?? '',
        color: pm.attrs.Red !== undefined ? `#${[pm.attrs.Red, pm.attrs.Green, pm.attrs.Blue].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}` : null,
        source: 'imported'
      });
      report.cuesImported++;
    }
  }
  // Playlists
  const playlists = find(top, 'PLAYLISTS');
  const rootNode = playlists ? findAll(playlists, 'NODE')[0] : undefined;
  if (rootNode) {
    const container = repo.createPlaylist(`rekordbox import ${new Date().toISOString().slice(0, 10)}`, 'folder');
    const walk = (node: XmlNode, parentId: string) => {
      for (const child of findAll(node, 'NODE')) {
        if (child.attrs.Type === '0') {
          const f = repo.createPlaylist(child.attrs.Name || 'Folder', 'folder', parentId);
          walk(child, f.id);
        } else {
          const pl = repo.createPlaylist(child.attrs.Name || 'Playlist', 'playlist', parentId);
          const ids = findAll(child, 'TRACK')
            .map((t) => idMap.get(t.attrs.Key))
            .filter((x): x is string => !!x);
          if (child.attrs.KeyType === '1') report.warnings.push(`Playlist "${child.attrs.Name}" uses file-location keys; entries were matched by TrackID only.`);
          repo.setPlaylistTracks(pl.id, ids);
          report.playlistsAdded++;
        }
      }
    };
    walk(rootNode, container.id);
  }
  return report;
}

export function camelotToTonality(k: string | null): string {
  if (!k) return '';
  const name = CAMELOT_TO_NAME[k];
  return name ? name.replace('♯', '#').replace('♭', 'b') : k;
}

export async function exportRekordboxXml(repo: Repo, version: SetVersion, setName: string, outPath: string): Promise<ExportReport> {
  const warnings: string[] = [];
  const tracks = repo.getTracks([...new Set(version.items.map((i) => i.trackId))]);
  const byId = new Map(tracks.map((t, i) => [t.id, { t, rid: String(i + 1) }]));
  const collection: XmlNode = { name: 'COLLECTION', attrs: { Entries: String(tracks.length) }, children: [] };
  let estimatedGrids = 0;
  for (const { t, rid } of byId.values()) {
    const node: XmlNode = {
      name: 'TRACK',
      attrs: {
        TrackID: rid,
        Name: t.title,
        Artist: t.artist,
        Album: t.album,
        Genre: t.genre,
        Kind: `${t.format.toUpperCase()} File`,
        Size: String(t.sizeBytes),
        TotalTime: String(Math.round(t.durationSec)),
        AverageBpm: t.bpm ? t.bpm.toFixed(2) : '0.00',
        Tonality: camelotToTonality(t.key),
        Rating: String(Math.round(t.rating) * 51),
        Comments: t.comment,
        Location: pathToFileUrl(t.path)
      },
      children: []
    };
    if (t.sampleRate) node.attrs.SampleRate = String(t.sampleRate);
    const grid = repo.db.prepare('SELECT first_beat_sec, bpm, source FROM beatgrids WHERE track_id = ?').get(t.id) as { first_beat_sec: number; bpm: number; source: string } | undefined;
    if (grid) {
      node.children.push({ name: 'TEMPO', attrs: { Inizio: grid.first_beat_sec.toFixed(3), Bpm: grid.bpm.toFixed(2), Metro: '4/4', Battito: '1' }, children: [] });
      if (grid.source === 'estimated') estimatedGrids++;
    }
    for (const c of repo.listCues(t.id)) {
      const attrs: Record<string, string> = { Name: c.label, Type: c.kind === 'loop' ? '4' : '0', Start: c.positionSec.toFixed(3), Num: String(c.kind === 'hot' && c.slot !== null ? c.slot : -1) };
      if (c.kind === 'loop' && c.lengthSec) attrs.End = (c.positionSec + c.lengthSec).toFixed(3);
      node.children.push({ name: 'POSITION_MARK', attrs, children: [] });
    }
    if (t.fileStatus !== 'ok') warnings.push(`"${t.title}" file is ${t.fileStatus}; rekordbox will not find it.`);
    collection.children.push(node);
  }
  const playlist: XmlNode = {
    name: 'NODE',
    attrs: { Name: setName, Type: '1', KeyType: '0', Entries: String(version.items.length) },
    children: version.items.map((i) => ({ name: 'TRACK', attrs: { Key: byId.get(i.trackId)!.rid }, children: [] }))
  };
  const doc: XmlNode = {
    name: 'DJ_PLAYLISTS',
    attrs: { Version: '1.0.0' },
    children: [
      { name: 'PRODUCT', attrs: { Name: 'EchoLive', Version: '0.1.0', Company: 'Echo Groove' }, children: [] },
      collection,
      { name: 'PLAYLISTS', attrs: {}, children: [{ name: 'NODE', attrs: { Type: '0', Name: 'ROOT', Count: '1' }, children: [playlist] }] }
    ]
  };
  await fs.writeFile(outPath, '<?xml version="1.0" encoding="UTF-8"?>\n' + serialize(doc), 'utf8');
  if (estimatedGrids) warnings.push(`${estimatedGrids} beatgrid(s) are EchoLive estimates. Check them in rekordbox before playing from USB.`);
  warnings.push('Transition plans, automation, locks and EchoLive explanations cannot be represented in rekordbox XML and were not exported.');
  if (version.items.some((i) => i.startSec > 0.5 || i.endSec !== null)) warnings.push('Selected start/end portions are not exported as automation; add memory cues if needed.');
  return { kind: 'rekordbox-xml', path: outPath, items: version.items.length, warnings };
}

export async function exportM3U8(repo: Repo, version: SetVersion, outPath: string): Promise<ExportReport> {
  const tracks = new Map(repo.getTracks(version.items.map((i) => i.trackId)).map((t) => [t.id, t]));
  const lines = ['#EXTM3U'];
  const warnings: string[] = [];
  for (const it of version.items) {
    const t = tracks.get(it.trackId);
    if (!t) continue;
    lines.push(`#EXTINF:${Math.round(t.durationSec)},${t.artist ? t.artist + ' - ' : ''}${t.title}`);
    lines.push(t.path);
    if (t.fileStatus !== 'ok') warnings.push(`"${t.title}" file is ${t.fileStatus}.`);
  }
  await fs.writeFile(outPath, lines.join('\r\n') + '\r\n', 'utf8');
  warnings.push('M3U8 contains file order only. Cues, transitions and automation are not included.');
  return { kind: 'm3u8', path: outPath, items: version.items.length, warnings };
}

export interface EchoLiveJson {
  format: 'echolive-set';
  formatVersion: 1;
  exportedAt: string;
  set: { name: string; versionNo: number; label: string };
  params: SetVersion['params'];
  estimatedSec: number;
  items: Array<Omit<SetItem, 'trackId'> & { track: Pick<Track, 'title' | 'artist' | 'path' | 'hash' | 'bpm' | 'key' | 'durationSec'> }>;
}

export async function exportEchoLiveJson(repo: Repo, version: SetVersion, setName: string, outPath: string): Promise<ExportReport> {
  const tracks = new Map(repo.getTracks(version.items.map((i) => i.trackId)).map((t) => [t.id, t]));
  const data: EchoLiveJson = {
    format: 'echolive-set',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    set: { name: setName, versionNo: version.versionNo, label: version.label },
    params: version.params,
    estimatedSec: version.estimatedSec,
    items: version.items.map(({ trackId, ...rest }) => {
      const t = tracks.get(trackId)!;
      return { ...rest, track: { title: t.title, artist: t.artist, path: t.path, hash: t.hash, bpm: t.bpm, key: t.key, durationSec: t.durationSec } };
    })
  };
  await fs.writeFile(outPath, JSON.stringify(data, null, 2), 'utf8');
  return { kind: 'echolive-json', path: outPath, items: version.items.length, warnings: [] };
}

/** Re-imports an EchoLive JSON set as a new set. Tracks are matched by hash, then path, then title + artist. */
export async function importEchoLiveJson(repo: Repo, jsonPath: string): Promise<ImportReport & { setId: string | null }> {
  const data = JSON.parse(await fs.readFile(jsonPath, 'utf8')) as EchoLiveJson;
  if (data.format !== 'echolive-set') throw new Error('Not an EchoLive set file');
  const report: ImportReport & { setId: string | null } = { kind: 'echolive-json', sourcePath: jsonPath, tracksAdded: 0, tracksMatched: 0, playlistsAdded: 0, cuesImported: 0, skipped: 0, warnings: [], setId: null };
  const all = repo.listTracks();
  const items: SetItem[] = [];
  for (const it of data.items) {
    const m =
      (it.track.hash && all.find((t) => t.hash === it.track.hash)) ||
      all.find((t) => t.path.toLowerCase() === it.track.path.toLowerCase()) ||
      all.find((t) => t.title.toLowerCase() === it.track.title.toLowerCase() && t.artist.toLowerCase() === it.track.artist.toLowerCase());
    if (!m) {
      report.skipped++;
      report.warnings.push(`Not in library: ${it.track.artist} - ${it.track.title}`);
      continue;
    }
    report.tracksMatched++;
    const { track: _track, ...rest } = it;
    void _track;
    items.push({ ...rest, trackId: m.id });
  }
  const set = repo.createSet(`${data.set.name} (imported)`);
  repo.saveSetVersion(set.id, items, data.params, data.estimatedSec, `Imported from JSON v${data.set.versionNo}`);
  report.setId = set.id;
  return report;
}
