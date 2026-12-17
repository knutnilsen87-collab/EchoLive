import { useEffect, useMemo, useRef, useState } from 'react';
import { Eject, Hand, ListMusic, Mic, Pause, Play, Repeat, Sparkles } from 'lucide-react';
import { engine, type DeckId, type DeckSnapshot, type EngineSnapshot } from '../audio/engine';
import { api, errText, useStore } from '../store/store';
import { useEngine, useInterval } from '../hooks/hooks';
import { Btn, CheatPadButton, fmtBpm, fmtTime, LedVuMeter, RotaryKnob, SourceBadge, type PadState } from '../components/ui';
import { useWaveform, Waveform } from '../components/Waveform';
import { IMPLEMENTATION } from '../perform/functions';
import { itemEnd, nextBarCtx, other, plannedOutStart, trackOf, usePerform, type Direction, type NextBestOption } from '../perform/performStore';
import { publishBrowseRows, publishCheatDeck, useHw } from '../midi/hwStore';
import { camelotRelation, tempoRelation } from '@core/autoset/harmony';
import { searchTracks } from '../App';
import type { Track } from '@shared/types';

// ------------------------------------------------------------------ helpers

const eqToDb = (v: number) => (v < 0 ? v * 26 : v * 6);
const dbToEq = (db: number) => (db < 0 ? db / 26 : db / 6);

async function ensureSession() {
  const p = usePerform.getState();
  if (!p.sessionId) {
    const id = await api.startSession(null, useStore.getState().assist);
    usePerform.getState().set('sessionId', id);
    p.logLine('Manual session started (no prepared set open).', 'info', { type: 'session_started' });
  }
}

function deckTrack(snap: EngineSnapshot, d: DeckId): Track | undefined {
  return trackOf(snap.decks[d].trackId);
}

function remaining(d: DeckSnapshot): number {
  return Math.max(0, (d.duration - d.position) / (d.rate || 1));
}

// ------------------------------------------------------------------ Assist runner + live deck tracking

function useLiveLogic(snap: EngineSnapshot) {
  const scheduledFor = useRef<number | null>(null);
  const preloadFor = useRef<number | null>(null);
  const lastAutomation = useRef<number | null>(null);

  useInterval(() => {
    const p = usePerform.getState();
    const s = engine.snapshot();
    const live = s.decks[p.liveDeck];
    const o = s.decks[other(p.liveDeck)];

    // Transition finished -> the other deck is now live.
    if (lastAutomation.current !== null && !s.automation) {
      lastAutomation.current = null;
    }
    if (s.automation) lastAutomation.current = s.automation.id;

    const audible = (d: DeckSnapshot, id: DeckId) => d.playing && engine.deckAudible(id);
    if (!s.automation && !audible(live, p.liveDeck) && audible(o, other(p.liveDeck))) {
      const newLive = other(p.liveDeck);
      let index = p.index;
      if (p.version) {
        const i = p.version.items.findIndex((it, k) => k >= p.index && it.trackId === o.trackId);
        if (i >= 0) index = i;
      }
      usePerform.setState({ liveDeck: newLive, index, buyTime: null });
      scheduledFor.current = null;
      p.logLine(`Deck ${newLive} is now on air: "${trackOf(o.trackId)?.title ?? ''}"`, 'info', { type: 'on_air', payload: { deck: newLive, trackId: o.trackId, index } });
    }

    // BUY TIME finished?
    if (p.buyTime && !live.loop) usePerform.setState({ buyTime: null });

    // Assist: only when explicitly armed, only with a saved set, never starts playback by itself.
    if (!p.assistArmed || !p.version || s.automation || !live.playing) return;
    const item = p.version.items[p.index];
    const next = p.version.items[p.index + 1];
    if (!item || !next) return;
    const tOut = trackOf(live.trackId);
    if (live.trackId !== item.trackId) return; // DJ deviated; Assist waits for the DJ
    if (o.trackId !== next.trackId && !audible(o, other(p.liveDeck)) && preloadFor.current !== p.index) {
      preloadFor.current = p.index;
      void p.loadToDeck(other(p.liveDeck), next.trackId, true);
      return;
    }
    if (o.trackId !== next.trackId || !o.loaded || live.loop) return;
    const outStart = plannedOutStart(item, tOut);
    const lead = (outStart - live.position) / live.rate;
    if (scheduledFor.current === p.index) return;
    if (lead <= 1.5 && lead > 0.05) {
      scheduledFor.current = p.index;
      void p.runPlannedTransition('ASSIST', engine.ctx!.currentTime + lead);
    } else if (lead <= 0.05 && live.position < itemEnd(item, tOut) - 2) {
      scheduledFor.current = p.index;
      void p.runPlannedTransition('ASSIST (late)', nextBarCtx(p.liveDeck));
    }
  }, 100);
  void snap;
}

// ------------------------------------------------------------------ cheat deck logic

interface PadDef {
  id: string;
  title: string;
  subtitle: string;
  cat: string;
  state: PadState;
  progress?: number;
  activeMeta?: string;
  reason?: string;
  run?: () => void;
  dbl?: () => void;
}

