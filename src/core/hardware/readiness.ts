// Live Readiness (preflight). Pure: every state is derived from facts that were actually checked.
// Anything not checked is NOT TESTED; nothing is assumed READY.

export type ReadyState = 'READY' | 'WARNING' | 'BLOCKED' | 'NOT TESTED' | 'NOT APPLICABLE';

export type FixTarget = 'audio' | 'controller' | 'mapping' | 'library' | 'prepare' | 'perform' | 'backup' | 'storage' | 'none';

export interface ReadinessItem {
  id: string;
  label: string;
  state: ReadyState;
  detail: string;
  fix?: { label: string; target: FixTarget };
}

export interface ReadinessFacts {
  audioInitialized: boolean;
  /** null = output list not read yet. */
  outputAvailable: boolean | null;
  outputName: string;
  midiPermission: 'granted' | 'denied' | 'not-requested';
  /** null = hardware not scanned yet. */
  controllerUsb: boolean | null;
  midiInputConnected: boolean;
  mappings: { active: number; verified: number };
  /** User confirmed hearing the master test tone where expected. */
  masterTested: boolean;
  headphones: { mode: 'off' | 'separate-device' | 'channel-pair'; tested: boolean };
  music: { total: number; ok: number } | null;
  set: { name: string; items: number; transitions: number; approved: number } | null;
  backupLatestAt: string | null;
  recordingSupported: boolean;
  diskFreeBytes: number | null;
  now?: number;
}

const GB = 1024 ** 3;

