import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidePermission, isTrustedRendererUrl, type PermissionContext } from '../../src/main/permission-policy';
import { evaluateReadiness, type ReadinessFacts } from '../../src/core/hardware/readiness';
import { openDatabase } from '../../src/core/database/db';
import { Repo } from '../../src/core/database/repo';
import { defaultXdjRxProfile, sanitizeProfile, upsertMapping } from '../../src/core/midi/mapping';

const FILE = 'file:///C:/Users/x/AppData/Local/Programs/EchoLive/resources/app.asar/out/renderer/index.html';

const ctx = (over: Partial<PermissionContext>): PermissionContext => ({
  phase: 'request',
  permission: 'midi',
  requestingUrl: FILE,
  isMainFrame: true,
  webContentsId: 1,
  trustedWebContentsId: 1,
  rendererFileUrl: FILE,
  devOrigin: null,
  ...over
});

describe('MIDI permission policy (Electron 45 / Chromium 156 behaviour)', () => {
  it('grants the midiSysex request Chromium issues for requestMIDIAccess({ sysex: false })', () => {
    expect(decidePermission(ctx({ permission: 'midiSysex' })).allow).toBe(true);
    expect(decidePermission(ctx({ permission: 'midi' })).allow).toBe(true);
  });
  it('answers the midiSysex permission check with false', () => {
    expect(decidePermission(ctx({ phase: 'check', permission: 'midiSysex' })).allow).toBe(false);
    expect(decidePermission(ctx({ phase: 'check', permission: 'midi' })).allow).toBe(true);
  });
  it('accepts the origin-only file:/// check only from the EchoLive window', () => {
    expect(decidePermission(ctx({ phase: 'check', requestingUrl: 'file:///' })).allow).toBe(true);
    expect(decidePermission(ctx({ phase: 'check', requestingUrl: 'file:///', webContentsId: 7 })).allow).toBe(false);
  });
  it('refuses external origins, other files, sub-frames, other windows and unused permissions', () => {
    expect(decidePermission(ctx({ requestingUrl: 'https://evil.example/' })).allow).toBe(false);
    expect(decidePermission(ctx({ requestingUrl: 'file:///C:/Temp/other.html' })).allow).toBe(false);
    expect(decidePermission(ctx({ isMainFrame: false })).allow).toBe(false);
    expect(decidePermission(ctx({ webContentsId: 2 })).allow).toBe(false);
    expect(decidePermission(ctx({ permission: 'geolocation' })).allow).toBe(false);
    expect(decidePermission(ctx({ permission: 'media', mediaTypes: ['video'] })).allow).toBe(false);
    expect(decidePermission(ctx({ permission: 'media', mediaTypes: ['audio'] })).allow).toBe(true);
  });
  it('trusts the dev server origin only when configured (development builds)', () => {
    expect(isTrustedRendererUrl('http://localhost:5173/', FILE, null)).toBe(false);
    expect(isTrustedRendererUrl('http://localhost:5173/#/x', FILE, 'http://localhost:5173')).toBe(true);
    expect(isTrustedRendererUrl('http://localhost:5174/', FILE, 'http://localhost:5173')).toBe(false);
    expect(isTrustedRendererUrl('file:///c:/users/x/appdata/local/programs/echolive/resources/app.asar/out/renderer/index.html', FILE, null)).toBe(true);
  });
});

const baseFacts = (over: Partial<ReadinessFacts> = {}): ReadinessFacts => ({
  audioInitialized: true,
  outputAvailable: true,
  outputName: 'Linje (PIONEER XDJ-RX)',
  midiPermission: 'granted',
  controllerUsb: true,
  midiInputConnected: true,
  mappings: { active: 9, verified: 9 },
  masterTested: true,
  headphones: { mode: 'separate-device', tested: true },
  music: { total: 33, ok: 33 },
  set: { name: 'Fredag', items: 10, transitions: 9, approved: 9 },
  backupLatestAt: new Date(Date.UTC(2026, 11, 17, 10)).toISOString(),
  recordingSupported: false,
  diskFreeBytes: 200 * 1024 ** 3,
  now: Date.UTC(2026, 11, 17, 12),
  ...over
});

