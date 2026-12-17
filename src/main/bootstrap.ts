import { app } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

// Bootstrap settings live in Electron's userData folder and only point at the chosen data folder,
// so the library can be moved to another drive and computers without an F: drive still work.

export interface Bootstrap {
  dataDir: string | null;
  window: { width: number; height: number; x?: number; y?: number; maximized: boolean };
}

const DEFAULTS: Bootstrap = { dataDir: null, window: { width: 1536, height: 864, maximized: false } };

function file(): string {
  return join(app.getPath('userData'), 'bootstrap.json');
}

export function readBootstrap(): Bootstrap {
  try {
    const raw = JSON.parse(readFileSync(file(), 'utf8')) as Partial<Bootstrap>;
    return { ...DEFAULTS, ...raw, window: { ...DEFAULTS.window, ...(raw.window ?? {}) } };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeBootstrap(b: Bootstrap): void {
  mkdirSync(app.getPath('userData'), { recursive: true });
  const tmp = file() + '.tmp';
  writeFileSync(tmp, JSON.stringify(b, null, 2));
  renameSync(tmp, file());
}

export function defaultDataDir(): string {
  if (process.platform === 'win32' && existsSync('F:\\')) return 'F:\\EchoLive_Data';
  const local = process.env.LOCALAPPDATA ?? app.getPath('appData');
  return join(local, 'EchoLive');
}

/** ECHOLIVE_DATA_DIR overrides everything (used by automated tests to stay isolated). */
export function resolveDataDir(): { dir: string; isDefault: boolean } {
  if (process.env.ECHOLIVE_DATA_DIR) return { dir: process.env.ECHOLIVE_DATA_DIR, isDefault: false };
  const b = readBootstrap();
  if (b.dataDir) return { dir: b.dataDir, isDefault: false };
  return { dir: defaultDataDir(), isDefault: true };
}

export interface DataPaths {
  root: string;
  db: string;
  backups: string;
  exports: string;
  cache: string;
  artwork: string;
  logs: string;
}

export function dataPaths(root: string): DataPaths {
  const p: DataPaths = {
    root,
    db: join(root, 'Library', 'echolive.sqlite'),
    backups: join(root, 'Backups'),
    exports: join(root, 'Exports'),
    cache: join(root, 'Cache'),
    artwork: join(root, 'Cache', 'artwork'),
    logs: join(root, 'Logs')
  };
  for (const d of [join(root, 'Library'), p.backups, p.exports, p.cache, p.artwork, p.logs]) mkdirSync(d, { recursive: true });
  return p;
}
