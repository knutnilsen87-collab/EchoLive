import { useEffect, useMemo, useRef, useState } from 'react';
import { ACTION_BY_ID } from '@core/midi/actions';
import { classifyLearn } from '@core/midi/learn';
import { findConflicts, findMapping, isPress, upsertMapping, type HardwareProfile, type MidiMapping } from '@core/midi/mapping';
import type { ParsedMidi } from '@core/midi/parse';
import { dbToNorm, EQ_KILL_DB, EQ_MAX_DB, filterToNorm, normToDb, normToFilter, normToRate, rateToNorm, TRIM_MAX_DB, TRIM_MIN_DB } from '@core/midi/router';
import { controlFor, controlName, DRILL_POOL, drillRound, PAD_BEATS, setupOrder, SURFACE, SURFACE_H, SURFACE_W, type GuideStep, type SurfaceControl } from '@core/midi/xdjrx';
import { atCuePoint, engine, type DeckId, type EngineSnapshot } from '../audio/engine';
import { FavoriteButton } from '../components/FavoriteButton';
import { fmtTime } from '../components/ui';
import { useWaveform } from '../components/Waveform';
import { midi } from '../midi/manager';
import { focusList, getBrowseRows, noteBrowse, useHw, type CheatPad } from '../midi/hwStore';
import { isGlowing, noteUse, setHover, touchOf } from '../midi/touch';
import { jumpTo, manualKnob, moveCrossfader } from '../perform/helpers';
import { router } from '../midi/wire';
import { other, plannedOutStart, trackOf, usePerform } from '../perform/performStore';
import { usePads } from '../perform/pads';
import { errText, useStore } from '../store/store';
import { PadLabels } from './mirror/CueNames';
import { DeckList } from './mirror/DeckList';
import { Faceplate } from './mirror/Faceplate';
import { brushedMetal, DECK_COLOR, deckNo, LED } from './mirror/look';
import { MirrorControl } from './mirror/MirrorControl';
import { BetweenWaves, MixPads } from './mirror/MixPads';
import { OverviewWave } from './mirror/MirrorWave';
import { useScrub, WaveDeck } from './mirror/WaveDeck';

// On-screen XDJ-RX. Everything below the display strip sits where it sits on the hardware; only the
// display itself is drawn larger than life so it can be read from a distance.

const SCREEN_H = 280;
const CANVAS_H = SCREEN_H + SURFACE_H;
/** Room around the unit for its light edge, in screen pixels. */
const GLOW = 8;
/** Scale and width of the unit in a given space. The rest of the width is free for side panels. */
export function unitFit(width: number, height: number): { scale: number; width: number } {
  const scale = Math.max(0.3, Math.min((width - 2 * GLOW) / SURFACE_W, (height - 2 * GLOW) / CANVAS_H));
  return { scale, width: scale * SURFACE_W };
}

export type MirrorMode = 'play' | 'setup' | 'drill';

// ------------------------------------------------------------------ values of knobs and faders

function softwareValue(c: SurfaceControl, s: EngineSnapshot): number | null {
  const d = c.deck ? s.decks[c.deck] : null;
  if (c.id === 'CROSSFADER') return s.crossfader;
  if (c.id === 'HW_HP_LEVEL') return s.cue.level;
  if (!d) return null;
  switch (c.id.replace(/_[AB]$/, '')) {
    case 'VOLUME':
      return d.gain;
    case 'TRIM':
      return dbToNorm(d.trim, TRIM_MIN_DB, TRIM_MAX_DB);
    case 'EQ_HIGH':
      return dbToNorm(d.eq.high, EQ_KILL_DB, EQ_MAX_DB);
    case 'EQ_MID':
      return dbToNorm(d.eq.mid, EQ_KILL_DB, EQ_MAX_DB);
    case 'EQ_LOW':
      return dbToNorm(d.eq.low, EQ_KILL_DB, EQ_MAX_DB);
    case 'FILTER':
      return filterToNorm(d.filter);
    case 'TEMPO':
      return Math.max(0, Math.min(1, rateToNorm(d.rate)));
  }
  return null;
}

