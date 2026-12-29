// Geometry of the original Pioneer XDJ-RX control surface, measured from a perspective-corrected
// photo of the unit. Units are arbitrary: the surface is 2030 wide and 830 high (below the display
// strip). Every control id is an EchoLive action id, so the same id ties together the drawing, the
// MIDI mapping, the guide highlight and the practice drill.
//
// Positions must stay true to the hardware: the point of the mirror is muscle memory. Leave a control
// out rather than move it.

import { ACTION_BY_ID } from './actions';

export const SURFACE_W = 2030;
export const SURFACE_H = 830;

export type ControlKind = 'steel' | 'round' | 'key' | 'pad' | 'knob' | 'jog' | 'fader-v' | 'fader-h' | 'encoder';
export type Led = 'amber' | 'green' | 'blue' | 'white' | 'red' | 'none';

export interface SurfaceControl {
  id: string;
  kind: ControlKind;
  /** Centre of the control. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Text printed on the button itself. */
  face?: string;
  led: Led;
  deck?: 'A' | 'B';
}

export interface SurfaceLabel {
  x: number;
  y: number;
  text: string;
  size?: number;
}

/** Distance between the same control on the left and the right deck. */
const DECK_DX = 1310;

function deckControls(deck: 'A' | 'B'): SurfaceControl[] {
  const dx = deck === 'A' ? 0 : DECK_DX;
  const c = (key: string, kind: ControlKind, x: number, y: number, w: number, h: number, led: Led = 'none', face?: string): SurfaceControl => ({ id: `${key}_${deck}`, kind, x: x + dx, y, w, h, led, face, deck });
  return [
    c('LOOP_IN', 'round', 72, 66, 50, 50, 'amber'),
    c('LOOP_OUT', 'round', 143, 66, 50, 50, 'amber'),
    c('RELOOP', 'round', 229, 66, 34, 34, 'amber'),
    c('HW_CALL_BACK', 'round', 327, 66, 28, 28, 'none', '◀'),
    c('HW_CALL_FWD', 'round', 388, 66, 28, 28, 'none', '▶'),
    c('HW_DELETE', 'round', 452, 66, 34, 34),
    c('HW_MEMORY', 'round', 510, 66, 28, 28),
    c('HW_VINYL_SPEED', 'knob', 642, 62, 50, 50),
    c('HW_REV', 'key', 72, 176, 58, 34, 'red', 'REV'),
    c('HW_SLIP', 'round', 172, 176, 34, 34, 'red'),
    c('HW_VINYL', 'key', 645, 167, 56, 34, 'blue', 'VINYL'),
    c('SYNC', 'round', 620, 249, 42, 42, 'white', 'SYNC'),
    c('HW_SYNC_MASTER', 'round', 670, 249, 42, 42, 'amber', 'MASTER'),
    c('HW_SEARCH_BACK', 'round', 46, 282, 40, 40, 'none', '⏮'),
    c('HW_SEARCH_FWD', 'round', 95, 282, 40, 40, 'none', '⏭'),
    c('HW_SCAN_BACK', 'round', 46, 366, 40, 40, 'none', '◀◀'),
    c('HW_SCAN_FWD', 'round', 95, 366, 40, 40, 'none', '▶▶'),
    c('HW_TEMPO_RANGE', 'round', 646, 326, 28, 28),
    c('HW_MASTER_TEMPO', 'round', 646, 390, 28, 28, 'red'),
    c('JOG', 'jog', 361, 373, 432, 432),
    c('TEMPO', 'fader-v', 650, 610, 68, 320),
    c('CUE', 'steel', 90, 596, 90, 90, 'amber', 'CUE'),
    c('PLAY', 'steel', 90, 727, 90, 90, 'green', '▶/❚❚'),
    c('PADMODE_HOTCUE', 'key', 226, 658, 82, 28, 'green', 'HOT CUE'),
    c('PADMODE_BEATLOOP', 'key', 318, 658, 82, 28, 'green', 'BEAT LOOP'),
    c('HW_LOOP_SLICE', 'key', 410, 658, 82, 28, 'green', 'LOOP SLICE'),
    c('HW_SHIFT', 'key', 502, 658, 82, 28, 'blue', 'SHIFT'),
    c('HOTCUE1', 'pad', 226, 740, 82, 54, 'blue'),
    c('HOTCUE2', 'pad', 318, 740, 82, 54, 'blue'),
    c('HOTCUE3', 'pad', 410, 740, 82, 54, 'blue'),
    c('HOTCUE4', 'pad', 502, 740, 82, 54, 'blue')
  ];
}

