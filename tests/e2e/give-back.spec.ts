/// <reference lib="dom" />
import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { synth, writeWav } from '../../src/core/demo/synth';

// After help with a transition, every control EchoLive moved is back where the DJ had it.
// Runs the real audio engine in the built app on generated tracks.

const ROOT = resolve(import.meta.dirname, '../..');
const work = mkdtempSync(join(tmpdir(), 'echolive-giveback-'));
type Id = 'A' | 'B';
type Param = { value: number };
interface Engine {
  ctx: { currentTime: number } | null;
  decks: Record<Id, { rate: number; playing: boolean; play(): void; pause(): void; low: { gain: Param }; echoSend: { gain: Param }; filterNode: { type: string; frequency: Param }; source: { playbackRate: Param } | null }>;
  snapshot(): { crossfader: number; decks: Record<Id, { eq: { low: number }; filter: number; gain: number; playing: boolean }> };
  init(): Promise<void>;
  load(d: Id, id: string): Promise<void>;
  takeOver(): unknown;
  setDeckGain(d: Id, v: number): void;
  setFilter(d: Id, v: number): void;
  setEq(d: Id, band: 'low', db: number): void;
  setCrossfader(x: number): void;
  setMaster(v: number): void;
  bassSwap(a: Id, b: Id, sec: number): void;
  fadeOut(d: Id, sec: number): number;
  runTransition(a: Id, b: Id, plan: object, at?: number): Promise<number>;
}
type W = { __echoliveEngine: Engine };
const NORMAL = { low: 0, filter: 0, echo: 0, rate: 1 };

let app: ElectronApplication;
let page: Page;
let ids: string[];

/** What is heard (audio nodes) and what is shown (snapshot) for a deck. */
const read = (d: 'A' | 'B') =>
  page.evaluate((id) => {
    const e = (window as unknown as W).__echoliveEngine;
    const k = e.decks[id];
    const s = e.snapshot().decks[id];
    const r = (n: number) => Math.abs(Math.round(n * 100) / 100);
    const open = k.filterNode.type === 'highpass' ? k.filterNode.frequency.value < 25 : k.filterNode.frequency.value > 19000;
    return { shown: { low: r(s.eq.low), filter: r(s.filter), echo: r(k.echoSend.gain.value), rate: r(k.source?.playbackRate.value ?? k.rate) }, heardLow: r(k.low.gain.value), open, gain: s.gain, playing: s.playing };
  }, d);

/** Shown and heard: a stopped deck is started for a moment, because silent audio nodes do not report their value. */
const expectNormal = async (d: 'A' | 'B', timeout = 6000) => {
  await expect.poll(async () => (await read(d)).shown, { timeout }).toEqual(NORMAL);
  const heard = await page.evaluate(async (id) => {
    const k = (window as unknown as W).__echoliveEngine.decks[id];
    const stopped = !k.playing;
    if (stopped) k.play();
    await new Promise((r) => setTimeout(r, stopped ? 40 : 200));
    const out = { low: Math.abs(k.low.gain.value) < 0.05, filter: k.filterNode.type === 'highpass' ? k.filterNode.frequency.value < 25 : k.filterNode.frequency.value > 19000 };
    if (stopped) k.pause();
    return out;
  }, d);
  expect(heard).toEqual({ low: true, filter: true });
};

/** Fresh decks: A on air, B loaded. */
const fresh = () =>
  page.evaluate(async (t) => {
    const e = (window as unknown as W).__echoliveEngine;
    await e.init();
    e.takeOver();
    for (const d of ['A', 'B'] as const) {
      e.decks[d].pause();
      await e.load(d, t[d === 'A' ? 0 : 1]);
      e.setDeckGain(d, 1);
      e.setFilter(d, 0);
      e.setEq(d, 'low', 0);
    }
    e.setCrossfader(0);
    e.setMaster(0.12);
    e.decks.A.play();
  }, ids);

const run = (template: string, durationSec: number, fx: object = {}) =>
  page.evaluate(
    ([template, durationSec, fx]) =>
      (window as unknown as W).__echoliveEngine.runTransition('A', 'B', { template, durationSec, bassSwapAt: 0.5, inStartSec: 0, fx: { outFilter: 'highpass', outFilterAmount: 0.8, inFilter: 'lowpass', inFilterAmount: 0.8, echoOut: true, echoBeats: 0.75, echoFeedback: 0.5, brake: true, brakeSec: 0.5, ...fx } }),
    [template, durationSec, fx] as const
  );