function applyValue(c: SurfaceControl, v: number): void {
  if (c.id === 'CROSSFADER') return moveCrossfader(v);
  if (c.id === 'HW_HP_LEVEL') return engine.setCueLevel(v);
  const d = c.deck;
  if (!d) return;
  switch (c.id.replace(/_[AB]$/, '')) {
    case 'VOLUME':
      return engine.setDeckGain(d, v);
    case 'TRIM':
      return engine.setTrim(d, normToDb(v, TRIM_MIN_DB, TRIM_MAX_DB));
    case 'EQ_HIGH':
      return engine.setEq(d, 'high', normToDb(v, EQ_KILL_DB, EQ_MAX_DB));
    case 'EQ_MID':
      return engine.setEq(d, 'mid', normToDb(v, EQ_KILL_DB, EQ_MAX_DB));
    case 'EQ_LOW':
      manualKnob(d, 'low');
      return engine.setEq(d, 'low', normToDb(v, EQ_KILL_DB, EQ_MAX_DB));
    case 'FILTER':
      manualKnob(d, 'filter');
      return engine.setFilter(d, normToFilter(v));
    case 'TEMPO':
      return engine.setRate(d, normToRate(v));
  }
}

function moveBrowse(delta: number): void {
  const { browseDeck, browseIndex } = useHw.getState();
  const len = getBrowseRows(browseDeck ?? 'A').length;
  useHw.setState({ browseIndex: Math.max(0, Math.min(Math.max(0, len - 1), browseIndex + delta)) });
}

// ------------------------------------------------------------------ setup guide (teach EchoLive every control)

interface Setup {
  target: string | null;
  done: number;
  total: number;
  /** The main controls are done; only lights-only extras remain. */
  extras: boolean;
  message: string;
  goTo(id: string): void;
  skip(): void;
  noMidi(): void;
}

const uid = () => crypto.randomUUID();
const isMapped = (p: HardwareProfile, id: string) => p.mappings.some((m) => m.action === id && m.layer === 'primary');

function useSetup(on: boolean): Setup {
  const profile = useHw((s) => s.profile);
  const order = useMemo(() => setupOrder(), []);
  const [picked, setPicked] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const target = picked ?? order.find((id) => !isMapped(profile, id) && !skipped.includes(id)) ?? null;

  const main = order.filter((id) => ACTION_BY_ID.get(id)!.group !== 'mirror');
  const extras = order.filter((id) => ACTION_BY_ID.get(id)!.group === 'mirror');
  const stage = target && ACTION_BY_ID.get(target)!.group === 'mirror' ? extras : main;

  const save = async (id: string, m: Omit<MidiMapping, 'id' | 'action' | 'layer' | 'deviceName' | 'createdAt'>) => {
    try {
      const hw = useHw.getState();
      await hw.saveProfile(upsertMapping(hw.profile, { id: uid(), action: id, layer: 'primary', deviceName: midi.controllerInputs[0]?.name ?? 'XDJ-RX', createdAt: new Date().toISOString(), ...m }));
      setPicked(null);
    } catch (e) {
      setMessage(errText(e));
    }
  };

  useEffect(() => {
    if (!on || !target) return;
    const shape = ACTION_BY_ID.get(target)!.shape;
    let buf: ParsedMidi[] = [];
    let timer: number | null = null;
    const finish = () => {
      const got = classifyLearn(buf, shape);
      buf = [];
      if (!got) return;
      const button = got.valueMode === 'button';
      const candidate: MidiMapping = { id: '__new', action: target, layer: 'primary', address: got.address, valueMode: got.valueMode, status: 'LEARNED', deviceName: '', createdAt: '' };
      const clash = findConflicts(useHw.getState().profile, candidate).find((c) => c.kind === 'same-control');
      if (clash) {
        // The unit sends the same message for a pad in every pad mode: nothing more to learn for this one.
        if (controlFor(clash.existing.action) === controlFor(target)) {
          setSkipped((s) => [...s, target]);
          setPicked(null);
        } else setMessage(`That was ${controlName(clash.existing.action)}, which is already set up. Try again.`);
        return;
      }
      if (shape === 'button' && !button) return setMessage('That looked like a knob or fader. Press the marked button.');
      if (shape !== 'button' && button) return setMessage('Move the marked control slowly through its whole range.');
      setMessage(`${controlName(target)} saved.`);
      void save(target, { address: got.address, valueMode: got.valueMode, ...(got.lsbNumber !== undefined ? { lsbNumber: got.lsbNumber } : {}), status: 'LEARNED' });
    };
    const sink = (msg: ParsedMidi) => {
      if (msg.channel === null) return;
      buf.push(msg);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(finish, shape === 'button' ? 450 : 800);
    };
    midi.learnSink = sink;
    return () => {
      if (timer) window.clearTimeout(timer);
      if (midi.learnSink === sink) midi.learnSink = null;
    };
  }, [on, target]);

  return {
    target: on ? target : null,
    done: stage.filter((id) => isMapped(profile, id)).length,
    total: stage.length,
    extras: stage === extras,
    message,
    goTo: (id) => {
      setMessage('');
      setPicked(id);
    },
    skip: () => {
      if (!target) return;
      setMessage('');
      setSkipped((s) => [...s, target]);
      setPicked(null);
    },
    noMidi: () => {
      if (target) void save(target, { address: null, valueMode: 'button', status: 'UNSUPPORTED', note: 'Marked by the user in the mirror setup: no MIDI message.' });
    }
  };
}

