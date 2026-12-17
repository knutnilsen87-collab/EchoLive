// Permission policy for the EchoLive renderer. Pure (no Electron import) so it can be unit-tested.
//
// ROOT CAUSE of "Permission to use Web MIDI API was not granted" (v0.1.0, Electron 45.8.1 / Chromium 156):
// navigator.requestMIDIAccess({ sysex: false }) reaches session.setPermissionRequestHandler with the
// permission identifier 'midiSysex', not 'midi'. Chromium now routes every Web MIDI access request
// through the MIDI SysEx permission request; the plain 'midi' identifier only appears in the
// permission *check* handler. The v0.1.0 handler allowed only 'midi', so the request was denied while
// navigator.permissions.query({ name: 'midi' }) still reported 'granted'.
// Verified empirically with Electron 45.8.1 on this machine (docs/HARDWARE_STATUS.md).
//
// Consequence for SysEx: the main process cannot distinguish sysex:true from sysex:false requests
// (both arrive as 'midiSysex'). EchoLive therefore keeps SysEx out in the renderer: it only ever calls
// requestMIDIAccess({ sysex: false }) and never sends MIDI output. The check handler still answers
// false for 'midiSysex'.

export interface PermissionContext {
  phase: 'check' | 'request';
  permission: string;
  /** URL of the requesting frame (request: details.requestingUrl, check: details.requestingUrl or origin). */
  requestingUrl: string;
  isMainFrame: boolean;
  /** webContents id of the requester; null when Electron does not provide one (some checks). */
  webContentsId: number | null;
  /** The EchoLive main window's webContents id. */
  trustedWebContentsId: number | null;
  /** Absolute file:// URL of the packaged renderer index.html. */
  rendererFileUrl: string;
  /** Dev server origin (electron-vite) — only honoured in development builds. */
  devOrigin: string | null;
  mediaTypes?: string[];
}

export interface PermissionDecision {
  allow: boolean;
  reason: string;
}

const REQUEST_ALLOW = new Set(['midi', 'midiSysex', 'speaker-selection', 'fullscreen', 'media']);
const CHECK_ALLOW = new Set(['midi', 'speaker-selection', 'fullscreen', 'media']);

function normFileUrl(u: string): string {
  try {
    const url = new URL(u);
    if (url.protocol !== 'file:') return '';
    return decodeURIComponent(url.pathname).replace(/\\/g, '/').toLowerCase();
  } catch {
    return '';
  }
}

export function isTrustedRendererUrl(url: string, rendererFileUrl: string, devOrigin: string | null): boolean {
  if (!url) return false;
  if (url.startsWith('file:')) {
    const p = normFileUrl(url);
    // Checks sometimes report only the origin ("file:///"); accept that only together with webContents identity.
    return p === normFileUrl(rendererFileUrl);
  }
  if (devOrigin) {
    try {
      return new URL(url).origin === new URL(devOrigin).origin;
    } catch {
      return false;
    }
  }
  return false;
}

export function decidePermission(c: PermissionContext): PermissionDecision {
  const allowSet = c.phase === 'request' ? REQUEST_ALLOW : CHECK_ALLOW;
  if (!allowSet.has(c.permission)) return { allow: false, reason: `permission '${c.permission}' is not used by EchoLive` };
  if (c.trustedWebContentsId !== null && c.webContentsId !== null && c.webContentsId !== c.trustedWebContentsId) return { allow: false, reason: 'not the EchoLive main window' };
  if (!c.isMainFrame) return { allow: false, reason: 'sub-frames are never granted permissions' };
  const trustedUrl = isTrustedRendererUrl(c.requestingUrl, c.rendererFileUrl, c.devOrigin);
  // Checks may carry only the security origin "file:///" — accept it only from the main window itself.
  const originOnlyFromMainWindow = c.phase === 'check' && /^file:\/\/\/?$/.test(c.requestingUrl) && c.webContentsId !== null && c.webContentsId === c.trustedWebContentsId;
  if (!trustedUrl && !originOnlyFromMainWindow) return { allow: false, reason: `untrusted origin ${safeOrigin(c.requestingUrl)}` };
  if (c.permission === 'media') {
    const types = c.mediaTypes ?? [];
    if (types.includes('video')) return { allow: false, reason: 'camera access is never granted' };
    return { allow: true, reason: 'audio device access for output selection' };
  }
  if (c.permission === 'midiSysex') return { allow: true, reason: 'Chromium routes all Web MIDI requests as midiSysex; EchoLive requests sysex:false and sends no MIDI' };
  return { allow: true, reason: 'trusted EchoLive renderer' };
}

export function safeOrigin(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === 'file:' ? 'file://' : u.origin;
  } catch {
    return '(invalid)';
  }
}