test.beforeAll(async () => {
  mkdirSync(join(work, 'music'));
  for (const bpm of [124, 125]) writeWav(join(work, 'music', `Echo Groove - T${bpm} (${bpm}).wav`), synth({ bpm, seconds: 50, chordHz: [110, 220, 330], amplitude: 0.45 }), 44100, 16, 2);
  app = await electron.launch({ args: [join(ROOT, 'out', 'main', 'index.js')], cwd: ROOT, env: { ...process.env, ECHOLIVE_DATA_DIR: join(work, 'data'), ECHOLIVE_USER_DATA: join(work, 'user'), ELECTRON_RENDERER_URL: '' } });
  page = await app.firstWindow();
  await page.waitForSelector('[data-testid="nav-home"]', { timeout: 60_000 });
  await page.evaluate((p) => window.echolive.api.addFolderPath(p), join(work, 'music'));
  await expect.poll(async () => (await page.evaluate(() => window.echolive.api.listTracks())).filter((t) => t.bpm).length, { timeout: 60_000 }).toBe(2);
  ids = (await page.evaluate(() => window.echolive.api.listTracks())).map((t) => t.id);
  await page.getByTestId('enable-audio').click();
});
test.afterAll(() => app?.close());
test.beforeEach(fresh);

test('finished transition: filter, bass, echo and brake are back on both decks', async () => {
  await run('smooth_blend', 1.5);
  await expect.poll(async () => (await read('A')).playing).toBe(false);
  await expectNormal('A', 500);
  await expectNormal('B', 500);
});

test('the track on air is not muted while a filter sweep waits for its start', async () => {
  await page.evaluate(() => {
    const e = (window as unknown as W).__echoliveEngine;
    void e.runTransition('A', 'B', { template: 'filter_sweep', durationSec: 2, bassSwapAt: 0.5, inStartSec: 0 }, e.ctx!.currentTime + 1);
  });
  await page.waitForTimeout(400);
  expect((await read('A')).open).toBe(true);
});

test('TAKE OVER: nothing jumps, and everything is back once one track is left', async () => {
  await run('smooth_blend', 4, { brake: false });
  await page.waitForTimeout(2600);
  const jump = await page.evaluate(async () => {
    const e = (window as unknown as W).__echoliveEngine;
    const now = () => ({ f: e.snapshot().decks.A.filter, low: e.decks.A.low.gain.value });
    const a = now();
    e.takeOver();
    await new Promise((r) => setTimeout(r, 300));
    const b = now();
    return { f: Math.abs(a.f - b.f), low: Math.abs(a.low - b.low), at: a };
  });
  expect(jump.at.f).toBeGreaterThan(0.2);
  expect(jump.f).toBeLessThan(0.05);
  expect(jump.low).toBeLessThan(1);
  await page.evaluate(() => (window as unknown as W).__echoliveEngine.setCrossfader(0)); // the DJ goes back to the old track
  const path: number[] = [];
  for (let i = 0; i < 40; i++) {
    path.push((await read('A')).shown.low);
    await page.waitForTimeout(100);
  }
  await expectNormal('A');
  await expectNormal('B');
  expect(Math.max(...path.slice(1).map((v, i) => Math.abs(v - path[i])))).toBeLessThan(8); // a glide, not a jump
});

test('a knob the DJ sets by hand stays there', async () => {
  await run('equal_power', 1.5, { outFilter: 'off', echoOut: false, brake: false });
  await page.waitForTimeout(500);
  await page.evaluate(() => (window as unknown as W).__echoliveEngine.setFilter('B', -0.4));
  await page.waitForTimeout(4000);
  expect((await read('B')).shown.filter).toBe(0.4);
});

test('BASS SWAP and CLEAN EXIT give their controls back when the track stops', async () => {
  await page.evaluate(() => {
    const e = (window as unknown as W).__echoliveEngine;
    e.decks.B.play();
    e.setCrossfader(0.5);
    e.bassSwap('A', 'B', 0.2);
  });
  await page.waitForTimeout(2500);
  expect((await read('A')).shown.low).toBe(26); // still mixing
  await page.evaluate(() => (window as unknown as W).__echoliveEngine.decks.A.pause());
  await expectNormal('A', 1000);
  await page.evaluate(() => { (window as unknown as W).__echoliveEngine.fadeOut('B', 1); });
  await expect.poll(async () => (await read('B')).playing).toBe(false);
  await expectNormal('B', 500);
  expect((await read('B')).gain).toBe(1);
});

test('smart crossfader: bass and filter are back when the blend is over, also after leaving Perform', async () => {
  await page.getByTestId('nav-perform').click();
  await page.evaluate(() => (window as unknown as W).__echoliveEngine.decks.B.play());
  const x = page.locator('[data-control="CROSSFADER"]');
  await x.focus();
  for (let i = 0; i < 60 && (await page.evaluate(() => (window as unknown as W).__echoliveEngine.snapshot().crossfader)) < 0.85; i++) await x.press('ArrowRight');
  const mid = (await read('A')).shown;
  expect(mid.low).toBe(26);
  expect(mid.filter).toBeGreaterThan(0.1);
  await page.getByTestId('nav-library').click();
  await page.evaluate(() => (window as unknown as W).__echoliveEngine.decks.A.pause());
  await expectNormal('A');
  await expectNormal('B');
});
