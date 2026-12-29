import { promises as fs } from 'node:fs';
import { join, basename } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Db } from '../database/db';

export interface BackupInfo {
  file: string;
  name: string;
  sizeBytes: number;
  createdAt: string;
}

/** Consistent online snapshot using VACUUM INTO (safe while the app is running). */
export async function createBackup(db: Db, backupDir: string, label = 'manual'): Promise<BackupInfo> {
  await fs.mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = join(backupDir, `echolive-${label}-${stamp}.sqlite`);
  db.prepare('VACUUM INTO ?').run(file);
  const st = await fs.stat(file);
  return { file, name: basename(file), sizeBytes: st.size, createdAt: new Date().toISOString() };
}

export async function listBackups(backupDir: string): Promise<BackupInfo[]> {
  try {
    const names = (await fs.readdir(backupDir)).filter((n) => n.endsWith('.sqlite'));
    const out: BackupInfo[] = [];
    for (const name of names) {
      const st = await fs.stat(join(backupDir, name));
      out.push({ file: join(backupDir, name), name, sizeBytes: st.size, createdAt: st.mtime.toISOString() });
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

/** Validates that a file is an EchoLive database with intact structure before any restore. */
export function validateBackup(file: string): { ok: boolean; reason?: string; tracks?: number; sets?: number; schema?: number } {
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const integrity = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    if (integrity.integrity_check !== 'ok') return { ok: false, reason: `Integrity check failed: ${integrity.integrity_check}` };
    const tables = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((r) => r.name));
    for (const t of ['schema_migrations', 'tracks', 'audio_files', 'sets', 'set_versions', 'set_items', 'playlists']) {
      if (!tables.has(t)) return { ok: false, reason: `Missing table ${t} — not an EchoLive database` };
    }
    const schema = Number((db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number }).v);
    const tracks = Number((db.prepare('SELECT COUNT(*) AS c FROM tracks').get() as { c: number }).c);
    const sets = Number((db.prepare('SELECT COUNT(*) AS c FROM sets').get() as { c: number }).c);
    return { ok: true, tracks, sets, schema };
  } catch (err) {
    return { ok: false, reason: (err as Error).message };
  } finally {
    db?.close();
  }
}
