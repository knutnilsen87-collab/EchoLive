import { join } from 'node:path';
import { promises as fs } from 'node:fs';
import { synth, writeWav } from './synth';
import type { Repo } from '../database/repo';

// Demo content is generated audio (kick + chord loops), stored in <data>/Demo and flagged is_demo.
// It never mixes with the user's music: removing demo data deletes only these records and files.

const DEMO: Array<{ title: string; bpm: number; chord: number[]; genre: string }> = [
  { title: 'Demo Groove A (8A)', bpm: 122, chord: [110, 220, 261.63, 329.63], genre: 'Demo Deep House' },
  { title: 'Demo Groove B (9A)', bpm: 123, chord: [164.81, 196, 246.94, 329.63], genre: 'Demo Deep House' },
  { title: 'Demo Groove C (8B)', bpm: 124, chord: [130.81, 261.63, 329.63, 392], genre: 'Demo Tech House' },
  { title: 'Demo Groove D (7A)', bpm: 124, chord: [146.83, 174.61, 220, 293.66], genre: 'Demo Deep House' },
  { title: 'Demo Groove E (10A)', bpm: 125, chord: [123.47, 246.94, 293.66, 369.99], genre: 'Demo Tech House' },
  { title: 'Demo Groove F (9B)', bpm: 126, chord: [196, 246.94, 293.66, 392], genre: 'Demo Tech House' }
];

export async function createDemoLibrary(repo: Repo, dataDir: string, seconds = 75): Promise<string[]> {
  const dir = join(dataDir, 'Demo');
  await fs.mkdir(dir, { recursive: true });
  const ids: string[] = [];
  for (const d of DEMO) {
    const file = join(dir, `${d.title.replace(/[^a-z0-9]+/gi, '_')}.wav`);
    if (repo.findFileByPath(file)) continue;
    const x = synth({ bpm: d.bpm, seconds, sampleRate: 44100, chordHz: d.chord, amplitude: 0.45 });
    writeWav(file, x, 44100, 16, 2);
    const st = await fs.stat(file);
    ids.push(
      repo.insertTrack({
        path: file,
        fileName: file.split(/[\\/]/).pop()!,
        format: 'wav',
        codec: 'PCM',
        sizeBytes: st.size,
        mtimeMs: st.mtimeMs,
        sampleRate: 44100,
        bitDepth: 16,
        channels: 2,
        bitrate: 1411200,
        hasArtwork: false,
        playable: true,
        rootId: null,
        title: d.title,
        artist: 'EchoLive Demo',
        album: 'Generated demo audio',
        genre: d.genre,
        comment: 'Generated test audio — not music from the library',
        durationSec: seconds,
        bpm: null,
        key: null,
        isOwnProduction: false,
        versionLabel: null,
        productionName: d.title,
        isDemo: true
      })
    );
  }
  return ids;
}

export async function removeDemoLibrary(repo: Repo, dataDir: string): Promise<number> {
  const n = repo.removeDemoData();
  await fs.rm(join(dataDir, 'Demo'), { recursive: true, force: true });
  return n;
}
