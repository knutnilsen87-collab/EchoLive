/// <reference lib="dom" />
import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { synth, writeWav } from '../../src/core/demo/synth';

// End-to-end workflow on the real built app with an isolated data folder and generated audio.
// Never uses the user's music or the user's EchoLive data.

const ROOT = resolve(import.meta.dirname, '../..');
const SHOTS = join(ROOT, 'tests', 'e2e', 'screenshots');
const work = mkdtempSync(join(tmpdir(), 'echolive-e2e-'));
const dataDir = join(work, 'data');
const userData = join(work, 'userdata');
const music = join(work, 'Musikk med æøå');

function makeMusic() {
  mkdirSync(join(music, 'Undermappe'), { recursive: true });
  const chords = [
    [110, 220, 261.63, 329.63],
    [164.81, 196, 246.94, 329.63],
    [130.81, 261.63, 329.63, 392],
    [146.83, 174.61, 220, 293.66],
    [123.47, 246.94, 293.66, 369.99],
    [196, 246.94, 293.66, 392]
  ];
  [122, 123, 124, 124, 125, 126].forEach((bpm, i) => {
    const sub = i % 2 ? 'Undermappe' : '';
    writeWav(join(music, sub, `Echo Groove - Test Groove ${i + 1} (${bpm}).wav`), synth({ bpm, seconds: 50, chordHz: chords[i], amplitude: 0.45 }), 44100, 16, 2);
  });
}

async function launch(): Promise<{ app: ElectronApplication; page: Page; errors: string[] }> {
  // ECHOLIVE_E2E_EXE=dist/win-unpacked/EchoLive.exe runs the same workflow against the packaged app.
  const exe = process.env.ECHOLIVE_E2E_EXE;
  const app = await electron.launch({
    ...(exe ? { executablePath: exe, args: [] } : { args: [join(ROOT, 'out', 'main', 'index.js')] }),
    cwd: ROOT,
    env: { ...process.env, ECHOLIVE_DATA_DIR: dataDir, ECHOLIVE_USER_DATA: userData, ELECTRON_RENDERER_URL: '' }
  });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await page.waitForSelector('[data-testid="nav-home"]', { timeout: 60_000 });
  return { app, page, errors };
}

async function shot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

async function setSize(app: ElectronApplication, w: number, h: number) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(w, h);
  }, [w, h]);
}

test.describe.configure({ mode: 'serial' });