export function evaluateReadiness(f: ReadinessFacts): { items: ReadinessItem[]; liveReady: boolean; summary: Record<ReadyState, number> } {
  const now = f.now ?? Date.now();
  const items: ReadinessItem[] = [];
  const add = (i: ReadinessItem) => items.push(i);

  add(f.audioInitialized
    ? { id: 'audio', label: 'Audio initialized', state: 'READY', detail: 'Audio engine running.' }
    : { id: 'audio', label: 'Audio initialized', state: 'BLOCKED', detail: 'Audio engine not started yet (browser audio needs one click).', fix: { label: 'ENABLE AUDIO', target: 'audio' } });

  add(f.outputAvailable === null
    ? { id: 'output', label: 'Output device available', state: 'NOT TESTED', detail: 'Output devices not read yet.', fix: { label: 'CONFIGURE AUDIO', target: 'audio' } }
    : f.outputAvailable
      ? { id: 'output', label: 'Output device available', state: 'READY', detail: f.outputName || 'System default output.' }
      : { id: 'output', label: 'Output device available', state: 'BLOCKED', detail: 'The chosen output device is not present.', fix: { label: 'CHOOSE OUTPUT', target: 'audio' } });

  add(f.midiPermission === 'granted'
    ? { id: 'midi-permission', label: 'MIDI permission granted', state: 'READY', detail: 'Web MIDI access granted to EchoLive.' }
    : f.midiPermission === 'denied'
      ? { id: 'midi-permission', label: 'MIDI permission granted', state: 'BLOCKED', detail: 'MIDI access was refused. See Advanced Diagnostics for the exact error.', fix: { label: 'CONNECT MIDI', target: 'controller' } }
      : { id: 'midi-permission', label: 'MIDI permission granted', state: 'NOT TESTED', detail: 'MIDI not requested yet.', fix: { label: 'CONNECT MIDI', target: 'controller' } });

  add(f.controllerUsb === null
    ? { id: 'controller', label: 'Controller detected', state: 'NOT TESTED', detail: 'Windows device list not scanned.', fix: { label: 'TEST CONNECTION', target: 'controller' } }
    : f.controllerUsb
      ? { id: 'controller', label: 'Controller detected', state: 'READY', detail: 'XDJ-RX present in Windows (USB).' }
      : { id: 'controller', label: 'Controller detected', state: 'WARNING', detail: 'No XDJ-RX in the Windows device list. Check the USB cable and power.', fix: { label: 'RESCAN', target: 'controller' } });

  add(f.midiInputConnected
    ? { id: 'midi-input', label: 'MIDI input connected', state: 'READY', detail: 'Listening to the controller.' }
    : { id: 'midi-input', label: 'MIDI input connected', state: f.midiPermission === 'granted' ? 'WARNING' : 'NOT TESTED', detail: 'No controller MIDI input open.', fix: { label: 'CONNECT MIDI', target: 'controller' } });

  add(f.mappings.active === 0
    ? { id: 'mapping', label: 'Controller mapping available', state: 'WARNING', detail: 'No controls mapped. The controller can still be used for its own hardware mixer.', fix: { label: 'LEARN CONTROLS', target: 'mapping' } }
    : f.mappings.verified === 0
      ? { id: 'mapping', label: 'Controller mapping available', state: 'WARNING', detail: `${f.mappings.active} mapped, none verified with the physical controller yet.`, fix: { label: 'TEST MAPPINGS', target: 'mapping' } }
      : { id: 'mapping', label: 'Controller mapping available', state: 'READY', detail: `${f.mappings.active} mapped, ${f.mappings.verified} verified.` });

  add(f.masterTested
    ? { id: 'master-test', label: 'Master output tested', state: 'READY', detail: 'Test tone confirmed on the master output.' }
    : { id: 'master-test', label: 'Master output tested', state: 'NOT TESTED', detail: 'Play the master test tone and confirm you hear it.', fix: { label: 'TEST MASTER', target: 'audio' } });

  add(f.headphones.mode === 'off'
    ? { id: 'headphones', label: 'Headphones isolated', state: 'WARNING', detail: 'No separate headphone output configured. Cue on the hardware mixer instead.', fix: { label: 'CONFIGURE AUDIO', target: 'audio' } }
    : f.headphones.tested
      ? { id: 'headphones', label: 'Headphones isolated', state: 'READY', detail: 'Headphone test tone confirmed only in headphones.' }
      : { id: 'headphones', label: 'Headphones isolated', state: 'NOT TESTED', detail: 'Play the headphone test tone and confirm it is not on the master.', fix: { label: 'TEST HEADPHONES', target: 'audio' } });

  add(!f.music
    ? { id: 'music', label: 'Music files available', state: 'NOT TESTED', detail: 'Library not loaded.', fix: { label: 'OPEN LIBRARY', target: 'library' } }
    : f.music.total === 0
      ? { id: 'music', label: 'Music files available', state: 'BLOCKED', detail: 'The library is empty.', fix: { label: 'ADD MUSIC', target: 'library' } }
      : f.music.ok < f.music.total
        ? { id: 'music', label: 'Music files available', state: 'WARNING', detail: `${f.music.total - f.music.ok} of ${f.music.total} files missing or unreadable.`, fix: { label: 'CHECK FILES', target: 'library' } }
        : { id: 'music', label: 'Music files available', state: 'READY', detail: `${f.music.ok} files available.` });

  add(!f.set
    ? { id: 'set', label: 'Set loaded', state: 'WARNING', detail: 'No set open in Perform. You can still play from the library.', fix: { label: 'OPEN A SET', target: 'perform' } }
    : { id: 'set', label: 'Set loaded', state: f.set.items ? 'READY' : 'BLOCKED', detail: `${f.set.name}: ${f.set.items} tracks.` });

  add(!f.set
    ? { id: 'transitions', label: 'Transition readiness', state: 'NOT APPLICABLE', detail: 'No set loaded.' }
    : f.set.transitions === 0
      ? { id: 'transitions', label: 'Transition readiness', state: 'WARNING', detail: 'No transitions prepared.', fix: { label: 'PREPARE', target: 'prepare' } }
      : { id: 'transitions', label: 'Transition readiness', state: f.set.approved >= f.set.transitions ? 'READY' : 'WARNING', detail: `${f.set.approved}/${f.set.transitions} transitions approved.`, ...(f.set.approved < f.set.transitions ? { fix: { label: 'PREPARE', target: 'prepare' as const } } : {}) });

  const ageH = f.backupLatestAt ? (now - Date.parse(f.backupLatestAt)) / 3_600_000 : null;
  add(ageH === null
    ? { id: 'backup', label: 'Backup available', state: 'WARNING', detail: 'No backup yet.', fix: { label: 'BACK UP NOW', target: 'backup' } }
    : ageH > 24 * 7
      ? { id: 'backup', label: 'Backup available', state: 'WARNING', detail: `Latest backup is ${Math.round(ageH / 24)} days old.`, fix: { label: 'BACK UP NOW', target: 'backup' } }
      : { id: 'backup', label: 'Backup available', state: 'READY', detail: `Latest backup ${ageH < 1 ? 'less than an hour' : `${Math.round(ageH)} h`} old.` });

  add(f.recordingSupported
    ? { id: 'recording', label: 'Recording destination available', state: 'NOT TESTED', detail: 'Recording destination not checked.' }
    : { id: 'recording', label: 'Recording destination available', state: 'NOT APPLICABLE', detail: 'EchoLive does not record in this version. Record on the XDJ-RX or another device.' });

  add(f.diskFreeBytes === null
    ? { id: 'disk', label: 'Disk space', state: 'NOT TESTED', detail: 'Free space unknown.' }
    : f.diskFreeBytes < 1 * GB
      ? { id: 'disk', label: 'Disk space', state: 'BLOCKED', detail: `Only ${(f.diskFreeBytes / GB).toFixed(2)} GB free on the data drive.`, fix: { label: 'OPEN STORAGE', target: 'storage' } }
      : f.diskFreeBytes < 5 * GB
        ? { id: 'disk', label: 'Disk space', state: 'WARNING', detail: `${(f.diskFreeBytes / GB).toFixed(1)} GB free on the data drive.`, fix: { label: 'OPEN STORAGE', target: 'storage' } }
        : { id: 'disk', label: 'Disk space', state: 'READY', detail: `${(f.diskFreeBytes / GB).toFixed(0)} GB free on the data drive.` });

  const summary: Record<ReadyState, number> = { READY: 0, WARNING: 0, BLOCKED: 0, 'NOT TESTED': 0, 'NOT APPLICABLE': 0 };
  for (const i of items) summary[i.state]++;
  // Fully live-ready only when nothing is blocked and every practical check has been performed.
  const liveReady = summary.BLOCKED === 0 && summary['NOT TESTED'] === 0;
  return { items, liveReady, summary };
}