function deckLabels(deck: 'A' | 'B'): SurfaceLabel[] {
  const dx = deck === 'A' ? 0 : DECK_DX;
  const rows: Array<[number, number, string, number?]> = [
    [72, 29, 'IN / 4BEAT'],
    [143, 29, 'OUT'],
    [229, 37, 'RELOOP/EXIT'],
    [358, 37, 'CUE/LOOP CALL'],
    [452, 37, 'DELETE'],
    [518, 37, 'MEMORY'],
    [630, 22, 'VINYL SPEED'],
    [72, 146, 'DIRECTION'],
    [172, 146, 'SLIP'],
    [645, 137, 'JOG MODE'],
    [645, 216, 'BEAT SYNC'],
    [72, 248, 'TRACK SEARCH'],
    [72, 333, 'SEARCH'],
    [646, 300, 'TEMPO RANGE'],
    [646, 363, 'MASTER TEMPO'],
    [650, 784, 'TEMPO', 14],
    [88, 671, 'PLAY/PAUSE']
  ];
  return rows.map(([x, y, text, size]) => ({ x: x + dx, y, text, size }));
}

function channelControls(deck: 'A' | 'B'): SurfaceControl[] {
  const x = deck === 'A' ? 893 : 1131;
  const c = (key: string, kind: ControlKind, y: number, w: number, h: number): SurfaceControl => ({ id: `${key}_${deck}`, kind, x, y, w, h, led: 'none', deck });
  return [c('TRIM', 'knob', 104, 46, 46), c('EQ_HIGH', 'knob', 182, 50, 50), c('EQ_MID', 'knob', 262, 50, 50), c('EQ_LOW', 'knob', 342, 50, 50), c('FILTER', 'knob', 442, 54, 54), c('VOLUME', 'fader-v', 600, 84, 148)];
}

const m = (id: string, kind: ControlKind, x: number, y: number, w: number, h: number, led: Led = 'none', face?: string, deck?: 'A' | 'B'): SurfaceControl => ({ id, kind, x, y, w, h, led, face, deck });

export const SURFACE: SurfaceControl[] = [
  ...deckControls('A'),
  ...deckControls('B'),
  ...channelControls('A'),
  ...channelControls('B'),
  m('HW_BROWSE', 'key', 828, 33, 72, 26, 'green', 'BROWSE'),
  m('HW_TAG_LIST', 'key', 946, 33, 72, 26, 'green', 'TAG LIST'),
  m('HW_INFO', 'key', 1064, 33, 72, 26, 'green', 'INFO'),
  m('HW_MENU', 'key', 1182, 33, 72, 26, 'green', 'MENU'),
  m('HW_BACK', 'key', 983, 130, 46, 28, 'white', '↩'),
  m('HW_TAG_TRACK', 'round', 1038, 130, 28, 28),
  m('BROWSE', 'encoder', 1010, 222, 92, 92),
  m('LOAD_A', 'key', 975, 314, 42, 26, 'white', '◀', 'A'),
  m('LOAD_B', 'key', 1047, 314, 42, 26, 'white', '▶', 'B'),
  m('HW_FX_NOISE', 'key', 771, 290, 62, 26, 'blue', 'NOISE'),
  m('HW_FX_GATE', 'key', 771, 335, 62, 26, 'blue', 'GATE/COMP'),
  m('HW_FX_CRUSH', 'key', 771, 380, 62, 26, 'blue', 'CRUSH'),
  m('HW_FX_FILTER', 'key', 771, 425, 62, 26, 'blue', 'FILTER'),
  m('HW_HP_MIX', 'knob', 772, 526, 46, 46),
  m('HW_HP_LEVEL', 'knob', 772, 618, 46, 46),
  m('HEADPHONE_CUE_A', 'key', 750, 706, 40, 28, 'amber', 'CH1', 'A'),
  m('HEADPHONE_CUE_B', 'key', 800, 706, 40, 28, 'amber', 'CH2', 'B'),
  m('CROSSFADER', 'fader-h', 1022, 780, 150, 76),
  m('HW_BEAT_BACK', 'key', 1226, 194, 38, 26, 'none', '◀'),
  m('HW_BEAT_FWD', 'key', 1274, 194, 38, 26, 'none', '▶'),
  m('HW_TAP', 'round', 1250, 261, 44, 44, 'green', 'TAP'),
  m('HW_FX_SELECT', 'knob', 1253, 353, 46, 46),
  m('HW_FX_CHANNEL', 'knob', 1256, 438, 46, 46),
  m('HW_FX_TIME', 'knob', 1258, 524, 46, 46),
  m('HW_FX_DEPTH', 'knob', 1260, 616, 46, 46),
  m('HW_FX_ON', 'round', 1260, 706, 58, 58, 'amber')
];

