import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

// Measures how long each start takes, on this computer and in daily use. Local only (data folder, Logs/).

const marks: Record<string, number> = {};
let written = false;

/** Notes when a step was reached, in milliseconds since the process started. */
export function markStartup(step: string): void {
  marks[step] ??= Math.round(process.uptime() * 1000);
}

/** One line per start. */
export function writeStartupLog(logsDir: string, version: string): void {
  if (written) return;
  written = true;
  try {
    appendFileSync(join(logsDir, 'startup.jsonl'), JSON.stringify({ t: new Date().toISOString(), version, ms: marks }) + '\n');
  } catch {
    /* logging must never break the app */
  }
}