// ------------------------------------------------------------------ practice drill

const DRILL_LEN = 12;

interface Drill {
  target: string | null;
  reveal: boolean;
  index: number;
  firstTry: number;
  missed: string[];
  seconds: number;
  message: string;
  finished: boolean;
  answer(action: string): void;
  restart(): void;
}

function useDrill(on: boolean): Drill {
  const start = () => {
    const mapped = useHw.getState().profile.mappings;
    const pool = DRILL_POOL.filter((id) => mapped.some((m) => m.action === id && m.address));
    // With a mapped controller you practise on the hardware; without one, on the screen.
    return { list: drillRound(DRILL_LEN, Math.random, pool.length >= 6 ? pool : DRILL_POOL), i: 0, missed: [] as string[], wrongNow: false, message: '', t0: performance.now(), t1: 0 };
  };
  const [st, setSt] = useState(start);
  const quiet = useRef<{ id: string | null; t: number }>({ id: null, t: 0 });

  useEffect(() => {
    if (on) setSt(start());
  }, [on]);

  const answer = (action: string) => {
    const id = controlFor(action);
    const now = performance.now();
    // A fader keeps sending while it settles: ignore the control just answered until it has been still.
    const repeat = quiet.current.id === id && now - quiet.current.t < 700;
    quiet.current = { id, t: now };
    if (repeat) return;
    setSt((s) => {
      const want = s.list[s.i];
      if (!want) return s;
      if (id === controlFor(want)) {
        const last = s.i + 1 >= s.list.length;
        return { ...s, i: s.i + 1, wrongNow: false, message: 'Right.', t1: last ? now : 0 };
      }
      return { ...s, wrongNow: true, missed: s.wrongNow ? s.missed : [...s.missed, want], message: `That was ${controlName(action)}. The right one is marked.` };
    });
  };
  const answerRef = useRef(answer);
  answerRef.current = answer;

  useEffect(() => {
    if (!on) return;
    // While practising, the controller answers the drill and does not touch the music.
    const sink = (msg: ParsedMidi) => {
      const m = findMapping(useHw.getState().profile, msg, 'primary');
      if (!m) return;
      if (ACTION_BY_ID.get(m.action)?.shape === 'button' && !isPress(msg)) return;
      answerRef.current(m.action);
    };
    midi.learnSink = sink;
    return () => {
      if (midi.learnSink === sink) midi.learnSink = null;
    };
  }, [on]);

  const finished = st.i >= st.list.length;
  return {
    target: on && !finished ? st.list[st.i] : null,
    reveal: st.wrongNow,
    index: st.i,
    firstTry: st.i - st.missed.length + (st.wrongNow ? 1 : 0),
    missed: st.missed,
    seconds: finished ? (st.t1 - st.t0) / 1000 : 0,
    message: st.message,
    finished: on && finished,
    answer,
    restart: () => setSt(start())
  };
}

// ------------------------------------------------------------------ the display

/** The two playing tracks in parallel: deck 1 above deck 2, same time scale, one shared playhead. */
function WaveScreen({ snap, showEq, wide }: { snap: EngineSnapshot; showEq: boolean; wide: boolean }) {
  return (
    <div className="flex h-full flex-col justify-center px-4" data-testid="screen-waves">
      <DeckInfo id="A" snap={snap} wide={wide} />
      <div className="relative">
        <WaveDeck id="A" snap={snap} showEq={showEq} seconds={wide ? WAVE_SEC.wide : WAVE_SEC.narrow} />
        <span className="my-[3px] block h-px bg-white/25" />
        <WaveDeck id="B" snap={snap} showEq={showEq} seconds={wide ? WAVE_SEC.wide : WAVE_SEC.narrow} />
        <BetweenWaves snap={snap} />
      </div>
      <DeckInfo id="B" snap={snap} wide={wide} />
    </div>
  );
}