function useCheatDeck(snap: EngineSnapshot) {
  const p = usePerform();
  const assist = useStore((s) => s.assist);
  const tracks = useStore((s) => s.tracks);
  const live = snap.decks[p.liveDeck];
  const o = snap.decks[other(p.liveDeck)];
  const tLive = deckTrack(snap, p.liveDeck);
  const tOther = deckTrack(snap, other(p.liveDeck));
  const hasGrid = !!tLive?.bpm && tLive.firstBeatSec !== null;
  const auto = snap.automation;
  const remLive = remaining(live);
  const item = p.version?.items[p.index];
  const nextItem = p.version?.items[p.index + 1];
  const outStart = item && tLive && live.trackId === item.trackId ? plannedOutStart(item, tLive) : null;
  const handsFree = live.playing ? (outStart !== null && o.loaded ? Math.max(0, (outStart - live.position) / live.rate) : remLive) : 0;
  const toast = useStore.getState().toast;

  const needAudio = !snap.ready ? 'Enable audio first' : '';
  const needLive = !live.playing ? 'Nothing is playing on the live deck' : '';

  const doNextBest = async () => {
    if (!tLive) return toast('warning', 'Load and play a track first.');
    const played = new Set(p.version ? p.version.items.slice(0, p.index + 1).map((i) => i.trackId) : []);
    played.add(tLive.id);
    if (tOther) played.add(tOther.id);
    try {
      let opts: NextBestOption[] = await api.nextBest(tLive.id, [...played]);
      if (p.direction === 'GO_DEEPER') {
        const deeper = deeperOption(tLive, tracks, played);
        if (deeper) opts = [deeper, ...opts.filter((x) => x.id !== deeper.id)];
      } else if (p.direction === 'MORE_ENERGY') opts = [...opts].sort((a) => (a.kind === 'LIFT' ? -1 : 1));
      else if (p.direction === 'KEEP_HERE') opts = [...opts].sort((a) => (a.kind === 'SAFE' ? -1 : 1));
      usePerform.setState({ nextBest: opts });
      p.logLine(`NEXT BEST: ${opts.map((x) => `${x.kind} "${trackOf(x.id)?.title}"`).join(' · ') || 'no compatible tracks found'}`, 'action', { type: 'next_best', payload: { options: opts } });
    } catch (e) {
      toast('error', errText(e));
    }
  };

  const doBuyTime = (bars: 16 | 32) => {
    if (p.buyTime) {
      if (bars === 32) {
        engine.extendLoop(p.liveDeck, 4);
        usePerform.setState({ buyTime: { ...p.buyTime, bars: p.buyTime.bars + 16 } });
        p.logLine('BUY TIME: +16 bars', 'action', { type: 'cheat', payload: { id: 'BUY_TIME', extend: 16 } });
      } else {
        engine.requestLoopExit(p.liveDeck);
        p.logLine('BUY TIME: leaving at the end of this loop pass', 'action', { type: 'cheat', payload: { id: 'BUY_TIME', exit: true } });
      }
      return;
    }
    const r = engine.startGridLoop(p.liveDeck, tLive!.bpm!, tLive!.firstBeatSec!, 4, bars / 4);
    if (!r) return toast('warning', 'BUY TIME needs a playing track with room for a 4-bar loop.');
    usePerform.setState({ buyTime: { deck: p.liveDeck, bars, startedAt: Date.now() } });
    p.logLine(`BUY TIME: +${bars} bars (4-bar loop ×${bars / 4}) on deck ${p.liveDeck}, ≈${Math.round((bars * 4 * 60) / tLive!.bpm!)} s`, 'action', {
      type: 'cheat',
      payload: { id: 'BUY_TIME', bars, loopStart: r.start, loopEnd: r.end }
    });
  };

  const buyProgress = p.buyTime && live.loop?.passesLeft ? engine.loopPassesDone(p.liveDeck) / live.loop.passesLeft : 0;

  const pads: Record<string, PadDef> = {
    SAVE_ME: {
      id: 'SAVE_ME',
      title: 'SAVE ME',
      subtitle: 'Loop safe groove + cue SAFE',
      cat: 'SAFETY',
      state: needAudio || needLive ? 'UNAVAILABLE' : p.buyTime ? 'ACTIVE' : 'AVAILABLE',
      reason: needAudio || needLive,
      progress: buyProgress,
      run: () => {
        if (hasGrid && !p.buyTime) {
          const r = engine.startGridLoop(p.liveDeck, tLive!.bpm!, tLive!.firstBeatSec!, 4, 8);
          if (r) usePerform.setState({ buyTime: { deck: p.liveDeck, bars: 32, startedAt: Date.now() } });
        }
        p.logLine(`SAVE ME: ${hasGrid ? '4-bar safety loop ×8' : 'no beatgrid — no loop'}; finding a SAFE next track`, 'action', { type: 'cheat', payload: { id: 'SAVE_ME', loop: hasGrid } });
        void (async () => {
          await doNextBest();
          const safe = usePerform.getState().nextBest?.find((x) => x.kind === 'SAFE');
          if (safe && !engine.deckAudible(other(p.liveDeck))) await p.loadToDeck(other(p.liveDeck), safe.id);
        })();
      }
    },
    BUY_TIME: {
      id: 'BUY_TIME',
      title: 'BUY TIME',
      subtitle: p.buyTime ? 'Tap: exit at loop end · 2×: +16' : 'Tap +16 bars · 2× +32',
      cat: 'SAFETY',
      state: needAudio || needLive ? 'UNAVAILABLE' : !hasGrid ? 'UNAVAILABLE' : p.buyTime ? 'ACTIVE' : remLive < 25 && !o.loaded && assist !== 'MANUAL' ? 'SUGGESTED' : 'AVAILABLE',
      reason: needAudio || needLive || (!hasGrid ? 'Needs BPM and beatgrid for this track (analyse it first)' : ''),
      progress: buyProgress,
      activeMeta: p.buyTime ? `+${p.buyTime.bars} bars · ${live.loop?.exitPending ? 'exiting' : 'looping'}` : '',
      run: () => doBuyTime(16),
      dbl: () => doBuyTime(32)
    },
    MIX_NOW: {
      id: 'MIX_NOW',
      title: 'MIX NOW',
      subtitle: tOther ? `→ ${tOther.title}` : 'Load the next track first',
      cat: 'MIXING',
      state: needAudio || needLive ? 'UNAVAILABLE' : !o.loaded ? 'UNAVAILABLE' : auto?.kind === 'transition' ? 'ACTIVE' : handsFree < 20 && assist !== 'MANUAL' ? 'SUGGESTED' : 'AVAILABLE',
      reason: needAudio || needLive || (!o.loaded ? `Load a track on deck ${other(p.liveDeck)} first` : ''),
      progress: snap.automationProgress,
      activeMeta: auto ? auto.label : '',
      run: () => void p.runPlannedTransition('MIX NOW', nextBarCtx(p.liveDeck))
    },
    NEXT_BEST: {
      id: 'NEXT_BEST',
      title: 'NEXT BEST',
      subtitle: p.nextBest ? p.nextBest.map((x) => x.kind).join(' · ') : 'SAFE · LIFT · WILD',
      cat: 'MIXING',
      state: !tLive ? 'UNAVAILABLE' : !o.loaded && remLive < 90 && live.playing && assist !== 'MANUAL' && !nextItem ? 'SUGGESTED' : 'AVAILABLE',
      reason: !tLive ? 'Load a track first' : '',
      run: () => void doNextBest()
    },
    PERFECT_BLEND: {
      id: 'PERFECT_BLEND',
      title: 'PERFECT BLEND',
      subtitle: tLive?.bpm ? '16-bar blend + bass swap' : 'Needs tempo',
      cat: 'MIXING',
      state: needAudio || needLive || !o.loaded || !tLive?.bpm ? 'UNAVAILABLE' : 'AVAILABLE',
      reason: needAudio || needLive || (!o.loaded ? 'Load the next track first' : !tLive?.bpm ? 'Tempo unknown for the live track' : ''),
      run: () => void p.runPlannedTransition('PERFECT BLEND', nextBarCtx(p.liveDeck), { template: 'smooth_blend', bars: 16, bassSwapAt: 0.5 })
    },
    BASS_SWAP: {
      id: 'BASS_SWAP',
      title: 'BASS SWAP',
      subtitle: 'Swap lows on the beat',
      cat: 'MIXING',
      state: needAudio || !live.playing || !o.playing || auto ? 'UNAVAILABLE' : 'AVAILABLE',
      reason: needAudio || (auto ? 'Automation owns the EQ now' : 'Both decks must be playing'),
      run: () => {
        const beat = tLive?.bpm ? 60 / tLive.bpm : 0.5;
        engine.bassSwap(p.liveDeck, other(p.liveDeck), beat);
        p.logLine(`BASS SWAP deck ${p.liveDeck} → ${other(p.liveDeck)}`, 'action', { type: 'cheat', payload: { id: 'BASS_SWAP' } });
      }
    },
    CLEAN_EXIT: {
      id: 'CLEAN_EXIT',
      title: 'CLEAN EXIT',
      subtitle: o.loaded ? 'Short blend out' : 'Filter fade-out 8 s',
      cat: 'SAFETY',
      state: needAudio || needLive ? 'UNAVAILABLE' : auto?.kind === 'fade_out' ? 'ACTIVE' : auto ? 'UNAVAILABLE' : 'AVAILABLE',
      reason: needAudio || needLive || 'Another automation is running',
      progress: snap.automationProgress,
      run: () => {
        if (o.loaded) void p.runPlannedTransition('CLEAN EXIT', nextBarCtx(p.liveDeck), { template: 'short_blend', bars: tLive?.bpm ? 8 : undefined, durationSec: 8 });
        else {
          try {
            engine.fadeOut(p.liveDeck, 8);
            p.logLine(`CLEAN EXIT: filtered fade-out of deck ${p.liveDeck}`, 'action', { type: 'cheat', payload: { id: 'CLEAN_EXIT' } });
          } catch (e) {
            toast('error', errText(e));
          }
        }
      }
    },
    LONG_MIX: {
      id: 'LONG_MIX',
      title: 'LONG MIX',
      subtitle: '32-bar blend',
      cat: 'MIXING',
      state: needAudio || needLive || !o.loaded || !tLive?.bpm ? 'UNAVAILABLE' : 'AVAILABLE',
      reason: needAudio || needLive || (!o.loaded ? 'Load the next track first' : 'Tempo unknown for the live track'),
      run: () => void p.runPlannedTransition('LONG MIX', nextBarCtx(p.liveDeck), { template: 'smooth_blend', bars: 32, bassSwapAt: 0.5 })
    },
    MIC_MOMENT: {
      id: 'MIC_MOMENT',
      title: 'MIC MOMENT',
      subtitle: 'Music −8 dB',
      cat: 'SHOW',
      state: needAudio ? 'UNAVAILABLE' : snap.micDuck ? 'ACTIVE' : 'AVAILABLE',
      reason: needAudio,
      progress: 1,
      activeMeta: 'Music ducked −8 dB',
      run: () => {
        engine.setMicDuck(!snap.micDuck);
        p.logLine(snap.micDuck ? 'MIC MOMENT off' : 'MIC MOMENT: music ducked −8 dB', 'action', { type: 'cheat', payload: { id: 'MIC_MOMENT', on: !snap.micDuck } });
      }
    },
    SHOWTIME: {
      id: 'SHOWTIME',
      title: 'SHOWTIME',
      subtitle: live.playing ? `Hands-free ${fmtTime(handsFree)}` : 'Nothing playing',
      cat: 'SHOW',
      state: !live.playing ? 'UNAVAILABLE' : p.showtimeUntil && p.showtimeUntil > Date.now() ? 'ACTIVE' : handsFree > 45 && assist !== 'MANUAL' ? 'SUGGESTED' : 'AVAILABLE',
      reason: 'Nothing is playing',
      progress: p.showtimeUntil ? Math.max(0, (p.showtimeUntil - Date.now()) / Math.max(1, handsFree * 1000)) : 0,
      activeMeta: `Free for ${fmtTime(handsFree)}`,
      run: () => {
        const on = !(p.showtimeUntil && p.showtimeUntil > Date.now());
        usePerform.setState({ showtimeUntil: on ? Date.now() + handsFree * 1000 : null });
        p.logLine(on ? `SHOWTIME: ${fmtTime(handsFree)} until the next needed action${p.assistArmed ? ' (Assist armed)' : ''}` : 'SHOWTIME ended', 'action', { type: 'cheat', payload: { id: 'SHOWTIME', handsFreeSec: handsFree } });
      }
    },
    FINISH_ON_TIME: {
      id: 'FINISH_ON_TIME',
      title: 'FINISH ON TIME',
      subtitle: projectedEndText(snap),
      cat: 'AUTOPILOT',
      state: !p.version ? 'UNAVAILABLE' : 'AVAILABLE',
      reason: 'Open a prepared set first',
      run: () => p.logLine(`FINISH ON TIME: ${projectedEndText(snap)}`, 'info', { type: 'cheat', payload: { id: 'FINISH_ON_TIME' } })
    }
  };

  const direction = (id: Direction, title: string, sub: string): PadDef => ({
    id,
    title,
    subtitle: sub,
    cat: 'ENERGY',
    state: p.direction === id ? 'ACTIVE' : 'AVAILABLE',
    progress: 1,
    activeMeta: 'Biasing NEXT BEST',
    run: () => {
      const d = p.direction === id ? 'NONE' : id;
      usePerform.setState({ direction: d, nextBest: null });
      p.logLine(d === 'NONE' ? 'Direction cleared' : `Direction: ${title}`, 'action', { type: 'direction', payload: { direction: d } });
    }
  });
  pads.MORE_ENERGY = direction('MORE_ENERGY', 'MORE ENERGY', 'Prefer LIFT');
  pads.GO_DEEPER = direction('GO_DEEPER', 'GO DEEPER', 'Prefer lower energy');
  pads.KEEP_HERE = direction('KEEP_HERE', 'KEEP THEM HERE', 'Prefer SAFE');

  const unavailable = (id: string, title: string, cat: string): PadDef => ({ id, title, subtitle: '', cat, state: 'UNAVAILABLE', reason: IMPLEMENTATION[id].note });
  pads.MAGIC_LOOP = unavailable('MAGIC_LOOP', 'MAGIC LOOP', 'CREATIVE');
  pads.VOCAL_STEAL = unavailable('VOCAL_STEAL', 'VOCAL STEAL', 'CREATIVE');
  pads.LIVE_MASHUP = unavailable('LIVE_MASHUP', 'LIVE MASHUP', 'CREATIVE');
  pads.STUTTER = unavailable('STUTTER', 'STUTTER', 'CREATIVE');
  pads.FAKE_DROP = unavailable('FAKE_DROP', 'FAKE DROP', 'CREATIVE');
  pads.REWIND = unavailable('REWIND', 'REWIND', 'CREATIVE');
  pads.DROP_SWAP = unavailable('DROP_SWAP', 'DROP SWAP', 'MIXING');
  pads.PEAK_TIME = unavailable('PEAK_TIME', 'PEAK TIME', 'ENERGY');

  // MAGIC: always shows the concrete action before it is pressed.
  const magic = ((): { label: string; detail: string; cat: string; run?: () => void } => {
    if (!snap.ready) return { label: 'ENABLE AUDIO', detail: 'Audio must be enabled by a click', cat: 'SAFETY', run: () => void engine.init() };
    if (auto) return { label: 'LET IT RUN', detail: `${auto.label} ${Math.round(snap.automationProgress * 100)}% · TAKE OVER is ready`, cat: 'AUTOPILOT' };
    if (!live.trackId && !o.trackId) {
      if (p.version) return { label: 'LOAD FIRST TRACK', detail: trackOf(p.version.items[0]?.trackId)?.title ?? '', cat: 'MIXING', run: () => void p.loadNextFromSet() };
      return { label: 'LOAD A TRACK', detail: 'Pick one in the LIB panel or open a set', cat: 'MIXING' };
    }
    if (live.trackId && !live.playing && !o.playing) return { label: `PLAY DECK ${p.liveDeck}`, detail: tLive?.title ?? '', cat: 'SAFETY', run: () => void ensureSession().then(() => engine.togglePlay(p.liveDeck)) };
    if (live.playing && !o.loaded) {
      if (remLive < 25 && hasGrid) return { label: 'BUY TIME', detail: 'Track ends soon and nothing is loaded', cat: 'SAFETY', run: () => doBuyTime(16) };
      if (nextItem) return { label: 'LOAD NEXT', detail: trackOf(nextItem.trackId)?.title ?? '', cat: 'MIXING', run: () => void p.loadNextFromSet() };
      return { label: 'NEXT BEST', detail: 'Find a compatible next track', cat: 'MIXING', run: () => void doNextBest() };
    }
    if (live.playing && o.loaded && !o.playing && handsFree < 20) return { label: 'MIX NOW', detail: `→ ${tOther?.title ?? ''}`, cat: 'MIXING', run: pads.MIX_NOW.run };
    return { label: 'ALL GOOD', detail: live.playing ? `Next action in ${fmtTime(handsFree)}` : 'Ready', cat: 'AUTOPILOT' };
  })();

  // GUIDE / ASSIST: highlight the pad MAGIC points to.
  if (assist !== 'MANUAL') {
    const map: Record<string, string> = { 'BUY TIME': 'BUY_TIME', 'NEXT BEST': 'NEXT_BEST', 'MIX NOW': 'MIX_NOW' };
    const id = map[magic.label];
    if (id && pads[id].state === 'AVAILABLE') pads[id] = { ...pads[id], state: 'SUGGESTED' };
  }

  // Physical controller: the MIDI router runs pads only through this published state (never bypassing availability).
  publishCheatDeck({ pads, magic });

  return { pads, magic, doNextBest };
}