test('full workflow: import → play → search → AutoSet → save → restart → Prepare preview → Perform → TAKE OVER', async () => {
  makeMusic();
  let { app, page, errors } = await launch();
  await setSize(app, 1920, 1080);

  // 1. Silent onboarding: empty library shows "Add your music"
  await expect(page.getByTestId('home-primary')).toContainText('Add your music');
  await shot(page, '01-home-empty-1920');

  // 2. Import a folder (same IPC path the folder dialog uses)
  await page.evaluate((p) => window.echolive.api.addFolderPath(p), music);
  await expect.poll(async () => (await page.evaluate(() => window.echolive.api.listTracks())).length, { timeout: 60_000 }).toBe(6);

  // 3. Analysis finishes with measured values
  await expect
    .poll(async () => (await page.evaluate(() => window.echolive.api.listTracks())).filter((t) => t.analysisState === 'done').length, { timeout: 120_000 })
    .toBe(6);
  const tracks = await page.evaluate(() => window.echolive.api.listTracks());
  for (const t of tracks) {
    expect(t.bpm, `${t.title} BPM`).not.toBeNull();
    expect(t.bpmSource).toBe('estimated'); // measured by EchoLive DSP, shown with confidence
  }
  const t124 = tracks.find((t) => t.title.includes('Groove 3'))!;
  expect(Math.abs(t124.bpm! - 124)).toBeLessThan(0.6);

  // 4. Library + playback via transport
  await page.getByTestId('nav-library').click();
  await expect(page.getByTestId('library-count')).toContainText('6 TRACKS');
  await page.getByTestId('track-row').first().dblclick();
  await expect.poll(async () => page.getByTestId('transport-pos').innerText(), { timeout: 15_000 }).not.toBe('0:00');
  await page.getByTestId('transport-play').click(); // pause
  await page.getByTestId('track-row').first().click();
  await shot(page, '02-library-1920');

  // 5. Search
  await page.getByTestId('library-search').fill('124');
  await expect(page.getByTestId('library-count')).toContainText('4 TRACKS'); // BPM search matches ±1.5 BPM: 123, 124, 124, 125
  await page.getByTestId('library-search').fill('');

  // 6. AutoSet: three alternatives
  await page.getByTestId('nav-autoset').click();
  await page.getByTestId('mode-build').click();
  await page.getByTestId('target-minutes').fill('5');
  await page.getByTestId('generate').click();
  await expect(page.getByTestId('alt-2')).toBeVisible();
  const rows = page.getByTestId('set-row');
  expect(await rows.count()).toBeGreaterThanOrEqual(3);
  await shot(page, '03-autoset-1920');

  // 7. Lock position 1 and regenerate: locked track stays
  const firstTitle = await rows.first().innerText();
  await page.getByTestId('lock-0').click();
  await page.getByTestId('regenerate').click();
  await page.waitForTimeout(800);
  expect((await rows.first().innerText()).split('\n')[1]).toBe(firstTitle.split('\n')[1]);

  // 8. Save the set
  await page.getByTestId('set-name').fill('E2E Fredag');
  await page.getByTestId('save-set').click();
  await expect(page.getByTestId('prepare-items')).toBeVisible();
  const sets1 = await page.evaluate(() => window.echolive.api.listSets());
  expect(sets1.map((s) => s.name)).toContain('E2E Fredag');

  // 9. Restart: library and set restored
  expect(errors, errors.join('\n')).toEqual([]);
  await app.close();
  ({ app, page, errors } = await launch());
  await setSize(app, 1920, 1080);
  const after = await page.evaluate(() => window.echolive.api.listTracks());
  expect(after.length).toBe(6);
  const sets2 = await page.evaluate(() => window.echolive.api.listSets());
  expect(sets2.find((s) => s.name === 'E2E Fredag')?.currentVersionId).toBeTruthy();

  // 10. Prepare: audible transition preview on the real engine
  await page.getByTestId('enable-audio').click();
  await page.evaluate(() => (window as unknown as { __echoliveEngine: { setMaster(v: number): void } }).__echoliveEngine.setMaster(0.12));
  await page.getByTestId('nav-prepare').click();
  await page.getByTestId('prepare-set-select').selectOption({ label: 'E2E Fredag' });
  await page.getByTestId('transition-0').click();
  await page.getByTestId('preview-transition').click();
  await expect(page.getByTestId('stop-preview')).toBeVisible();
  const level = await page.evaluate(async () => {
    const eng = (window as unknown as { __echoliveEngine: { snapshot(): { masterLevel: number; decks: { A: { playing: boolean } } } } }).__echoliveEngine;
    let max = 0;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 50));
      max = Math.max(max, eng.snapshot().masterLevel);
    }
    return { max, playing: eng.snapshot().decks.A.playing };
  });
  expect(level.playing).toBe(true);
  expect(level.max).toBeGreaterThan(0.01); // real signal reaches the master bus
  await shot(page, '04-prepare-preview-1920');
  await page.getByTestId('stop-preview').click();

  // 11. Prepare → Perform with the same version
  await page.getByTestId('open-in-perform').click();
  // The XDJ-RX mirror is the default layout; the rest of this workflow uses the Cheat Deck layout.
  await expect(page.getByTestId('xdjrx-mirror')).toBeVisible();
  await expect(page.locator('[data-control="PLAY_A"]')).toBeVisible();
  await shot(page, '05a-perform-xdjrx-1920');
  await page.getByTestId('layout-decks').click();
  await expect(page.getByTestId('perform-set')).toContainText('E2E Fredag');
  const v = await page.evaluate(async () => {
    const s = (await window.echolive.api.listSets()).find((x) => x.name === 'E2E Fredag')!;
    return s.currentVersionId;
  });
  expect(v).toBeTruthy();

  // 12. The first track of the set is already on deck A. Load next, play A, MIX NOW → automation, then TAKE OVER holds levels
  await expect(page.getByTestId('deck-A-title')).not.toContainText('Empty');
  await page.getByTestId('deck-A-play').click();
  await expect.poll(async () => page.getByTestId('deck-A-pos').innerText()).not.toBe('0:00');
  await page.getByRole('button', { name: 'LOAD NEXT', exact: true }).click();
  await expect(page.getByTestId('deck-B-title')).not.toContainText('Empty');
  await shot(page, '05-perform-1920');
  await page.getByTestId('pad-MIX_NOW').click();
  await expect(page.getByTestId('automation-status')).toBeVisible({ timeout: 5000 });
  await page.waitForTimeout(1500);
  const before = await page.evaluate(() => (window as unknown as { __echoliveEngine: { snapshot(): { crossfader: number } } }).__echoliveEngine.snapshot().crossfader);
  await page.getByTestId('take-over').click();
  await expect(page.getByTestId('automation-status')).toHaveCount(0);
  const held = await page.evaluate(async () => {
    const eng = (window as unknown as { __echoliveEngine: { snapshot(): { crossfader: number; automation: unknown } } }).__echoliveEngine;
    const a = eng.snapshot().crossfader;
    await new Promise((r) => setTimeout(r, 1000));
    return { a, b: eng.snapshot().crossfader, automation: eng.snapshot().automation };
  });
  expect(held.automation).toBeNull();
  expect(Math.abs(held.a - held.b)).toBeLessThan(0.001); // no further automated movement
  expect(Math.abs(held.a - before)).toBeLessThan(0.25); // no jump at takeover
  await page.getByTestId('side-LOG').click();
  await expect(page.getByTestId('session-log')).toContainText('TAKE OVER');

  // 13. Assist needs explicit arming
  await page.getByTestId('assist-ASSIST').click();
  await expect(page.getByTestId('arm-assist')).toHaveText(/ARM ASSIST/);

  // 14. Artist mode
  await page.getByTestId('artist-mode').click();
  await expect(page.getByTestId('artist-mode-view')).toBeVisible();
  await shot(page, '06-artist-mode-1920');
  await page.keyboard.press('Escape');

  // stop audio
  await page.evaluate(() => {
    const eng = (window as unknown as { __echoliveEngine: { takeOver(): void; decks: Record<string, { pause(): void }> } }).__echoliveEngine;
    eng.takeOver();
    eng.decks.A.pause();
    eng.decks.B.pause();
  });

  // 15. Settings: overview, controller (real Web MIDI permission in this build), routing, readiness, diagnostics, backups
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('controller-card')).toBeVisible();
  await shot(page, '07-settings-1920');
  await page.getByTestId('settings-nav-controller').click();
  // MIDI access is requested automatically at startup; it must be granted (v0.1.0 failed here with NotAllowedError).
  await expect(page.getByTestId('midi-state')).toHaveText('CONNECTED', { timeout: 15_000 });
  const midiInfo = await page.evaluate(() => {
    const m = (window as unknown as { __echoliveMidi: { ports: Array<{ kind: string; name: string }>; error: unknown; lastDiagnostic: unknown } }).__echoliveMidi;
    return { ports: m.ports.map((p) => `${p.kind}:${p.name}`), error: m.error, last: m.lastDiagnostic };
  });
  console.log('E2E MIDI:', JSON.stringify(midiInfo));
  expect(midiInfo.error).toBeNull();
  await page.getByTestId('refresh-midi').click();
  await page.getByTestId('disconnect-midi').click();
  await expect(page.getByTestId('midi-state')).toHaveText('IDLE');
  await page.getByTestId('connect-midi-2').click();
  await expect(page.getByTestId('midi-state')).toHaveText('CONNECTED', { timeout: 15_000 });
  await shot(page, '07b-settings-controller');
  await page.getByTestId('settings-nav-mapping').click();
  await expect(page.getByTestId('map-row-PLAY_A')).toBeVisible();
  await page.getByTestId('settings-nav-audio').click();
  await expect(page.getByTestId('routing-diagram')).toBeVisible();
  await shot(page, '07c-settings-audio');
  await page.getByTestId('settings-nav-readiness').click();
  await expect(page.getByTestId('readiness-list')).toBeVisible();
  await expect(page.getByTestId('ready-midi-permission')).toContainText('READY');
  await shot(page, '07d-settings-readiness');
  await page.getByTestId('settings-nav-diagnostics').click();
  await page.getByTestId('diag-pnp').click();
  await page.getByTestId('scan-hardware').click();
  await expect(page.getByTestId('hardware-result')).toBeVisible({ timeout: 30_000 });
  const perm = await page.evaluate(() => window.echolive.api.permissionLog());
  expect(perm.some((p) => p.phase === 'request' && p.permission === 'midiSysex' && p.decision === 'allow')).toBe(true);
  // Display density is persisted and applied.
  await page.getByTestId('settings-nav-overview').click();
  await page.getByTestId('density-comfortable').click();
  await expect.poll(() => page.evaluate(() => (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom)).toBe('1.2');
  await page.getByTestId('density-standard').click();
  await expect.poll(() => page.evaluate(() => (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom)).toBe('1');
  await page.getByTestId('settings-nav-backup').click();
  await page.getByTestId('create-backup').click();
  await expect.poll(async () => (await page.evaluate(() => window.echolive.api.listBackups())).length).toBeGreaterThan(0);

  // 16. Screenshots of every view at laptop and large sizes
  for (const [w, h] of [
    [1366, 768],
    [1536, 864],
    [2560, 1440]
  ]) {
    await setSize(app, w, h);
    for (const view of ['home', 'library', 'autoset', 'prepare', 'perform', 'intel', 'settings']) {
      await page.getByTestId(`nav-${view}`).click();
      await shot(page, `view-${view}-${w}x${h}`);
    }
    if (w === 1366) {
      for (const section of ['overview', 'readiness', 'controller', 'mapping', 'audio', 'diagnostics']) {
        await page.getByTestId(`settings-nav-${section}`).click();
        await shot(page, `settings-${section}-${w}x${h}`);
      }
    }
  }

  expect(errors, errors.join('\n')).toEqual([]);
  await app.close();
});