function DeckInfo({ id, snap, wide }: { id: DeckId; snap: EngineSnapshot; wide: boolean }) {
  const d = snap.decks[id];
  const t = trackOf(d.trackId);
  const live = usePerform((s) => s.liveDeck) === id && d.playing;
  const bpm = t?.bpm ? Math.round(t.bpm * d.rate * 10) : null;
  const atCue = d.loaded && (d.previewing || (!d.playing && atCuePoint(d)));
  const lamp = (text: string, on: boolean) => (
    <span className="rounded-[4px] border-2 px-2 py-[3px] text-[14px] font-semibold leading-none" style={on ? { color: LED.amber, borderColor: LED.amber, background: `${LED.amber}22` } : { color: '#A3ABB6', borderColor: '#596069' }}>
      {text}
    </span>
  );
  return (
    <div className="flex h-[46px] shrink-0 items-center gap-3">
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md text-[21px] font-semibold" style={{ color: DECK_COLOR[id], background: `${DECK_COLOR[id]}2b` }}>{deckNo(id)}</span>
      <span className={`truncate text-[26px] font-semibold ${wide ? 'w-[360px] shrink-0' : 'min-w-0 flex-1'} ${t ? 'text-white' : 'text-slate-300'}`} data-testid={`deck-${id}-title`}>
        {t ? t.title : 'Empty — load a track'}
      </span>
      {t && <FavoriteButton track={t} size={26} testId={`favorite-${id}`} />}
      {d.loading && <span className="text-[16px] text-slate-300">Loading…</span>}
      {d.error && <span className="max-w-[260px] truncate text-[16px] text-red-300">{d.error}</span>}
      {live && <span className="whitespace-nowrap text-[16px] font-semibold text-red-300">● ON AIR</span>}
      {wide && <DeckOverview id={id} snap={snap} />}
      {lamp('CUE', atCue)}
      {lamp('LOOP', !!d.loop)}
      <span className="w-[74px] shrink-0 text-right text-[17px] tabular-nums text-slate-200">{`${d.rate >= 1 ? '+' : '−'}${Math.abs((d.rate - 1) * 100).toFixed(2)}%`}</span>
      <span className="w-[92px] shrink-0 text-right font-semibold tabular-nums text-white">
        <span className="text-[31px]">{bpm ? Math.floor(bpm / 10) : '—'}</span>
        {bpm && <span className="text-[21px]">.{bpm % 10}</span>}
      </span>
    </div>
  );
}

/** Real seconds across the zoomed waveforms, the same for both decks so beats line up when the tempos do. */
const WAVE_SEC = { wide: 16, narrow: 7 };

/** The whole track with cue points and times. Click or drag to move further. */
function DeckOverview({ id, snap }: { id: DeckId; snap: EngineSnapshot }) {
  const d = snap.decks[id];
  const t = trackOf(d.trackId);
  const wf = useWaveform(d.trackId, t?.analysisState);
  const cues = usePads((s) => s.cues[id]);
  const version = usePerform((s) => s.version);
  const index = usePerform((s) => s.index);
  const item = version?.items[index];
  const start = item?.transition && t && item.trackId === t.id ? plannedOutStart(item, t) : null;
  const region = start !== null && item?.transition ? { start, end: start + item.transition.durationSec * (d.rate || 1) } : null;
  const left = Math.max(0, (d.duration - d.position) / (d.rate || 1));
  const scrub = useScrub(id, { target: (_from, _x0, x) => x * d.duration, onClick: (x) => jumpTo(id, Math.max(0, Math.min(1, x)) * d.duration) });
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 text-[22px] font-medium leading-none tabular-nums text-white">
      <span className="w-[54px] shrink-0 text-right" data-testid={`deck-${id}-pos`}>{fmtTime(d.position)}</span>
      <div {...scrub.handlers} data-testid={`overview-${id}`} className="flex min-w-0 flex-1 touch-none" title={d.loaded ? 'Click or drag to move to another part of the track' : undefined} style={{ cursor: d.loaded ? 'pointer' : 'default' }}>
        <OverviewWave data={d.trackId ? wf : null} position={scrub.ghost ?? d.position} duration={d.duration} cues={cues} region={region} loop={d.loop} height={42} />
      </div>
      <span className="w-[80px] shrink-0 text-right text-[26px] font-semibold" title="Time left">{d.loaded ? `−${fmtTime(left)}` : ''}</span>
    </div>
  );
}

