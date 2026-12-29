import { MidiRouter, type RouterTarget } from '@core/midi/router';
import { engine } from '../audio/engine';
import { matchTempo, other, usePerform } from '../perform/performStore';
import { manualKnob, moveCrossfader, onBeat, playDeck } from '../perform/helpers';
import { errText, useStore } from '../store/store';
import { beatLoop, hotCue, usePads } from '../perform/pads';
import { PAD_BEATS } from '@core/midi/xdjrx';
import { ACTION_BY_ID } from '@core/midi/actions';
import { completeXdjRxProfile } from '@core/midi/xdjrxMessages';
import type { ParsedMidi } from '@core/midi/parse';
import { startAudio } from '../audio/start';
import { midi } from './manager';
import { noteSeen } from './seen';
import { recordTouch } from './touch';
import { getBrowseRows, getCheatDeck, useHw } from './hwStore';

// Connects the physical controller to EchoLive: MIDI manager -> router -> engine / Perform.

const target: RouterTarget = {
  snapshot() {
    const s = engine.snapshot();
    return { ready: s.ready, crossfader: s.crossfader, automation: s.automation ? { from: s.automation.from, to: s.automation.to } : null, decks: s.decks };
  },
  togglePlay: (d) => void playDeck(d),
  cue: (d) => engine.cue(d),
  cueRelease: (d) => engine.cueRelease(d),
  setDeckGain: (d, v) => engine.setDeckGain(d, v),
  setCrossfader: (x) => moveCrossfader(x),
  setEq: (d, b, db) => {
    if (b === 'low') manualKnob(d, 'low');
    engine.setEq(d, b, db);
  },
  setTrim: (d, db) => engine.setTrim(d, db),
  setFilter: (d, v) => {
    manualKnob(d, 'filter');
    engine.setFilter(d, v);
  },
  setRate: (d, r) => engine.setRate(d, r),
  seek: (d, s) => engine.seek(d, s),
  setLoopIn: (d) => engine.setLoopIn(d, onBeat(d, engine.snapshot().decks[d].position)),
  setLoopOut: (d) => engine.setLoopOut(d, onBeat(d, engine.snapshot().decks[d].position)),
  reloop: (d) => engine.reloop(d),
  togglePfl: (d) => engine.togglePfl(d),
  takeOver: (reason) => {
    usePerform.getState().takeOver();
    usePerform.getState().logLine(`TAKE OVER from controller (${reason})`, 'action', { type: 'hardware_takeover', payload: { reason } });
  },
  load: (d, id) => void usePerform.getState().loadToDeck(d, id),
  // The unit has one selection for both LOAD buttons: with two lists on screen it is the one in use.
  browseRows: (d) => getBrowseRows(useHw.getState().browseDeck ?? d),
  getBrowseIndex: () => useHw.getState().browseIndex,
  setBrowseIndex: (i) => useHw.setState({ browseIndex: i }),
  sync: (d) => matchTempo(other(d), d) !== null,
  // In AUTO BEAT LOOP mode the same physical pads start loops, whichever message the unit sends for them.
  hotCue: (d, slot) => {
    if (usePads.getState().mode[d] === 'BEAT_LOOP') beatLoop(d, PAD_BEATS[slot]);
    else void hotCue(d, slot);
  },
  setPadMode: (d, mode) => usePads.getState().setMode(d, mode),
  beatLoop: (d, beats) => {
    usePads.getState().setMode(d, 'BEAT_LOOP');
    return beatLoop(d, beats);
  },
  cheat(padId) {
    const deck = getCheatDeck();
    if (!deck) return { ok: false, reason: 'open Perform to use Cheat Deck controls' };
    if (padId === 'MAGIC') {
      if (!deck.magic.run) return { ok: false, reason: `nothing to do (${deck.magic.label})` };
      usePerform.getState().logLine(`MAGIC → ${deck.magic.label} (controller)`, 'action', { type: 'magic', payload: { action: deck.magic.label, source: 'midi' } });
      deck.magic.run();
      return { ok: true };
    }
    const pad = deck.pads[padId];
    if (!pad) return { ok: false, reason: 'not available in this version' };
    if (pad.state === 'UNAVAILABLE' || !pad.run) return { ok: false, reason: pad.reason || 'unavailable now' };
    pad.run();
    return { ok: true };
  },
  notify: (kind, text) => useStore.getState().toast(kind, text)
};

export const router = new MidiRouter(target, () => useHw.getState().profile);

/** The PLAY that was pressed while the audio was still off. */
let waitingPlay: ParsedMidi | null = null;
let waking = false;

/** The first touch of the mixer turns the audio on, like the first click. Then the sound is set to where the controls are. */
function wakeAudio(): void {
  if (waking) return;
  waking = true;
  startAudio()
    .then(() => {
      router.adopt();
      if (waitingPlay) router.handle(waitingPlay);
    })
    .catch((e) => useStore.getState().toast('error', `Audio could not start: ${errText(e)}`))
    .finally(() => {
      waking = false;
      waitingPlay = null;
    });
}

let started = false;

/** Called once at boot: loads the hardware profile and connects to MIDI (listen-only). */
export async function startHardware(): Promise<void> {
  if (started) return;
  started = true;
  midi.setHandler((msg) => {
    const label = router.handle(msg);
    noteSeen(msg, label);
    const touch = router.lastTouch;
    if (touch && !engine.ready) {
      if (touch.pressed && touch.action.startsWith('PLAY_')) waitingPlay = msg;
      wakeAudio();
    }
    if (router.lastTouch) recordTouch(router.lastTouch, ACTION_BY_ID.get(router.lastTouch.action)?.shape === 'button');
    if (label) useHw.setState({ lastAction: { label, t: Date.now() }, shiftHeld: router.shiftHeld });
    return label;
  });
  const hw = useHw.getState();
  await hw.loadProfile().catch(() => undefined);
  const { profile, profileLoaded } = useHw.getState();
  const complete = completeXdjRxProfile(profile);
  // Never written over a saved setup that could not be read.
  if (profileLoaded && complete !== profile) await hw.saveProfile(complete).catch(() => undefined);
  else useHw.setState({ profile: complete });
  // Permission is granted by the main process for EchoLive's own window, so no prompt appears.
  await midi.connect('auto');
}
