import { MidiRouter, type RouterTarget } from '@core/midi/router';
import { engine } from '../audio/engine';
import { matchTempo, other, usePerform } from '../perform/performStore';
import { api, useStore } from '../store/store';
import { midi } from './manager';
import { getBrowseRows, getCheatDeck, useHw } from './hwStore';

// Connects the physical controller to EchoLive: MIDI manager -> router -> engine / Perform.

const target: RouterTarget = {
  snapshot() {
    const s = engine.snapshot();
    return { ready: s.ready, crossfader: s.crossfader, automation: s.automation ? { from: s.automation.from, to: s.automation.to } : null, decks: s.decks };
  },
  togglePlay: (d) => void engine.togglePlay(d),
  cue: (d) => engine.cue(d),
  setDeckGain: (d, v) => engine.setDeckGain(d, v),
  setCrossfader: (x) => engine.setCrossfader(x),
  setEq: (d, b, db) => engine.setEq(d, b, db),
  setTrim: (d, db) => engine.setTrim(d, db),
  setFilter: (d, v) => engine.setFilter(d, v),
  setRate: (d, r) => engine.setRate(d, r),
  seek: (d, s) => engine.seek(d, s),
  setLoopIn: (d) => engine.setLoopIn(d),
  setLoopOut: (d) => engine.setLoopOut(d),
  reloop: (d) => engine.reloop(d),
  togglePfl: (d) => engine.togglePfl(d),
  takeOver: (reason) => {
    usePerform.getState().takeOver();
    usePerform.getState().logLine(`TAKE OVER from controller (${reason})`, 'action', { type: 'hardware_takeover', payload: { reason } });
  },
  load: (d, id) => void usePerform.getState().loadToDeck(d, id),
  browseRows: (d) => getBrowseRows(d),
  getBrowseIndex: () => useHw.getState().browseIndex,
  setBrowseIndex: (i) => useHw.setState({ browseIndex: i }),
  sync: (d) => matchTempo(other(d), d) !== null,
  hotCue: (d, slot) => {
    const id = engine.snapshot().decks[d].trackId;
    if (!id) return;
    void api.listCues(id).then((cues) => {
      const c = cues.find((x) => x.kind === 'hot' && x.slot === slot);
      if (c) engine.seek(d, c.positionSec);
      else useStore.getState().toast('info', `No hot cue ${String.fromCharCode(65 + slot)} on deck ${d}.`);
    });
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

let started = false;

/** Called once at boot: loads the hardware profile and connects to MIDI (listen-only). */
export async function startHardware(): Promise<void> {
  if (started) return;
  started = true;
  midi.setHandler((msg) => {
    const label = router.handle(msg);
    if (label) useHw.setState({ lastAction: { label, t: Date.now() }, shiftHeld: router.shiftHeld });
    return label;
  });
  await useHw.getState().loadProfile().catch(() => undefined);
  // Permission is granted by the main process for EchoLive's own window, so no prompt appears.
  await midi.connect('auto');
}