/** Where there is no room beside the unit, its display holds the lists, as on the hardware. */
function ScreenList({ id, snap, suggested, point }: { id: DeckId; snap: EngineSnapshot; suggested: string | null; point: boolean }) {
  const active = useHw((s) => s.browseDeck === id);
  return (
    <div className="flex w-[480px] shrink-0 flex-col px-3 pb-2 pt-2 text-[19px] text-slate-200" style={{ background: 'linear-gradient(160deg, #1b2028, #0a0d13 60%)', boxShadow: active ? 'inset 0 0 0 3px #2f74ea' : 'none', borderRadius: id === 'A' ? '24px 0 0 0' : '0 24px 0 0' }}>
      <DeckList id={id} snap={snap} suggested={suggested} point={point} rowHeight={35} compact />
      <div className="mt-1 flex"><DeckOverview id={id} snap={snap} /></div>
    </div>
  );
}

function BigButton({ children, onClick, primary = false, testId }: { children: string; onClick: () => void; primary?: boolean; testId?: string }) {
  return (
    <button type="button" data-testid={testId} onClick={onClick} className={`rounded-xl px-5 py-2 text-[19px] font-semibold ${primary ? 'gold-metal text-[#1a1408]' : 'border border-white/25 bg-white/[0.06] text-white hover:bg-white/[0.12]'}`}>
      {children}
    </button>
  );
}

function SetupScreen({ s, exit }: { s: Setup; exit: () => void }) {
  const ready = midi.connected && (midi.controllerInputs.length > 0 || midi.listenAll);
  const shape = s.target ? ACTION_BY_ID.get(s.target)?.shape : null;
  const mode = s.target?.startsWith('BEATLOOP') ? 'With AUTO BEAT LOOP lit: ' : s.target?.startsWith('HOTCUE') ? 'With HOT CUE lit: ' : '';
  return (
    <div className="flex h-full flex-col justify-between p-4" data-testid="setup-screen">
      <div className="flex justify-between text-[18px] text-slate-300">
        <span>Set up your XDJ-RX</span>
        <span className="font-mono">{s.extras ? 'Extras, optional: ' : ''}{s.done} / {s.total}</span>
      </div>
      {s.target ? (
        <div>
          <div className="text-[30px] font-semibold leading-tight text-white" data-testid="setup-target">
            {mode}{shape === 'button' ? 'Press' : shape === 'relative' ? 'Turn' : 'Move'} {controlName(s.target)}
          </div>
          <div className="mt-1 text-[19px] text-slate-200" role="status">
            {!ready ? 'The XDJ-RX is not connected. Connect it over USB and press the MIDI button on it.' : s.message || 'Use the control marked in gold, on the mixer itself.'}
          </div>
        </div>
      ) : (
        <div className="text-[28px] font-semibold text-white">All controls are done.</div>
      )}
      <div className="flex gap-2.5">
        {s.target && <BigButton onClick={s.skip} testId="setup-skip">Skip</BigButton>}
        {s.target && <BigButton onClick={s.noMidi}>Nothing happens</BigButton>}
        <span className="flex-1" />
        <BigButton primary onClick={exit}>Finish</BigButton>
      </div>
    </div>
  );
}