describe('Live Readiness', () => {
  it('is live-ready only when every practical check is done', () => {
    expect(evaluateReadiness(baseFacts()).liveReady).toBe(true);
    const r = evaluateReadiness(baseFacts({ masterTested: false }));
    expect(r.liveReady).toBe(false);
    expect(r.items.find((i) => i.id === 'master-test')?.state).toBe('NOT TESTED');
  });
  it('blocks on denied MIDI, missing output, empty library and low disk, with a corrective action', () => {
    const r = evaluateReadiness(baseFacts({ midiPermission: 'denied', outputAvailable: false, music: { total: 0, ok: 0 }, diskFreeBytes: 100 }));
    for (const id of ['midi-permission', 'output', 'music', 'disk']) {
      const i = r.items.find((x) => x.id === id)!;
      expect(i.state).toBe('BLOCKED');
      expect(i.fix).toBeTruthy();
    }
  });
  it('reports recording as not applicable and unscanned hardware as not tested', () => {
    const r = evaluateReadiness(baseFacts({ controllerUsb: null, outputAvailable: null }));
    expect(r.items.find((i) => i.id === 'recording')?.state).toBe('NOT APPLICABLE');
    expect(r.items.find((i) => i.id === 'controller')?.state).toBe('NOT TESTED');
    expect(r.items.find((i) => i.id === 'output')?.state).toBe('NOT TESTED');
  });
  it('warns when headphones are not routed and when mappings are unverified', () => {
    const r = evaluateReadiness(baseFacts({ headphones: { mode: 'off', tested: false }, mappings: { active: 3, verified: 0 } }));
    expect(r.items.find((i) => i.id === 'headphones')?.state).toBe('WARNING');
    expect(r.items.find((i) => i.id === 'mapping')?.state).toBe('WARNING');
  });
});

describe('settings and hardware profile persistence', () => {
  it('stores the profile in the local database and restores it after reopening (restart)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'echolive-hw-'));
    const dbPath = join(dir, 'echolive.sqlite');
    let db = openDatabase(dbPath);
    let repo = new Repo(db);
    const p = upsertMapping(defaultXdjRxProfile(), { id: 'a', action: 'PLAY_A', layer: 'primary', address: { kind: 'note', channel: 1, number: 11 }, valueMode: 'button', status: 'LEARNED', deviceName: 'PIONEER XDJ-RX MIDI', createdAt: 'x' });
    repo.setPref(`hardware-profile:${p.id}`, sanitizeProfile(p));
    repo.setPref('settings', { density: 'performance', cueMode: 'separate-device' });
    db.close();
    db = openDatabase(dbPath);
    repo = new Repo(db);
    const back = sanitizeProfile(repo.getPref(`hardware-profile:${p.id}`, null));
    expect(back.mappings[0]).toMatchObject({ action: 'PLAY_A', address: { kind: 'note', channel: 1, number: 11 } });
    expect(repo.getPref<{ density: string }>('settings', { density: '' }).density).toBe('performance');
    db.close();
  });
});

import { planCueRouting } from '../../src/core/hardware/routing';
import { parseDeviceFormat } from '../../src/main/audio-devices';

describe('audio routing fallback', () => {
  it('routes headphones only when isolation is possible, otherwise falls back to master only with a reason', () => {
    expect(planCueRouting('off', '', '', 2)).toEqual({ route: 'master-only', error: null });
    expect(planCueRouting('channel-pair', '', '', 2).route).toBe('master-only');
    expect(planCueRouting('channel-pair', '', '', 2).error).toMatch(/2 channels/);
    expect(planCueRouting('channel-pair', '', '', 4).route).toBe('channel-pair');
    expect(planCueRouting('separate-device', '', 'abc', 2).error).toMatch(/Choose/);
    expect(planCueRouting('separate-device', 'abc', 'abc', 2).error).toMatch(/not isolated/);
    expect(planCueRouting('separate-device', 'default', '', 2).error).toMatch(/not isolated/);
    expect(planCueRouting('separate-device', 'phones', 'xdj', 2)).toEqual({ route: 'separate-device', error: null });
  });
  it('reads the Windows shared-mode format (XDJ-RX: 2 ch, 44.1 kHz, 16-bit as observed on this machine)', () => {
    const b = Buffer.alloc(8 + 40);
    b.writeUInt32LE(0x41, 0); // PROPVARIANT header
    b.writeUInt16LE(0xfffe, 8);
    b.writeUInt16LE(2, 10);
    b.writeUInt32LE(44100, 12);
    b.writeUInt16LE(16, 22);
    expect(parseDeviceFormat(b.toString('base64'))).toEqual({ channels: 2, sampleRate: 44100, bits: 16 });
    expect(parseDeviceFormat(null)).toBeNull();
    expect(parseDeviceFormat(Buffer.alloc(4).toString('base64'))).toBeNull();
  });
});
