import { session as electronSession, type BrowserWindow, type Session } from 'electron';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RingBuffer } from '@core/midi/ring';
import { decidePermission, safeOrigin } from './permission-policy';

export interface PermissionLogEntry {
  t: string;
  source: 'main' | 'renderer';
  phase: string;
  permission?: string;
  origin?: string;
  embeddingOrigin?: string;
  isMainFrame?: boolean;
  webContentsId?: number | null;
  sessionIsDefault?: boolean;
  decision?: 'allow' | 'deny';
  reason?: string;
  detail?: Record<string, unknown>;
}

const log = new RingBuffer<PermissionLogEntry>(300);
let logFile: string | null = null;

export function permissionLog(): PermissionLogEntry[] {
  return log.toArray();
}

/** Local diagnostic log only (data folder, Logs/). Paths are reduced to their origin. */
export function recordPermission(e: Omit<PermissionLogEntry, 't'>): void {
  const entry = { t: new Date().toISOString(), ...e };
  log.push(entry);
  if (logFile) {
    try {
      appendFileSync(logFile, JSON.stringify(entry) + '\n');
    } catch {
      /* logging must never break the app */
    }
  }
}

export function installPermissionHandlers(win: BrowserWindow, opts: { rendererIndexPath: string; devUrl: string | null; logsDir: string }): void {
  const ses: Session = win.webContents.session;
  const trustedId = win.webContents.id;
  const rendererFileUrl = pathToFileURL(opts.rendererIndexPath).href;
  const sessionIsDefault = ses === electronSession.defaultSession;
  logFile = join(opts.logsDir, `permissions-${new Date().toISOString().slice(0, 10)}.jsonl`);
  recordPermission({ source: 'main', phase: 'install', sessionIsDefault, webContentsId: trustedId, detail: { devServer: !!opts.devUrl, electron: process.versions.electron, chrome: process.versions.chrome } });

  ses.setPermissionRequestHandler((wc, permission, callback, details) => {
    const d = details as { requestingUrl?: string; isMainFrame?: boolean; mediaTypes?: string[] };
    const decision = decidePermission({
      phase: 'request',
      permission,
      requestingUrl: d.requestingUrl ?? '',
      isMainFrame: d.isMainFrame !== false,
      webContentsId: wc?.id ?? null,
      trustedWebContentsId: trustedId,
      rendererFileUrl,
      devOrigin: opts.devUrl,
      mediaTypes: d.mediaTypes
    });
    recordPermission({ source: 'main', phase: 'request', permission, origin: safeOrigin(d.requestingUrl ?? ''), isMainFrame: d.isMainFrame, webContentsId: wc?.id ?? null, sessionIsDefault, decision: decision.allow ? 'allow' : 'deny', reason: decision.reason });
    callback(decision.allow);
  });

  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
    const d = details as { requestingUrl?: string; isMainFrame?: boolean; embeddingOrigin?: string; mediaType?: string };
    const decision = decidePermission({
      phase: 'check',
      permission,
      requestingUrl: d.requestingUrl || requestingOrigin,
      isMainFrame: d.isMainFrame !== false,
      webContentsId: wc?.id ?? null,
      trustedWebContentsId: trustedId,
      rendererFileUrl,
      devOrigin: opts.devUrl,
      mediaTypes: d.mediaType ? [d.mediaType] : undefined
    });
    // Checks are frequent; only MIDI checks and denials are logged.
    if (permission.startsWith('midi') || !decision.allow) {
      recordPermission({ source: 'main', phase: 'check', permission, origin: safeOrigin(d.requestingUrl || requestingOrigin), embeddingOrigin: d.embeddingOrigin ? safeOrigin(d.embeddingOrigin) : undefined, isMainFrame: d.isMainFrame, webContentsId: wc?.id ?? null, sessionIsDefault, decision: decision.allow ? 'allow' : 'deny', reason: decision.reason });
    }
    return decision.allow;
  });

  // No WebHID / WebUSB / Web Serial device access is needed: deny every device permission.
  ses.setDevicePermissionHandler(() => false);
}