export const SURFACE_LABELS: SurfaceLabel[] = [
  ...deckLabels('A'),
  ...deckLabels('B'),
  ...[893, 1131].flatMap((x, i): SurfaceLabel[] => [
    { x, y: 72, text: 'TRIM' },
    { x, y: 148, text: 'HI' },
    { x, y: 228, text: 'MID' },
    { x, y: 308, text: 'LOW' },
    { x, y: 397, text: 'COLOR' },
    { x, y: 502, text: `CH${i + 1}`, size: 19 }
  ]),
  { x: 978, y: 104, text: 'BACK' },
  { x: 1040, y: 104, text: 'TAG' },
  { x: 1011, y: 288, text: 'LOAD' },
  { x: 772, y: 493, text: 'MIXING' },
  { x: 772, y: 585, text: 'LEVEL' },
  { x: 775, y: 682, text: 'CUE' },
  { x: 1250, y: 173, text: 'BEAT' },
  { x: 1258, y: 491, text: 'TIME' },
  { x: 1256, y: 583, text: 'LEVEL/DEPTH' },
  { x: 1260, y: 665, text: 'ON/OFF' }
];

export const CONTROL_BY_ID: Map<string, SurfaceControl> = new Map(SURFACE.map((c) => [c.id, c]));

/** Pads share one physical control between modes: beat loop pad n is drawn on the same pad as hot cue n. */
const PAD_ALIAS: Record<string, string> = { BEATLOOP1: 'HOTCUE1', BEATLOOP2: 'HOTCUE2', BEATLOOP4: 'HOTCUE3', BEATLOOP8: 'HOTCUE4' };
export const PAD_BEATS = [1, 2, 4, 8] as const;

/** The control on the surface that belongs to an action, or null when it has none (Cheat Deck etc.). */
export function controlFor(action: string): string | null {
  const base = action.replace(/_[AB]$/, '');
  const id = PAD_ALIAS[base] ? `${PAD_ALIAS[base]}${action.slice(base.length)}` : action;
  return CONTROL_BY_ID.has(id) ? id : null;
}

/** How a DJ would say where the control is: "Deck 1 · LOOP IN". */
export function controlName(action: string): string {
  const def = ACTION_BY_ID.get(action);
  if (!def) return action;
  return def.label
    .replace(/^Deck A /, 'Deck 1 · ')
    .replace(/^Deck B /, 'Deck 2 · ')
    .replace('Browse encoder', 'Selector (browse knob)')
    .replace('Channel volume', 'channel fader')
    .replace(' · Filter', ' · COLOR knob');
}

/** Order the setup guide asks for controls: what you need for a mix first, extras last. */
export function setupOrder(): string[] {
  const all = [...ACTION_BY_ID.values()].filter((a) => controlFor(a.id));
  const rank = (a: (typeof all)[number]) => (a.group === 'mirror' ? 10 : a.priority);
  return all
    .map((a, i) => ({ a, i }))
    .sort((p, q) => rank(p.a) - rank(q.a) || p.i - q.i)
    .map(({ a }) => a.id);
}

// ------------------------------------------------------------------ guide: which control comes next

export interface GuideInput {
  live: 'A' | 'B';
  playing: Record<'A' | 'B', boolean>;
  loaded: Record<'A' | 'B', boolean>;
  looping: boolean;
  automation: boolean;
  /** The next track should be chosen now (the live one has played for a while). */
  chooseNext: boolean;
  /** The next track should come in now. Always true without a prepared set. */
  mixTime: boolean;
  /** The live track ends within seconds and nothing is loaded. */
  endsSoon: boolean;
  /** SYNC on the next deck would change its tempo. */
  needsSync: boolean;
  /** The other deck is what was just mixed out: it only needs to be stopped. */
  mixedOut: boolean;
  /** Smart crossfader is on: the bass takes care of itself. */
  smart: boolean;
  /** Low EQ per deck in dB. */
  low: Record<'A' | 'B', number>;
  gain: Record<'A' | 'B', number>;
  crossfader: number;
}