function DrillScreen({ d, exit }: { d: Drill; exit: () => void }) {
  return (
    <div className="flex h-full flex-col justify-between p-4" data-testid="drill-screen">
      <div className="flex justify-between text-[18px] text-slate-300">
        <span>Practice: find the control</span>
        <span className="font-mono">{Math.min(d.index + 1, DRILL_LEN)} / {DRILL_LEN}</span>
      </div>
      {d.finished ? (
        <div>
          <div className="text-[30px] font-semibold text-white" data-testid="drill-result">{DRILL_LEN - d.missed.length} of {DRILL_LEN} right on the first try, {Math.round(d.seconds)} s</div>
          <div className="mt-1 line-clamp-2 text-[19px] text-slate-200">{d.missed.length ? `Practise more: ${d.missed.map(controlName).join(', ')}` : 'No misses.'}</div>
        </div>
      ) : (
        <div>
          <div className="text-[34px] font-semibold leading-tight text-white" data-testid="drill-target">{d.target ? controlName(d.target) : ''}</div>
          <div className={`mt-1 text-[19px] ${d.reveal ? 'text-amber-200' : 'text-slate-200'}`} role="status">{d.message || 'Touch it on the mixer, or click it here.'}</div>
        </div>
      )}
      <div className="flex gap-2.5">
        {d.finished && <BigButton primary onClick={d.restart}>Again</BigButton>}
        <span className="flex-1" />
        <BigButton onClick={exit}>Stop</BigButton>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the unit

interface MirrorProps {
  snap: EngineSnapshot;
  guide: GuideStep | null;
  /** The DJ knows the routine: keep the marks, stop dimming everything else. */
  quiet: boolean;
  /** Help level GUIDE or ASSIST. */
  helping: boolean;
  suggested: string | null;
  /** The track lists are beside the unit, so the waveforms get the whole display. */
  wide: boolean;
  bassSwap: CheatPad;
  mode: MirrorMode;
  setMode: (m: MirrorMode) => void;
  beforePlay: () => Promise<void>;
}

export function XdjRxMirror({ snap, guide, quiet, helping, suggested, wide, bassSwap, mode, setMode, beforePlay }: MirrorProps) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  const pads = usePads();
  const setup = useSetup(mode === 'setup');
  const drill = useDrill(mode === 'drill');
  const mappings = useHw((s) => s.profile.mappings);
  const previous = useRef(new Map<string, { v: number; t: number }>());
  useEffect(() => () => setHover(null), []);

  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const fit = () => setScale(unitFit(el.clientWidth, el.clientHeight).scale);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const trackA = snap.decks.A.trackId;
  const trackB = snap.decks.B.trackId;
  useEffect(() => void usePads.getState().refresh('A'), [trackA]);
  useEffect(() => void usePads.getState().refresh('B'), [trackB]);

  // The selector works in the list of the deck that needs a track. BROWSE or a click on a list changes it.
  const live = usePerform((s) => s.liveDeck);
  const { A, B } = snap.decks;
  const needs: DeckId | null = snap.decks[live].playing && !snap.decks[live].previewing ? other(live) : !A.loaded && !A.loading ? 'A' : !B.loaded && !B.loading ? 'B' : null;
  useEffect(() => focusList(needs ?? useHw.getState().browseDeck ?? 'A'), [needs]);
  useEffect(() => () => useHw.setState({ browseDeck: null }), []);
  const swapList = () => focusList(other(useHw.getState().browseDeck ?? 'B'));
  const browseTouch = touchOf('HW_BROWSE')?.t ?? 0;
  const seenBrowse = useRef(browseTouch);
  useEffect(() => {
    if (browseTouch === seenBrowse.current) return;
    seenBrowse.current = browseTouch;
    if (mode === 'play') swapList();
  }, [browseTouch, mode]);

  const press = (c: SurfaceControl) => {
    if (mode === 'setup') return setup.goTo(c.id);
    if (mode === 'drill') return drill.answer(c.id);
    noteUse(c.id);
    if (c.id === 'HW_BROWSE') return swapList();
    const run = () => {
      const note = router.press(c.id);
      if (note) useStore.getState().toast('info', `${controlName(c.id)}: ${note}`);
    };
    if (c.id.startsWith('PLAY_')) void beforePlay().then(run);
    else run();
  };

  const lit = (c: SurfaceControl): boolean => {
    const d = c.deck ? snap.decks[c.deck] : null;
    if (c.id === 'HW_BROWSE') return true;
    if (c.id === 'HW_FX_FILTER') return true; // COLOR always runs the filter in EchoLive
    if (!d || !c.deck) return false;
    const m = pads.mode[c.deck];
    const key = c.id.replace(/_[AB]$/, '');
    if (key.startsWith('HOTCUE')) {
      const slot = Number(key.slice(6)) - 1;
      if (m === 'HOT_CUE') return pads.cues[c.deck].some((x) => x.kind === 'hot' && x.slot === slot);
      const bpm = trackOf(d.trackId)?.bpm;
      return !!d.loop && !!bpm && Math.abs(d.loop.end - d.loop.start - (PAD_BEATS[slot] * 60) / bpm) < 0.01;
    }
    switch (key) {
      case 'PLAY':
        return d.playing;
      case 'CUE':
        return d.loaded && (d.previewing || (!d.playing && atCuePoint(d)));
      case 'LOOP_IN':
      case 'LOOP_OUT':
      case 'RELOOP':
        return !!d.loop;
      case 'JOG':
        return d.loaded;
      case 'PADMODE_HOTCUE':
        return m === 'HOT_CUE';
      case 'PADMODE_BEATLOOP':
        return m === 'BEAT_LOOP';
      case 'HEADPHONE_CUE':
        return d.pfl;
      case 'LOAD':
        return !d.playing && !(mode === 'play' && !quiet && guide); // one light at a time while guiding
    }
    return false;
  };

  const marked = new Set(
    (mode === 'setup' ? (setup.target ? [setup.target] : []) : mode === 'drill' ? (drill.reveal && drill.target ? [drill.target] : []) : (guide?.controls ?? [])).map((a) => controlFor(a) ?? a)
  );
  const suggestedDeck = trackOf(snap.decks[live].trackId) ? other(live) : live;
  const loading = !!guide?.controls.some((c) => c.startsWith('LOAD_'));
  const now = performance.now();
  // During an automatic transition the controls it is moving light up, so the DJ can see how it is done.
  const auto = snap.automation?.kind === 'transition' && snap.automationProgress > 0 ? snap.automation : null;
  const automated = (c: SurfaceControl): boolean => {
    if (!auto) return false;
    if (c.id === 'CROSSFADER') return true;
    if (!c.id.startsWith('EQ_LOW') && !c.id.startsWith('FILTER')) return false;
    const v = softwareValue(c, snap);
    const before = previous.current.get(c.id);
    if (v !== null && before?.v !== v) previous.current.set(c.id, { v, t: before ? now : -Infinity });
    return now - (previous.current.get(c.id)?.t ?? -Infinity) < 500;
  };

  return (
    <div ref={outer} className="relative min-h-0 flex-1 overflow-hidden rounded-[18px]" data-testid="xdjrx-mirror" style={{ background: 'radial-gradient(ellipse at 0 60%, rgba(28,84,140,.45), transparent 45%), radial-gradient(ellipse at 100% 40%, rgba(28,84,140,.45), transparent 45%)' }}>
      <div
        className="absolute left-1/2 origin-top-left overflow-hidden rounded-[24px]"
        style={{
          top: GLOW,
          width: SURFACE_W,
          height: CANVAS_H,
          transform: `scale(${scale}) translateX(-50%)`,
          background: `${brushedMetal()}, radial-gradient(ellipse at 18% 30%, rgba(150,162,176,.26), transparent 42%), radial-gradient(ellipse at 82% 30%, rgba(150,162,176,.2), transparent 42%), linear-gradient(180deg, #2c3035, #17191c 65%, #101214)`,
          boxShadow: '0 0 0 2px #05070a, 0 0 0 4px #5a6672, 0 0 26px 4px rgba(52,150,220,.35)'
        }}
      >
        <div className="absolute inset-x-0 top-0 flex bg-[#050608]" style={{ height: SCREEN_H, boxShadow: '0 3px 0 #000, 0 4px 0 rgba(255,255,255,.12)' }}>
          {!wide && <ScreenList id="A" snap={snap} suggested={suggestedDeck === 'A' ? suggested : null} point={loading} />}
          <div className={`min-w-0 flex-1 overflow-hidden bg-[#05070b] ${wide ? '' : 'border-l-2 border-[#3a434e]'}`}>
            {mode === 'play' && <WaveScreen snap={snap} showEq={helping} wide={wide} />}
            {mode === 'setup' && <SetupScreen s={setup} exit={() => setMode('play')} />}
            {mode === 'drill' && <DrillScreen d={drill} exit={() => setMode('play')} />}
          </div>
          {mode === 'play' && (
            <div className={`shrink-0 border-x-2 border-[#3a434e] bg-[#0a0d13] ${wide ? 'w-[310px] border-r-0' : 'w-[300px]'}`}>
              <MixPads snap={snap} bassSwap={bassSwap} />
            </div>
          )}
          {!wide && <ScreenList id="B" snap={snap} suggested={suggestedDeck === 'B' ? suggested : null} point={loading} />}
        </div>
        <div className="absolute left-0 w-full" style={{ top: SCREEN_H, height: SURFACE_H }}>
          <Faceplate />
          <LevelMeters snap={snap} />
          {SURFACE.map((c) => {
            const def = ACTION_BY_ID.get(c.id)!;
            const isButton = def.shape === 'button';
            const d = c.deck ? snap.decks[c.deck] : null;
            const jog = c.kind === 'jog';
            const special = mode !== 'play';
            const slot = c.kind === 'pad' ? Number(c.id.charAt(6)) - 1 : 0;
            return (
              <MirrorControl
                key={c.id}
                c={c}
                value={isButton || jog ? null : softwareValue(c, snap)}
                physical={touchOf(c.id)?.value ?? null}
                lit={mode === 'drill' ? false : lit(c)}
                glow={isGlowing(c.id, now) || automated(c)}
                next={mode !== 'play' && marked.has(c.id)}
                pulse={mode === 'play' && marked.has(c.id)}
                calm={mode === 'play' && !quiet && marked.size > 0 && !marked.has(c.id)}
                dimmed={mode === 'setup' && !mappings.some((m) => m.action === c.id) && !marked.has(c.id)}
                onHover={setHover}
                face={c.kind === 'pad' && c.deck ? (!special && pads.mode[c.deck] === 'BEAT_LOOP' ? String(PAD_BEATS[slot]) : 'ABCD'[slot]) : undefined}
                angle={jog && d ? ((d.position / 1.8) * 360) % 360 : 0}
                onPress={isButton || special ? () => press(c) : undefined}
                onRelease={isButton && !special ? () => router.release(c.id) : undefined}
                onValue={isButton || jog || special ? undefined : (v) => {
                        noteUse(c.id);
                        applyValue(c, v);
                      }}
                onStep={
                  special
                    ? undefined
                    : c.kind === 'encoder'
                      ? (n) => {
                          noteBrowse();
                          noteUse(c.id);
                          moveBrowse(n);
                        }
                      : jog && c.deck
                        ? (n) => {
                            const s = engine.snapshot().decks[c.deck!];
                            if (s.loaded && !s.playing) engine.seek(c.deck!, Math.max(0, s.position + n * 0.05));
                          }
                        : undefined
                }
              />
            );
          })}
          {(['A', 'B'] as DeckId[]).map((d) => (
            <PadLabels key={d} deck={d} beat={pads.mode[d] === 'BEAT_LOOP'} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** The scale printed on the unit. OVER is drawn at digital full scale, so +9 is 3 dB below clipping. */
const METER_DB = [-24, -15, -9, -6, -3, -1, 0, 1, 3, 5, 9, 12];

function LevelMeters({ snap }: { snap: EngineSnapshot }) {
  const column = (level: number, w: number) => {
    const db = level > 0 ? 20 * Math.log10(level) + 12 : -100;
    return (
      <span className="flex flex-col-reverse gap-[4px]" style={{ width: w }}>
        {METER_DB.map((at) => {
          const color = at > 9 ? '#FF4338' : at > 0 ? '#FFA92B' : '#3EE65C';
          return <span key={at} className="h-[15px] rounded-[1.5px]" style={{ background: db >= at ? color : `${color}26`, boxShadow: db >= at ? `0 0 5px ${color}` : 'none' }} />;
        })}
      </span>
    );
  };
  const scale = (
    <span className="flex flex-col-reverse gap-[4px] text-[10.5px] font-semibold tabular-nums text-[#DDE2E8]">
      {METER_DB.map((at) => (
        <span key={at} className="flex h-[15px] w-[24px] items-center justify-center">{at > 9 ? 'OV' : at < 0 ? `−${-at}` : at}</span>
      ))}
    </span>
  );
  return (
    <div aria-hidden className="absolute rounded-[6px] px-[5px] pt-[6px]" style={{ left: 957, top: 366, width: 110, height: 266, background: 'linear-gradient(180deg, #24272b, #0b0c0e 12%)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.16), 0 4px 12px rgba(0,0,0,.6)' }}>
      <div className="mb-[5px] flex justify-between text-[11px] font-semibold leading-none text-[#EEF1F5]">
        <span>CH1</span>
        <span>MASTER</span>
        <span>CH2</span>
      </div>
      <div className="flex justify-between px-[3px]">
        {column(snap.decks.A.level, 7)}
        {scale}
        <span className="flex gap-[3px]">
          {column(snap.masterLevel, 7)}
          {column(snap.masterLevel, 7)}
        </span>
        {scale}
        {column(snap.decks.B.level, 7)}
      </div>
      <div className="mt-[5px] text-center text-[11px] font-semibold leading-none text-[#EEF1F5]">LEVEL dB</div>
    </div>
  );
}