function projectedEndText(snap: EngineSnapshot): string {
  const p = usePerform.getState();
  if (!p.version) return 'No set open';
  const live = snap.decks[p.liveDeck];
  let rest = remaining(live);
  for (let i = p.index + 1; i < p.version.items.length; i++) {
    const it = p.version.items[i];
    const t = trackOf(it.trackId);
    rest += itemEnd(it, t) - it.startSec - (p.version.items[i - 1].transition?.durationSec ?? 0);
  }
  const end = new Date(Date.now() + rest * 1000);
  const hhmm = end.toTimeString().slice(0, 5);
  if (!p.targetEnd) return `Ends ≈ ${hhmm} (${fmtTime(rest)} left)`;
  const diff = (end.getTime() - p.targetEnd) / 1000;
  return `Ends ≈ ${hhmm} · ${Math.abs(diff) < 30 ? 'on time' : diff > 0 ? `${fmtTime(diff)} late` : `${fmtTime(-diff)} early`}`;
}

function deeperOption(cur: Track, tracks: Track[], exclude: Set<string>): NextBestOption | null {
  if (cur.energy === null) return null;
  let best: { t: Track; s: number } | null = null;
  for (const t of tracks) {
    if (exclude.has(t.id) || t.fileStatus !== 'ok' || t.energy === null || t.energy >= cur.energy) continue;
    const tr = tempoRelation(cur.bpm, t.bpm);
    const h = camelotRelation(cur.key, t.key);
    if (!tr || tr.score < 0.5) continue;
    const s = tr.score * 0.5 + (h?.score ?? 0.3) * 0.4 + (cur.energy - t.energy) * 0.02;
    if (!best || s > best.s) best = { t, s };
  }
  return best ? { kind: 'SAFE', id: best.t.id, reason: `Deeper: energy ${best.t.energy?.toFixed(1)} vs ${cur.energy.toFixed(1)}` } : null;
}