export interface GuideStep {
  controls: string[];
  text: string;
}

const LOW_CUT_DB = -15;

/** Translates the situation into one physical control at a time. Returns null when nothing needs to be touched. */
export function guideStep(g: GuideInput): GuideStep | null {
  if (g.automation) return null;
  const live = g.live;
  const next = live === 'A' ? 'B' : 'A';
  const n = (d: 'A' | 'B') => (d === 'A' ? 1 : 2);
  if (g.playing.A && g.playing.B) {
    if (g.mixedOut) return { controls: [`PLAY_${next}`], text: `Deck ${n(next)} is out of the mix. Stop it with PLAY/PAUSE` };
    if (g.gain[next] < 0.9) return { controls: [`VOLUME_${next}`], text: `Raise the CH${n(next)} fader` };
    const slide = `Slide the crossfader slowly over to deck ${n(next)}`;
    if (g.smart) return { controls: ['CROSSFADER'], text: `${slide}. The bass follows by itself` };
    // By hand: a blend with a bass swap, one hand movement at a time.
    if (g.low[next] > LOW_CUT_DB && g.low[live] > LOW_CUT_DB) return { controls: [`EQ_LOW_${next}`], text: `Turn LOW down on CH${n(next)} so the basslines do not clash` };
    const towards = next === 'B' ? g.crossfader : 1 - g.crossfader;
    if (towards < 0.45) return { controls: ['CROSSFADER'], text: 'Bring the crossfader to the middle' };
    if (g.low[live] > LOW_CUT_DB) return { controls: [`EQ_LOW_${live}`, `EQ_LOW_${next}`], text: `Bass swap: LOW down on CH${n(live)}, LOW up on CH${n(next)}` };
    if (g.low[next] < -1) return { controls: [`EQ_LOW_${next}`], text: `Bring LOW back to the middle on CH${n(next)}` };
    return { controls: ['CROSSFADER'], text: slide };
  }
  if (!g.playing[live]) {
    const ready = g.loaded[live] ? live : g.loaded[next] ? next : null;
    return ready ? { controls: [`PLAY_${ready}`], text: `Press PLAY/PAUSE on deck ${n(ready)}` } : { controls: [`LOAD_${live}`], text: `Press LOAD for deck ${n(live)} to load the blue track` };
  }
  if (!g.loaded[next]) {
    if (g.endsSoon && !g.looping) return { controls: [`PADMODE_BEATLOOP_${live}`, `HOTCUE4_${live}`], text: `Track ends soon: BEAT LOOP, then pad D (8 beats) on deck ${n(live)}` };
    return g.chooseNext ? { controls: [`LOAD_${next}`], text: `Press LOAD for deck ${n(next)}: the blue track fits well` } : null;
  }
  if (!g.mixTime) return null;
  if (g.needsSync) return { controls: [`SYNC_${next}`], text: `Press SYNC on deck ${n(next)} so both tracks run at the same speed` };
  return { controls: [`PLAY_${next}`], text: `Start deck ${n(next)}${g.smart ? '. EchoLive puts it on the beat' : ' on the first beat of a bar'}` };
}

// ------------------------------------------------------------------ practice drill

/** Controls worth knowing blind: used in every mix. */
export const DRILL_POOL: string[] = [
  ...['PLAY', 'CUE', 'LOOP_IN', 'LOOP_OUT', 'RELOOP', 'SYNC', 'TEMPO', 'VOLUME', 'EQ_HIGH', 'EQ_MID', 'EQ_LOW', 'FILTER', 'HEADPHONE_CUE', 'HOTCUE1', 'HOTCUE4', 'PADMODE_HOTCUE', 'PADMODE_BEATLOOP', 'LOAD'].flatMap((k) => [`${k}_A`, `${k}_B`]),
  'CROSSFADER',
  'BROWSE'
];

/** Picks `count` different controls. `random` returns 0..1. */
export function drillRound(count: number, random: () => number = Math.random, pool: string[] = DRILL_POOL): string[] {
  const rest = [...pool];
  const out: string[] = [];
  while (out.length < count && rest.length) out.push(rest.splice(Math.min(rest.length - 1, Math.floor(random() * rest.length)), 1)[0]);
  return out;
}