// ------------------------------------------------------------------ view

export function PerformView() {
  const snap = useEngine(30);
  const artist = useStore((s) => s.artistMode);
  useLiveLogic(snap);
  const deck = useCheatDeck(snap);
  useEffect(() => () => publishCheatDeck(null), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if (e.key.toLowerCase() === 't' && !e.ctrlKey && !e.altKey) usePerform.getState().takeOver();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (artist) return <ArtistMode snap={snap} deck={deck} />;
  return <DecksPage snap={snap} deck={deck} />;
}

type CheatDeck = ReturnType<typeof useCheatDeck>;

function DecksPage({ snap, deck }: { snap: EngineSnapshot; deck: CheatDeck }) {
  const [logOpen, setLogOpen] = useState(false);
  return (
    <div className="h-full min-h-0 overflow-auto">
      <div className="min-w-0 flex flex-col gap-2 p-2">
        <div className="flex flex-wrap items-center gap-2">
          <SetControls />
          <PerformHeader snap={snap} />
          <Btn size="xs" active={logOpen} testId="side-LOG" onClick={() => setLogOpen(!logOpen)}>LOG</Btn>
        </div>
        {logOpen && <div className="flex flex-col h-32 shrink-0"><SideLog /></div>}
        <WaveStrip snap={snap} />
        <div className="grid grid-cols-12 gap-2">
          <DeckPanel id="A" snap={snap} className="col-span-12 lg:col-span-5" />
          <Mixer snap={snap} className="col-span-12 lg:col-span-2" />
          <DeckPanel id="B" snap={snap} className="col-span-12 lg:col-span-5" />
        </div>
        <CheatDeckPanel snap={snap} deck={deck} />
      </div>
    </div>
  );
}

function PerformHeader({ snap }: { snap: EngineSnapshot }) {
  const p = usePerform();
  const assist = useStore((s) => s.assist);
  return (
    <div className="flex-1 flex items-center justify-between gap-2 min-w-0">
      <div className="flex items-center gap-2 min-w-0 text-[10px] font-mono">
        <span className="text-slate-400">SET</span>
        <span className="text-white truncate" data-testid="perform-set">{p.version ? `${p.setName} · v${p.version.versionNo} · ${p.index + 1}/${p.version.items.length}` : 'No prepared set open'}</span>
        {snap.automation && (
          <span className="px-2 py-0.5 rounded-full border border-[#D8B56A]/50 text-[#D8B56A]" data-testid="automation-status">
            {snap.automation.label} · {Math.round(snap.automationProgress * 100)}%
          </span>
        )}
        {snap.outputLatencyMs !== null && <span className="text-slate-500" title="Reported by the browser audio stack; not measured end-to-end">OUT ≈{snap.outputLatencyMs} ms</span>}
      </div>
      <div className="flex items-center gap-1.5">
        {assist === 'ASSIST' && (
          <Btn
            testId="arm-assist"
            cat={p.assistArmed ? 'autopilot' : 'energy'}
            active={p.assistArmed}
            onClick={() => (p.assistArmed ? p.disarmAssist('DJ disarmed') : p.armAssist())}
            title="Assist runs only the prepared transitions of the open set. TAKE OVER disarms it."
          >
            {p.assistArmed ? 'ASSIST ARMED' : 'ARM ASSIST'}
          </Btn>
        )}
        {p.version && (
          <Btn onClick={() => void p.loadNextFromSet()} title="Load the next set track on the free deck">
            <ListMusic className="w-3.5 h-3.5" /> LOAD NEXT
          </Btn>
        )}
      </div>
    </div>
  );
}

function WaveStrip({ snap }: { snap: EngineSnapshot }) {
  return (
    <div className="glass-panel rounded-xl p-1.5 space-y-1">
      {(['A', 'B'] as DeckId[]).map((id) => (
        <ZoomWave key={id} id={id} snap={snap} />
      ))}
    </div>
  );
}

function ZoomWave({ id, snap }: { id: DeckId; snap: EngineSnapshot }) {
  const d = snap.decks[id];
  const t = trackOf(d.trackId);
  const wf = useWaveform(d.trackId, t?.analysisState);
  const markers = useMemo(() => {
    if (!t?.bpm || t.firstBeatSec === null) return [];
    const bar = (4 * 60) / t.bpm;
    const out: Array<{ sec: number; color: string }> = [];
    const from = d.position - 8;
    const to = d.position + 8;
    let k = Math.ceil((from - t.firstBeatSec) / bar);
    for (let s = t.firstBeatSec + k * bar; s < to; s = t.firstBeatSec + ++k * bar) out.push({ sec: s, color: k % 4 === 0 ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.12)' });
    return out;
  }, [t, Math.floor(d.position)]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex items-center gap-2">
      <span className={`text-[9px] font-mono w-5 text-center ${id === 'A' ? 'text-[#0EA5E9]' : 'text-[#A855F7]'}`}>{id}</span>
      <Waveform
        className="flex-1 rounded bg-black/40"
        data={d.trackId ? wf : null}
        position={d.position}
        duration={d.duration}
        windowSec={16}
        height={44}
        markers={markers}
        loop={d.loop}
        accent={id === 'A' ? '#0EA5E9' : '#A855F7'}
        emptyLabel={d.trackId ? 'WAVEFORM NOT ANALYSED YET' : 'EMPTY'}
      />
    </div>
  );
}

function DeckPanel({ id, snap, className }: { id: DeckId; snap: EngineSnapshot; className: string }) {
  const d = snap.decks[id];
  const t = trackOf(d.trackId);
  const p = usePerform();
  const wf = useWaveform(d.trackId, t?.analysisState);
  const [cues, setCues] = useState<Awaited<ReturnType<typeof api.listCues>>>([]);
  useEffect(() => {
    if (d.trackId) void api.listCues(d.trackId).then(setCues);
    else setCues([]);
  }, [d.trackId]);
  const accent = id === 'A' ? '#0EA5E9' : '#A855F7';
  const isLive = p.liveDeck === id && d.playing;
  const item = p.version?.items[p.index];
  const region = item && t && item.trackId === t.id && item.transition ? { start: plannedOutStart(item, t), end: plannedOutStart(item, t) + item.transition.durationSec * (d.rate || 1), color: 'rgba(216,181,106,0.18)' } : null;
  const effBpm = t?.bpm ? t.bpm * d.rate : null;
  const hasGrid = !!t?.bpm && t.firstBeatSec !== null;
  return (
    <section className={`glass-panel rounded-2xl p-2.5 flex flex-col gap-2 ${className}`} data-testid={`deck-${id}`} aria-label={`Deck ${id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-xs tracking-widest" style={{ color: accent }}>
              DECK {id}
            </span>
            {isLive && <span className="text-[8px] font-mono px-1.5 rounded bg-red-500/25 text-red-300 border border-red-400/40">ON AIR</span>}
            {d.loading && <span className="text-[8px] font-mono text-slate-400">LOADING…</span>}
            {d.error && <span className="text-[8px] font-mono text-red-300">{d.error}</span>}
          </div>
          <div className="text-sm text-white truncate" data-testid={`deck-${id}-title`}>{t ? t.title : 'Empty — load a track'}</div>
          <div className="text-[10px] text-slate-400 truncate">{t ? t.artist || 'Unknown artist' : ''}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono text-lg text-white leading-none" title="Effective tempo">{effBpm ? effBpm.toFixed(2) : '—'}</div>
          <div className="flex items-center gap-1 justify-end mt-0.5">
            <span className="text-[9px] font-mono text-slate-400">{t ? `${fmtBpm(t)} BPM` : ''}</span>
            {t && <SourceBadge source={t.bpmSource} />}
          </div>
          <div className="flex items-center gap-1 justify-end mt-0.5">
            <span className="text-[10px] font-mono text-white">{t?.key ?? (t ? 'KEY UNKNOWN' : '')}</span>
            {t && t.key && <SourceBadge source={t.keySource} />}
          </div>
        </div>
      </div>
      <Waveform data={d.trackId ? wf : null} position={d.position} duration={d.duration} height={54} cues={cues} region={region} loop={d.loop} accent={accent} onSeek={(s) => engine.seek(id, s)} className="rounded bg-black/40" />
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="text-white" data-testid={`deck-${id}-pos`}>{fmtTime(d.position)}</span>
        <span className="text-slate-400">−{fmtTime(remaining(d))}</span>
        <span className="text-slate-400">{d.rate !== 1 ? `${((d.rate - 1) * 100).toFixed(2)}%` : '0.00%'}</span>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        <Btn testId={`deck-${id}-cue`} cat="energy" onClick={() => engine.cue(id)} disabled={!d.loaded} title="Paused: set cue here. Playing: return to cue and stop.">
          CUE
        </Btn>
        <Btn
          testId={`deck-${id}-play`}
          cat="safety"
          active={d.playing}
          onClick={() => void ensureSession().then(() => engine.togglePlay(id))}
          disabled={!d.loaded}
          size="md"
        >
          {d.playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </Btn>
        {[4, 8, 16].map((bars) => (
          <Btn
            key={bars}
            size="xs"
            onClick={() => {
              if (!hasGrid) return;
              engine.startGridLoop(id, t!.bpm!, t!.firstBeatSec!, bars, null);
            }}
            disabled={!d.playing || !hasGrid}
            title={hasGrid ? `Loop the last ${bars} bars` : 'Needs a beatgrid'}
          >
            <Repeat className="w-3 h-3" />
            {bars}
          </Btn>
        ))}
        <Btn size="xs" onClick={() => engine.requestLoopExit(id)} disabled={!d.loop} title="Leave the loop at its end">
          EXIT
        </Btn>
        <div className="flex-1" />
        <Btn size="xs" onClick={() => engine.eject(id)} disabled={!d.loaded || d.playing} title="Eject (only when stopped)">
          <Eject className="w-3 h-3" />
        </Btn>
      </div>
      <div className="flex items-center gap-2">
        <span className="label w-10">TEMPO</span>
        <input
          type="range"
          aria-label={`Deck ${id} tempo`}
          className="slim flex-1"
          min={-8}
          max={8}
          step={0.02}
          value={(d.rate - 1) * 100}
          onChange={(e) => engine.setRate(id, 1 + Number(e.target.value) / 100)}
          onDoubleClick={() => engine.setRate(id, 1)}
          disabled={!d.loaded}
        />
        <Btn
          size="xs"
          disabled={!d.loaded || !t?.bpm || !trackOf(snap.decks[other(id)].trackId)?.bpm}
          title="Match tempo to the other deck (pitch changes — no key lock)"
          onClick={() => {
            const o = snap.decks[other(id)];
            const ot = trackOf(o.trackId);
            if (t?.bpm && ot?.bpm) {
              let target = ot.bpm * o.rate;
              if (target / t.bpm > 1.5) target /= 2;
              if (t.bpm / target > 1.5) target *= 2;
              engine.setRate(id, target / t.bpm);
            }
          }}
        >
          SYNC TEMPO
        </Btn>
      </div>
      <p className="text-[8px] font-mono text-slate-500 hidden 2xl:block">Tempo changes pitch (no key lock). Tempo sync only; phase is aligned by your ear.</p>
      <DeckTracks id={id} snap={snap} />
    </section>
  );
}

function Mixer({ snap, className }: { snap: EngineSnapshot; className: string }) {
  const ch = (id: DeckId) => {
    const d = snap.decks[id];
    const accent = id === 'A' ? '#0EA5E9' : '#A855F7';
    return (
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-[9px] font-mono" style={{ color: accent }}>
          CH {id === 'A' ? 1 : 2}
        </span>
        <RotaryKnob label="TRIM" value={d.trim < 0 ? d.trim / 12 : d.trim / 9} accent={accent} onChange={(v) => engine.setTrim(id, v < 0 ? v * 12 : v * 9)} />
        <RotaryKnob label="HI" value={dbToEq(d.eq.high)} accent={accent} bipolar onChange={(v) => engine.setEq(id, 'high', eqToDb(v))} />
        <RotaryKnob label="MID" value={dbToEq(d.eq.mid)} accent={accent} bipolar onChange={(v) => engine.setEq(id, 'mid', eqToDb(v))} />
        <RotaryKnob label="LOW" value={dbToEq(d.eq.low)} accent={accent} bipolar onChange={(v) => engine.setEq(id, 'low', eqToDb(v))} />
        <RotaryKnob label="FILTER" value={d.filter} accent={accent} bipolar onChange={(v) => engine.setFilter(id, v)} />
        <div className="flex items-end gap-1.5 h-20">
          <LedVuMeter level={d.level} heightClass="h-20" />
          <input
            type="range"
            aria-label={`Channel ${id} fader`}
            min={0}
            max={1}
            step={0.005}
            value={d.gain}
            onChange={(e) => engine.setDeckGain(id, Number(e.target.value))}
            className="vfader h-20"
          />
        </div>
      </div>
    );
  };
  return (
    <section className={`glass-panel rounded-2xl p-2 flex flex-col items-center gap-2 ${className}`} aria-label="Mixer">
      <div className="flex justify-around w-full">
        {ch('A')}
        {ch('B')}
      </div>
      <div className="w-full">
        <div className="flex justify-between text-[8px] font-mono text-slate-400">
          <span>A</span>
          <span>X-FADER</span>
          <span>B</span>
        </div>
        <input
          type="range"
          data-testid="crossfader"
          aria-label="Crossfader"
          className="slim w-full"
          min={0}
          max={1}
          step={0.005}
          value={snap.crossfader}
          onChange={(e) => engine.setCrossfader(Number(e.target.value))}
          onDoubleClick={() => engine.setCrossfader(0.5)}
          disabled={!!snap.automation}
          title={snap.automation ? 'Automation owns the crossfader. Use TAKE OVER.' : 'Equal-power crossfader'}
        />
      </div>
      <div className="flex items-center gap-2 w-full">
        <span className="label">MASTER</span>
        <input type="range" aria-label="Master volume" className="slim flex-1" min={0} max={1} step={0.01} value={snap.master} onChange={(e) => engine.setMaster(Number(e.target.value))} />
        <LedVuMeter level={snap.masterLevel} heightClass="h-6" />
      </div>
    </section>
  );
}

function CheatDeckPanel({ snap, deck }: { snap: EngineSnapshot; deck: CheatDeck }) {
  const [layer, setLayer] = useState<'STANDARD' | 'CREATIVE' | 'DIRECTION'>('STANDARD');
  const { pads, magic } = deck;
  const layers: Record<typeof layer, string[]> = {
    STANDARD: ['SAVE_ME', 'BUY_TIME', 'MIX_NOW', 'NEXT_BEST', 'PERFECT_BLEND', 'BASS_SWAP', 'CLEAN_EXIT', 'LONG_MIX'],
    CREATIVE: ['MIC_MOMENT', 'SHOWTIME', 'MAGIC_LOOP', 'VOCAL_STEAL', 'LIVE_MASHUP', 'STUTTER', 'FAKE_DROP', 'REWIND'],
    DIRECTION: ['MORE_ENERGY', 'GO_DEEPER', 'KEEP_HERE', 'PEAK_TIME', 'FINISH_ON_TIME', 'DROP_SWAP', 'CLEAN_EXIT', 'SHOWTIME']
  };
  return (
    <div className="grid grid-cols-12 gap-2 items-stretch" data-testid="cheat-deck">
      <MagicButton magic={magic} className="col-span-12 xl:col-span-3" />
      <div className="col-span-12 xl:col-span-7 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-black/45 p-0.5 rounded-lg border border-white/10">
            {(['STANDARD', 'CREATIVE', 'DIRECTION'] as const).map((l) => (
              <button key={l} onClick={() => setLayer(l)} className={`glass-btn-3d glass-btn-sm px-2.5 py-0.5 rounded-md text-[9px] font-display tracking-widest ${layer === l ? 'glass-cat-autopilot is-pressed text-white' : 'text-slate-300'}`}>
                {l}
              </button>
            ))}
          </div>
          <Btn size="xs" cat="show" active={snap.micDuck} onClick={pads.MIC_MOMENT.run}>
            <Mic className="w-3 h-3" /> MIC
          </Btn>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {layers[layer].map((id) => {
            const pad = pads[id];
            return (
              <CheatPadButton
                key={`${layer}-${id}`}
                testId={`pad-${id}`}
                title={pad.title}
                subtitle={pad.subtitle}
                category={pad.cat}
                state={pad.state}
                progress={pad.progress}
                activeMeta={pad.activeMeta}
                unavailableReason={pad.reason}
                compact
                onClick={pad.run}
                onDoubleClick={pad.dbl}
              />
            );
          })}
        </div>
        <NextBestRow />
      </div>
      <div className="col-span-12 xl:col-span-2 flex flex-col gap-1.5 justify-between">
        <TakeOverButton snap={snap} />
        <CrowdButtons />
      </div>
    </div>
  );
}

function MagicButton({ magic, className = '', big = false }: { magic: CheatDeck['magic']; className?: string; big?: boolean }) {
  const cls = { SAFETY: 'glass-cat-safety', MIXING: 'glass-cat-mixing', AUTOPILOT: 'glass-cat-autopilot' }[magic.cat] ?? 'glass-cat-autopilot';
  return (
    <button
      data-testid="magic"
      onClick={() => {
        if (!magic.run) return;
        usePerform.getState().logLine(`MAGIC → ${magic.label}`, 'action', { type: 'magic', payload: { action: magic.label } });
        magic.run();
      }}
      className={`${className} glass-btn-3d ${cls} ${magic.run ? 'state-suggested' : ''} rounded-xl p-3 flex flex-col justify-between text-left min-h-[88px]`}
    >
      <div className="flex items-center justify-between w-full">
        <span className="text-[9px] font-mono text-[#D8B56A] tracking-widest flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> ✦ MAGIC
        </span>
        <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-black/35 text-white">{magic.run ? 'TAP TO DO' : 'INFO'}</span>
      </div>
      <div>
        <div className={`font-display tracking-wider text-white ${big ? 'text-2xl' : 'text-base'}`} data-testid="magic-label">
          {magic.label}
        </div>
        <div className="text-[10px] font-mono text-slate-200/85 truncate">{magic.detail}</div>
      </div>
    </button>
  );
}

function TakeOverButton({ snap, big = false }: { snap: EngineSnapshot; big?: boolean }) {
  const armed = usePerform((s) => s.assistArmed);
  const busy = !!snap.automation || armed;
  return (
    <button
      data-testid="take-over"
      onClick={() => usePerform.getState().takeOver()}
      title="Cancel all automation now, keep current levels (key: T)"
      className={`glass-btn-3d glass-cat-autopilot flex-1 rounded-xl p-2.5 flex flex-col items-center justify-center text-center ${busy ? 'state-armed' : ''} ${big ? 'min-h-[120px]' : 'min-h-[70px]'}`}
    >
      <div className={`flex items-center gap-1.5 font-display tracking-widest text-white ${big ? 'text-2xl' : 'text-sm'}`}>
        <Hand className={big ? 'w-6 h-6 text-[#D8B56A]' : 'w-4 h-4 text-[#D8B56A]'} /> TAKE OVER
      </div>
      <span className="text-[8px] font-mono text-slate-300 mt-0.5">{snap.automation ? 'AUTOMATION RUNNING — TAP TO STOP' : armed ? 'ASSIST ARMED' : 'YOU ARE IN CONTROL'}</span>
    </button>
  );
}

function CrowdButtons() {
  const crowd = usePerform((s) => s.crowd);
  const log = (c: 'LOVE' | 'KEEP' | 'LOSING', text: string) => {
    usePerform.setState({ crowd: c });
    usePerform.getState().logLine(`Crowd: ${text}`, 'crowd', { type: 'crowd', payload: { signal: c } });
  };
  return (
    <div className="glass-panel rounded-xl p-1.5 flex flex-col gap-1">
      <span className="text-[8px] font-mono text-slate-400">CROWD (logged only)</span>
      <div className="grid grid-cols-3 gap-1">
        <button onClick={() => log('LOVE', 'THEY LOVE IT')} className={`glass-btn-3d glass-btn-sm glass-cat-energy py-1 rounded-lg text-[8px] font-mono ${crowd === 'LOVE' ? 'is-pressed' : ''}`}>
          🔥 LOVE
        </button>
        <button onClick={() => log('KEEP', 'KEEP GOING')} className={`glass-btn-3d glass-btn-sm glass-cat-safety py-1 rounded-lg text-[8px] font-mono ${crowd === 'KEEP' ? 'is-pressed' : ''}`}>
          ➜ KEEP
        </button>
        <button onClick={() => log('LOSING', 'LOSING THEM')} className={`glass-btn-3d glass-btn-sm glass-cat-show py-1 rounded-lg text-[8px] font-mono ${crowd === 'LOSING' ? 'is-pressed' : ''}`}>
          ↓ LOSE
        </button>
      </div>
    </div>
  );
}

function NextBestRow() {
  const nb = usePerform((s) => s.nextBest);
  const liveDeck = usePerform((s) => s.liveDeck);
  if (!nb) return null;
  return (
    <div className="grid grid-cols-3 gap-1.5" data-testid="next-best">
      {nb.length === 0 && <div className="col-span-3 text-[10px] text-slate-400">No compatible tracks found with known BPM/key.</div>}
      {nb.map((o) => {
        const t = trackOf(o.id);
        return (
          <button
            key={o.kind + o.id}
            onClick={() => void usePerform.getState().loadToDeck(other(liveDeck), o.id)}
            className={`glass-btn-3d glass-btn-sm rounded-lg p-1.5 text-left ${o.kind === 'SAFE' ? 'glass-cat-safety' : o.kind === 'LIFT' ? 'glass-cat-energy' : 'glass-cat-creative'}`}
            title={o.reason}
          >
            <div className="text-[8px] font-mono text-white/80">
              {o.kind} → DECK {other(liveDeck)}
            </div>
            <div className="text-[10px] text-white truncate">{t?.title}</div>
            <div className="text-[8px] font-mono text-slate-300 truncate">
              {fmtBpm(t)} · {t?.key ?? '—'} · {o.reason}
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ deck track lists

function SetControls() {
  const sets = useStore((s) => s.sets);
  const p = usePerform();
  const [targetEnd, setTargetEnd] = useState('');
  const open = async (setId: string) => {
    const s = sets.find((x) => x.id === setId);
    if (!s?.currentVersionId) return;
    const v = await api.getSetVersion(s.currentVersionId);
    if (v) await p.openSet(v, s.name);
  };
  return (
    <div className="flex items-center gap-2 shrink-0">
      <select className="field w-44" value={p.version?.setId ?? ''} onChange={(e) => void open(e.target.value)} data-testid="side-set-select">
        <option value="">Open a saved set…</option>
        {sets.map((s) => (
          <option key={s.id} value={s.id} disabled={!s.currentVersionId}>
            {s.name} ({s.versionCount} version{s.versionCount === 1 ? '' : 's'})
          </option>
        ))}
      </select>
      {p.version && (
        <div className="flex items-center gap-1.5">
          <span className="label">END AT</span>
          <input
            type="time"
            className="field w-28"
            value={targetEnd}
            onChange={(e) => {
              setTargetEnd(e.target.value);
              const [h, m] = e.target.value.split(':').map(Number);
              if (Number.isFinite(h)) {
                const d = new Date();
                d.setHours(h, m, 0, 0);
                if (d.getTime() < Date.now() - 3600_000) d.setDate(d.getDate() + 1);
                usePerform.setState({ targetEnd: d.getTime() });
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

function DeckTracks({ id, snap }: { id: DeckId; snap: EngineSnapshot }) {
  const tracks = useStore((s) => s.tracks);
  const version = usePerform((s) => s.version);
  const index = usePerform((s) => s.index);
  const liveDeck = usePerform((s) => s.liveDeck);
  const cur = trackOf(snap.decks[liveDeck].trackId);
  const [library, setLibrary] = useState(false);
  const [q, setQ] = useState('');
  const [harmonic, setHarmonic] = useState(false);
  const inSet = !!version && !library;
  const loaded = snap.decks[id].trackId;
  const locked = engine.deckAudible(id) || snap.decks[id].loading || !!snap.automation;
  const list = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => {
    const items = inSet && version ? version.items.map((it, i) => ({
      t: tracks.find((track) => track.id === it.trackId), key: it.uid, i,
      detail: it.transition ? it.transition.template.replace('_', ' ') + ' ' +
        (it.transition.bars ? it.transition.bars + ' bars' : Math.round(it.transition.durationSec) + ' s') +
        (it.transition.approved ? ' ✓' : '') : '',
      pinned: it.locked
    })) : tracks.filter((t) => t.fileStatus === 'ok' && t.playable).map((t, i) => ({
      t, key: t.id, i, detail: fmtTime(t.durationSec), pinned: false
    }));
    const result = items.filter(({ t }) => {
      if (q && (!t || !searchTracks([t], q).length)) return false;
      if (harmonic && cur?.key) return !!t && (camelotRelation(cur.key, t.key)?.score ?? 0) >= 0.8 && (tempoRelation(cur.bpm, t.bpm)?.score ?? 0) >= 0.6;
      return true;
    });
    return inSet ? result : result.slice(0, 300);
  }, [tracks, inSet, version, q, harmonic, cur]);
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const row = box.querySelector<HTMLElement>('[aria-current="true"]');
    box.scrollTop = row ? row.offsetTop - 30 : 0;
  }, [loaded, inSet, version, q, harmonic]);
  // Hardware browse encoder: publish the visible rows and follow the cursor.
  const browseIndex = useHw((s) => s.browseIndex);
  const hwBrowse = useHw((s) => s.profile.mappings.some((m) => m.action === 'BROWSE' && m.status !== 'UNSUPPORTED'));
  useEffect(() => {
    publishBrowseRows(id, rows.map(({ t }) => (t && t.fileStatus === 'ok' && t.playable ? t.id : '')));
  }, [id, rows]);
  useEffect(() => {
    if (!hwBrowse) return;
    list.current?.querySelector<HTMLElement>(`[data-browse-row="${browseIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [browseIndex, hwBrowse]);
  return (
    <div data-testid={`tracks-${id}`} role="region" aria-label={`Deck ${id} tracks`} className="flex flex-col gap-1 flex-1 min-h-[144px] border-t border-white/10 pt-2">
      <div className="flex gap-1 items-center">
        <b className={id === 'A' ? 'text-sky-300' : 'text-purple-300'}>{id}</b>
        <Btn size="xs" active={inSet} disabled={!version} onClick={() => setLibrary(false)}>SET</Btn>
        <Btn size="xs" active={!inSet} onClick={() => setLibrary(true)}>LIB</Btn>
        <input className="field flex-1 min-w-0" aria-label={`Search deck ${id}`} placeholder="Title, BPM, key…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Btn size="xs" active={harmonic && !!cur?.key} disabled={!cur?.key && !harmonic} onClick={() => setHarmonic(!harmonic)} title="Compatible key and tempo with the live deck">HARMONIC</Btn>
      </div>
      <div ref={list} className="relative flex-1 h-0 overflow-y-auto overscroll-contain">
        {rows.map(({ t, key, i, detail, pinned }, rowIdx) => {
          const current = !!t && t.id === loaded;
          const cursor = hwBrowse && rowIdx === browseIndex;
          const unavailable = !t || t.fileStatus !== 'ok' || !t.playable;
          return (
            <button type="button" key={key} aria-current={current} data-browse-row={rowIdx} disabled={locked || current || unavailable}
              title={unavailable ? 'Track unavailable' : current ? 'Loaded' : locked ? 'Deck in use' : 'Load ' + t?.title + ' on deck ' + id}
              onClick={() => {
                if (t && !engine.deckAudible(id)) void usePerform.getState().loadToDeck(id, t.id);
              }}
              className={`w-full flex items-center gap-2 text-left rounded px-2 py-1.5 text-[11px] border-b border-white/5 enabled:hover:bg-white/10 ${cursor ? 'ring-1 ring-inset ring-cyan-300/70' : ''} ${current ? id === 'A' ? 'bg-sky-400/15 text-sky-200' : 'bg-purple-400/15 text-purple-200' : unavailable || (inSet && i < index) ? 'text-slate-500' : 'text-slate-200'}`}>
              <span className="font-mono text-[10px]">{inSet ? i + 1 : ''}</span>
              <span className="flex-1 truncate">{pinned ? '◆ ' : ''}{t?.title ?? 'Missing track'}</span>
              <span className="truncate max-w-[30%] text-[10px] text-slate-400">{detail}</span>
              <span className="font-mono">{fmtBpm(t)} · {t?.key ?? '—'}</span>
              <span className="text-[9px] w-10 text-right">{current ? 'LOADED' : unavailable ? 'OFFLINE' : locked ? '' : 'LOAD ' + id}</span>
            </button>
          );
        })}
        {!rows.length && <p className="text-xs text-slate-400 p-2">{tracks.length ? 'No matches.' : 'Library is empty.'}</p>}
      </div>
    </div>
  );
}

function SideLog() {
  const log = usePerform((s) => s.log);
  return (
    <div className="flex-1 min-h-0 overflow-auto p-2 space-y-1" data-testid="session-log">
      {log.map((l, i) => (
        <div key={i} className="text-[10px] font-mono leading-snug">
          <span className="text-slate-500">{new Date(l.t).toTimeString().slice(0, 8)} </span>
          <span className={l.kind === 'deviation' ? 'text-amber-300' : l.kind === 'action' ? 'text-[#D8B56A]' : l.kind === 'crowd' ? 'text-pink-300' : 'text-slate-300'}>{l.text}</span>
        </div>
      ))}
      {!log.length && <div className="text-[10px] text-slate-500">Session events appear here and are saved locally.</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Artist Mode

function ArtistMode({ snap, deck }: { snap: EngineSnapshot; deck: CheatDeck }) {
  const p = usePerform();
  const live = snap.decks[p.liveDeck];
  const tLive = trackOf(live.trackId);
  const wf = useWaveform(live.trackId, tLive?.analysisState);
  const nextItem = p.version?.items[p.index + 1];
  const tNext = trackOf(snap.decks[other(p.liveDeck)].trackId) ?? trackOf(nextItem?.trackId);
  const { pads, magic } = deck;
  const setLeft = p.version
    ? p.version.items.slice(p.index + 1).reduce((s, it) => s + (itemEnd(it, trackOf(it.trackId)) - it.startSec), remaining(live))
    : remaining(live);
  return (
    <div className="h-full flex flex-col gap-3 p-4 overflow-auto" data-testid="artist-mode-view">
      <div className="grid grid-cols-12 gap-3">
        <div className="col-span-12 lg:col-span-6 glass-panel rounded-2xl p-4">
          <div className="label">NOW PLAYING · DECK {p.liveDeck}</div>
          <div className="font-display text-3xl tracking-wide text-white truncate">{tLive?.title ?? '—'}</div>
          <div className="text-sm text-slate-300 truncate">{tLive?.artist}</div>
          <div className="flex items-end justify-between mt-2">
            <div className="font-mono text-4xl text-white">−{fmtTime(remaining(live))}</div>
            <div className="text-right font-mono text-sm text-slate-300">
              {tLive?.bpm ? (tLive.bpm * live.rate).toFixed(1) : '—'} BPM · {tLive?.key ?? '—'}
            </div>
          </div>
          <Waveform data={live.trackId ? wf : null} position={live.position} duration={live.duration} height={50} accent="#D8B56A" className="mt-2 rounded bg-black/40" />
        </div>
        <div className="col-span-12 lg:col-span-3 glass-panel rounded-2xl p-4">
          <div className="label">UP NEXT</div>
          <div className="font-display text-xl text-white truncate mt-1">{tNext?.title ?? 'Nothing cued'}</div>
          <div className="text-xs text-slate-400 truncate">{tNext ? `${fmtBpm(tNext)} BPM · ${tNext.key ?? 'KEY UNKNOWN'}` : 'Use NEXT BEST or LOAD NEXT'}</div>
          {snap.automation && <div className="mt-2 text-xs font-mono text-[#D8B56A]">{snap.automation.label} · {Math.round(snap.automationProgress * 100)}%</div>}
        </div>
        <div className="col-span-12 lg:col-span-3 glass-panel rounded-2xl p-4">
          <div className="label">SET REMAINING</div>
          <div className="font-mono text-3xl text-white mt-1">{fmtTime(setLeft)}</div>
          <EnergyStrip />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-3 flex-1 min-h-[280px]">
        {(['SAVE_ME', 'BUY_TIME', 'MIX_NOW'] as const).map((id) => (
          <CheatPadButton key={id} testId={`artist-${id}`} big title={pads[id].title} subtitle={pads[id].subtitle} category={pads[id].cat} state={pads[id].state} progress={pads[id].progress} activeMeta={pads[id].activeMeta} unavailableReason={pads[id].reason} onClick={pads[id].run} onDoubleClick={pads[id].dbl} />
        ))}
        <TakeOverButton snap={snap} big />
        <CheatPadButton big title="NEXT BEST" subtitle={pads.NEXT_BEST.subtitle} category="MIXING" state={pads.NEXT_BEST.state} unavailableReason={pads.NEXT_BEST.reason} onClick={pads.NEXT_BEST.run} />
        <MagicButton magic={magic} big />
        <CheatPadButton big title="ENERGY ↑" subtitle="Prefer LIFT next" category="ENERGY" state={pads.MORE_ENERGY.state} progress={1} activeMeta="Biasing NEXT BEST" onClick={pads.MORE_ENERGY.run} />
        <CheatPadButton big title="SHOWTIME" subtitle={pads.SHOWTIME.subtitle} category="SHOW" state={pads.SHOWTIME.state} progress={pads.SHOWTIME.progress} activeMeta={pads.SHOWTIME.activeMeta} unavailableReason={pads.SHOWTIME.reason} onClick={pads.SHOWTIME.run} />
      </div>
      <NextBestRow />
      <p className="text-[10px] font-mono text-slate-500 text-center">Press Esc or EXIT ARTIST to return. T = TAKE OVER.</p>
    </div>
  );
}

function EnergyStrip() {
  const p = usePerform();
  if (!p.version) return null;
  return (
    <div className="flex items-end gap-0.5 h-10 mt-3" title="Energy estimate per track (measured indicator; grey = unknown)">
      {p.version.items.map((it, i) => {
        const e = trackOf(it.trackId)?.energy;
        return (
          <span
            key={it.uid}
            className="flex-1 rounded-t-sm"
            style={{
              height: `${e === null || e === undefined ? 20 : 10 + e * 9}%`,
              background: e === null || e === undefined ? 'rgba(255,255,255,0.12)' : i < p.index ? 'rgba(148,163,184,0.4)' : i === p.index ? '#D8B56A' : '#F97316'
            }}
          />
        );
      })}
    </div>
  );
}
