// EchoLive audio engine (Web Audio, default system output unless a sink is chosen).
//
// Signal path per deck: AudioBufferSource -> trim -> low/mid/high EQ -> colour filter -> channel fader
//                       -> crossfader gain -> master gain -> safety limiter -> output
//
// Design notes
// - Decks decode the whole file into an AudioBuffer. This gives sample-accurate scheduled starts,
//   seamless loops (loopStart/loopEnd) and transitions scheduled on the audio clock.
// - Automation (transitions, bass swaps) is scheduled with AudioParam ramps. TAKE OVER calls
//   cancelAndHoldAtTime so the audible level stays exactly where it is (no jump).
// - This is a preliminary backend. It is not ASIO / low-latency and has no key lock; tempo changes pitch.
//   The interface (AudioBackend) allows a native engine later without UI changes.

import { NO_FX, presetFx, type TransitionFx, type TransitionPlan } from '@shared/types';
import { buildUpLength } from '@core/smart/coach';
import { giveBack, stepTowards } from '@core/smart/giveBack';
import { planCueRouting, type CueMode } from '@core/hardware/routing';

export type DeckId = 'A' | 'B';

export interface DeckSnapshot {
  id: DeckId;
  trackId: string | null;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  playing: boolean;
  /** Plays only for as long as CUE is held down. */
  previewing: boolean;
  position: number;
  duration: number;
  rate: number;
  cuePoint: number;
  loop: { start: number; end: number; passesLeft: number | null; exitPending: boolean } | null;
  gain: number; // channel fader 0..1
  trim: number; // dB
  eq: { low: number; mid: number; high: number }; // dB
  filter: number; // -1 (LPF) .. 0 .. +1 (HPF)
  level: number; // 0..1 meter
  pfl: boolean; // headphone cue (pre-fader listen)
}

export type { CueMode };

export interface CueSnapshot {
  mode: CueMode;
  sinkId: string;
  /** Routing actually active (not just requested). */
  active: boolean;
  error: string | null;
  level: number; // headphone volume 0..1
  meter: number; // 0..1
}

export interface OutputInfo {
  sampleRate: number | null;
  maxChannelCount: number | null;
  baseLatencyMs: number | null;
}

export interface AutomationInfo {
  id: number;
  kind: 'transition' | 'fade_out';
  label: string;
  startCtx: number;
  endCtx: number;
  from: DeckId;
  to: DeckId;
  template: TransitionPlan['template'];
}

export interface EngineSnapshot {
  ready: boolean;
  state: AudioContextState | 'none';
  crossfader: number; // 0 = A, 1 = B
  master: number;
  muted: boolean;
  micDuck: boolean;
  decks: Record<DeckId, DeckSnapshot>;
  automation: AutomationInfo | null;
  automationProgress: number;
  /** Deck running a build-up loop. */
  buildUp: DeckId | null;
  lastTakeover: number | null;
  masterLevel: number;
  sinkId: string;
  outputLatencyMs: number | null;
  cue: CueSnapshot;
  testTone: 'master' | 'cue' | null;
  output: OutputInfo;
}

/** Test tones start at -30 dBFS: clearly audible, never loud. */
export const TEST_TONE_DBFS = -30;

const EQ_KILL_DB = -26;

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/** Where the DJ had the controls that EchoLive has moved. Only moved controls are listed. */
interface Borrowed {
  low?: number;
  filter?: number;
  gain?: number;
  /** Both decks have been heard together since. */
  mixed: boolean;
  /** Context time since when they are not heard together. */
  aloneSince: number | null;
}

const GIVE_BACK_TICK = 0.05;
/** A full turn back to normal takes this long on a deck people hear. */
const GIVE_BACK_SEC = 2;

/** Cutoff that leaves the whole track through, per filter type. */
const OPEN_HZ = { highpass: 10, lowpass: 22000 };

/** Position of the filter knob (-1..1) that matches what the filter does right now. */
function filterPosition(n: BiquadFilterNode): number {
  const f = n.frequency.value;
  return n.type === 'highpass' ? Math.min(1, Math.pow(Math.max(0, f - 20) / 6000, 1 / 2.2)) : Math.min(0, Math.pow(Math.min(1, f / 20000), 1 / 2.5) - 1);
}

class Deck {
  readonly trim: GainNode;
  readonly low: BiquadFilterNode;
  readonly mid: BiquadFilterNode;
  readonly high: BiquadFilterNode;
  readonly filterNode: BiquadFilterNode;
  readonly fader: GainNode;
  readonly xfade: GainNode;
  readonly analyser: AnalyserNode;
  readonly cueSend: GainNode;
  /** Echo send (pre-fader) into a feedback delay whose tail goes straight to the master, so it rings out after the channel closes. */
  readonly echoSend: GainNode;
  readonly echoDelay: DelayNode;
  readonly echoFeedback: GainNode;
  pfl = false;
  buffer: AudioBuffer | null = null;
  trackId: string | null = null;
  source: AudioBufferSourceNode | null = null;
  playing = false;
  previewing = false;
  loading = false;
  error: string | null = null;
  // position anchor
  private anchorCtx = 0;
  private anchorPos = 0;
  rate = 1;
  cuePoint = 0;
  loop: { start: number; end: number; passesLeft: number | null; exitPending: boolean } | null = null;
  gainValue = 1;
  trimDb = 0;
  eqDb = { low: 0, mid: 0, high: 0 };
  filterValue = 0;
  private meterBuf = new Float32Array(1024);
  private loadToken = 0;

  constructor(
    readonly id: DeckId,
    private ctx: AudioContext,
    dest: AudioNode,
    cueBus: AudioNode
  ) {
    this.trim = ctx.createGain();
    this.low = ctx.createBiquadFilter();
    this.low.type = 'lowshelf';
    this.low.frequency.value = 200;
    this.mid = ctx.createBiquadFilter();
    this.mid.type = 'peaking';
    this.mid.frequency.value = 1000;
    this.mid.Q.value = 0.9;
    this.high = ctx.createBiquadFilter();
    this.high.type = 'highshelf';
    this.high.frequency.value = 4000;
    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = 22000;
    this.filterNode.Q.value = 0.7;
    this.fader = ctx.createGain();
    this.xfade = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.trim.connect(this.low).connect(this.mid).connect(this.high).connect(this.filterNode).connect(this.fader).connect(this.xfade).connect(dest);
    this.fader.connect(this.analyser);
    // Headphone cue taps the signal after EQ/filter and before the channel fader (PFL).
    this.cueSend = ctx.createGain();
    this.cueSend.gain.value = 0;
    this.filterNode.connect(this.cueSend).connect(cueBus);
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0;
    this.echoDelay = ctx.createDelay(4);
    this.echoDelay.delayTime.value = 0.375;
    this.echoFeedback = ctx.createGain();
    this.echoFeedback.gain.value = 0.5;
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'highpass';
    echoTone.frequency.value = 180; // keep the echo tail from muddying the incoming bass
    this.filterNode.connect(this.echoSend).connect(this.echoDelay);
    this.echoDelay.connect(this.echoFeedback).connect(echoTone).connect(this.echoDelay);
    this.echoDelay.connect(dest);
  }

  get duration(): number {
    return this.buffer?.duration ?? 0;
  }

  position(at = this.ctx.currentTime): number {
    if (!this.playing) return this.anchorPos;
    const raw = this.anchorPos + Math.max(0, at - this.anchorCtx) * this.rate;
    if (this.loop && raw >= this.loop.end && this.anchorPos < this.loop.end) {
      const len = this.loop.end - this.loop.start;
      return this.loop.start + ((raw - this.loop.end) % len);
    }
    return Math.min(raw, this.duration);
  }

  /** Number of completed loop wraps since the loop was set (used for BUY TIME counting). */
  loopWraps(at = this.ctx.currentTime): number {
    if (!this.playing || !this.loop) return 0;
    const raw = this.anchorPos + Math.max(0, at - this.anchorCtx) * this.rate;
    if (raw < this.loop.end) return 0;
    return 1 + Math.floor((raw - this.loop.end) / (this.loop.end - this.loop.start));
  }

  level(): number {
    if (!this.playing) return 0;
    this.analyser.getFloatTimeDomainData(this.meterBuf);
    let pk = 0;
    for (let i = 0; i < this.meterBuf.length; i++) pk = Math.max(pk, Math.abs(this.meterBuf[i]));
    return Math.min(1, pk);
  }

  async load(trackId: string, url: string): Promise<void> {
    const token = ++this.loadToken;
    this.stopSource();
    this.playing = false;
    this.previewing = false;
    this.loading = true;
    this.error = null;
    this.trackId = trackId;
    this.buffer = null;
    this.loop = null;
    this.anchorPos = 0;
    this.cuePoint = 0;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status === 404 ? 'Audio file not found' : `Could not read audio (${res.status})`);
      const data = await res.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(data);
      if (token !== this.loadToken) return;
      this.buffer = buf;
    } catch (err) {
      if (token !== this.loadToken) return;
      this.error = (err as Error).message || 'Could not decode audio';
      this.trackId = null;
      throw err;
    } finally {
      if (token === this.loadToken) this.loading = false;
    }
  }

  unload(): void {
    this.loadToken++;
    this.stopSource();
    this.playing = false;
    this.previewing = false;
    this.loading = false; // a load that was under way is dropped
    this.error = null;
    this.buffer = null;
    this.trackId = null;
    this.loop = null;
    this.anchorPos = 0;
  }

  private stopSource(at?: number): void {
    if (this.source) {
      try {
        this.source.onended = null;
        this.source.stop(at);
      } catch {
        /* already stopped */
      }
      this.source.disconnect();
      this.source = null;
    }
  }

  play(at = this.ctx.currentTime, from?: number): void {
    if (!this.buffer) return;
    const pos = Math.max(0, Math.min(from ?? this.position(), this.duration - 0.01));
    this.stopSource();
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = this.rate;
    if (this.loop) {
      src.loop = true;
      src.loopStart = this.loop.start;
      src.loopEnd = this.loop.end;
    }
    src.connect(this.trim);
    src.onended = () => {
      if (this.source === src) {
        this.playing = false;
        this.anchorPos = this.duration;
        this.source = null;
      }
    };
    src.start(at, pos);
    this.source = src;
    this.anchorCtx = at;
    this.anchorPos = pos;
    this.playing = true;
  }

  pause(at = this.ctx.currentTime): void {
    this.previewing = false;
    if (!this.playing) return;
    const pos = this.position(at);
    this.stopSource(at);
    this.playing = false;
    this.anchorPos = pos;
  }

  seek(sec: number): void {
    const s = Math.max(0, Math.min(sec, Math.max(0, this.duration - 0.01)));
    if (this.loop && (s < this.loop.start || s >= this.loop.end)) this.loop = null;
    if (this.playing) this.play(this.ctx.currentTime, s);
    else this.anchorPos = s;
  }

  setRate(r: number): void {
    const now = this.ctx.currentTime;
    const pos = this.position(now);
    this.rate = Math.max(0.5, Math.min(1.5, r));
    if (this.source) this.source.playbackRate.setValueAtTime(this.rate, now);
    this.anchorCtx = now;
    this.anchorPos = pos;
    this.reanchorLoop(pos);
  }

  private reanchorLoop(pos: number): void {
    // After a wrap the anchor must be inside the loop so position() stays correct.
    if (this.loop && pos >= this.loop.start && pos < this.loop.end) this.anchorPos = pos;
  }

  setLoop(start: number, end: number, passes: number | null): void {
    const now = this.ctx.currentTime;
    let pos = this.position(now);
    // The audio node wraps at once when the playhead is already at or past the loop end (LOOP OUT).
    if (this.playing && pos >= end) pos = start + ((pos - end) % (end - start));
    this.loop = { start, end, passesLeft: passes, exitPending: false };
    this.anchorCtx = now;
    this.anchorPos = pos;
    if (this.source) {
      this.source.loopStart = start;
      this.source.loopEnd = end;
      this.source.loop = true;
    }
  }

  /** Leaves the loop seamlessly: playback continues past loop end on the current pass. */
  exitLoop(): void {
    if (!this.loop) return;
    const now = this.ctx.currentTime;
    const pos = this.position(now);
    if (this.source) this.source.loop = false;
    this.loop = null;
    this.anchorCtx = now;
    this.anchorPos = pos;
  }
}

/** A stopped deck this close to its CUE point stands on it. One tick of the jog wheel is 0.02 s. */
export const atCuePoint = (d: { position: number; cuePoint: number }): boolean => Math.abs(d.position - d.cuePoint) < 0.01;

export class AudioEngine {
  ctx: AudioContext | null = null;
  private masterGain!: GainNode;
  private duckGain!: GainNode;
  private limiter!: DynamicsCompressorNode;
  private masterAnalyser!: AnalyserNode;
  decks!: Record<DeckId, Deck>;
  crossfader = 0;
  master = 0.85;
  muted = false;
  micDuck = false;
  automation: AutomationInfo | null = null;
  private automationTimers: number[] = [];
  private automationSeq = 0;
  lastTakeover: number | null = null;
  sinkId = '';
  private listeners = new Set<() => void>();
  private meterBuf = new Float32Array(1024);
  private buildUp: { deck: DeckId; timer: number; ending: boolean } | null = null;
  private borrowed: Record<DeckId, Borrowed | null> = { A: null, B: null };
  private giveBackTimer: number | null = null;
  /** The smart crossfader is moving controls right now. */
  private assisting = false;
  private loopTimers: Record<DeckId, number | null> = { A: null, B: null };
  // headphone cue
  private cueBus!: GainNode;
  private cueAnalyser!: AnalyserNode;
  private cueMeterBuf = new Float32Array(1024);
  cueMode: CueMode = 'off';
  cueSinkId = '';
  cueLevel = 0.7;
  cueActive = false;
  cueError: string | null = null;
  private cueStream: MediaStreamAudioDestinationNode | null = null;
  private cueEl: HTMLAudioElement | null = null;
  private routingNodes: AudioNode[] = [];
  // test tone
  private tone: { target: 'master' | 'cue'; osc: OscillatorNode; gain: GainNode; timer: number } | null = null;
  // manual loops
  private loopIn: Record<DeckId, number | null> = { A: null, B: null };
  private lastManualLoop: Record<DeckId, { start: number; end: number } | null> = { A: null, B: null };

  // ---------------------------------------------------------------- lifecycle

  /** Must be called from a user gesture (browser autoplay policy). */
  async init(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.limiter = ctx.createDynamicsCompressor();
    // Safety limiter against clipping: fast, hard knee, near 0 dBFS.
    this.limiter.threshold.value = -1.5;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.12;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.master;
    this.duckGain = ctx.createGain();
    this.masterAnalyser = ctx.createAnalyser();
    this.masterAnalyser.fftSize = 1024;
    this.duckGain.connect(this.masterGain).connect(this.limiter);
    this.limiter.connect(this.masterAnalyser);
    this.cueBus = ctx.createGain();
    this.cueBus.gain.value = this.cueLevel;
    this.cueAnalyser = ctx.createAnalyser();
    this.cueAnalyser.fftSize = 1024;
    this.cueBus.connect(this.cueAnalyser);
    this.decks = { A: new Deck('A', ctx, this.duckGain, this.cueBus), B: new Deck('B', ctx, this.duckGain, this.cueBus) };
    await this.applyRouting();
    this.applyCrossfader(this.crossfader, 0);
    if (ctx.state === 'suspended') await ctx.resume();
    if (this.sinkId) await this.setSink(this.sinkId).catch(() => undefined);
    this.emit();
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }

  async setSink(deviceId: string): Promise<void> {
    this.sinkId = deviceId;
    const c = this.ctx as AudioContext & { setSinkId?: (id: string) => Promise<void> };
    if (c?.setSinkId) await c.setSinkId(deviceId);
    // Channel count and cue isolation depend on the master device.
    if (this.ctx) await this.applyRouting();
    this.emit();
  }

  // ---------------------------------------------------------------- headphone cue routing

  /**
   * Configures the headphone cue output. Nothing is routed unless a mode is chosen explicitly.
   * - separate-device: the cue bus plays on a second output device (e.g. headphone amp) via a media stream.
   * - channel-pair: master on channels 1/2 and cue on 3/4 of the master device (only if it reports ≥ 4 channels).
   */
  async configureCue(mode: CueMode, sinkId: string): Promise<void> {
    this.cueMode = mode;
    this.cueSinkId = sinkId;
    if (this.ctx) await this.applyRouting();
    this.emit();
  }

  private async applyRouting(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    // Tear down previous routing.
    this.limiter.disconnect();
    this.limiter.connect(this.masterAnalyser);
    this.cueBus.disconnect();
    this.cueBus.connect(this.cueAnalyser);
    for (const n of this.routingNodes) n.disconnect();
    this.routingNodes = [];
    if (this.cueEl) {
      this.cueEl.pause();
      this.cueEl.srcObject = null;
      this.cueEl = null;
    }
    this.cueStream?.disconnect();
    this.cueStream = null;
    this.cueActive = false;
    this.cueError = null;
    const dest = ctx.destination;
    const plan = planCueRouting(this.cueMode, this.cueSinkId, this.sinkId, dest.maxChannelCount);
    this.cueError = plan.error;
    if (plan.route === 'channel-pair') {
      dest.channelCount = 4;
      dest.channelCountMode = 'explicit';
      dest.channelInterpretation = 'discrete';
      const merger = ctx.createChannelMerger(4);
      const m = ctx.createChannelSplitter(2);
      const c = ctx.createChannelSplitter(2);
      this.limiter.connect(m);
      m.connect(merger, 0, 0);
      m.connect(merger, 1, 1);
      this.cueBus.connect(c);
      c.connect(merger, 0, 2);
      c.connect(merger, 1, 3);
      merger.connect(dest);
      this.routingNodes = [merger, m, c];
      this.cueActive = true;
      return;
    }
    // Stereo master on the chosen device.
    if (dest.channelCount !== 2) {
      dest.channelCount = 2;
      dest.channelCountMode = 'explicit';
      dest.channelInterpretation = 'speakers';
    }
    this.limiter.connect(dest);
    if (plan.route === 'separate-device') {
      try {
        const stream = ctx.createMediaStreamDestination();
        this.cueBus.connect(stream);
        const el = new Audio();
        el.srcObject = stream.stream;
        await (el as HTMLAudioElement & { setSinkId(id: string): Promise<void> }).setSinkId(this.cueSinkId);
        await el.play();
        this.cueStream = stream;
        this.cueEl = el;
        this.cueActive = true;
      } catch (e) {
        this.cueError = `Could not open the headphone device: ${(e as Error).message}`;
        this.cueBus.disconnect();
        this.cueBus.connect(this.cueAnalyser);
      }
    }
  }

  setPfl(deck: DeckId, on: boolean): void {
    const d = this.decks?.[deck];
    if (!d || !this.ctx) return;
    d.pfl = on;
    d.cueSend.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.01);
    this.emit();
  }

  togglePfl(deck: DeckId): void {
    this.setPfl(deck, !this.decks?.[deck]?.pfl);
  }

  setCueLevel(v: number): void {
    this.cueLevel = Math.max(0, Math.min(1, v));
    if (this.ctx) this.cueBus.gain.setTargetAtTime(this.cueLevel, this.ctx.currentTime, 0.015);
    this.emit();
  }

  /** Starts a 440 Hz (master) or 660 Hz (headphones) sine at TEST_TONE_DBFS, fading in. Stops after 8 s. */
  async startTestTone(target: 'master' | 'cue'): Promise<void> {
    await this.init();
    this.stopTestTone();
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.value = target === 'master' ? 440 : 660;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(dbToGain(TEST_TONE_DBFS), ctx.currentTime, 0.15);
    // Master tone bypasses the master fader so it is always the same conservative level.
    osc.connect(gain).connect(target === 'master' ? this.limiter : this.cueBus);
    osc.start();
    const timer = window.setTimeout(() => this.stopTestTone(), 8000);
    this.tone = { target, osc, gain, timer };
    this.emit();
  }

  stopTestTone(): void {
    const t = this.tone;
    if (!t || !this.ctx) return;
    this.tone = null;
    window.clearTimeout(t.timer);
    const now = this.ctx.currentTime;
    t.gain.gain.cancelScheduledValues(now);
    t.gain.gain.setTargetAtTime(0, now, 0.03);
    t.osc.stop(now + 0.2);
    window.setTimeout(() => t.gain.disconnect(), 400);
    this.emit();
  }

  outputInfo(): OutputInfo {
    const c = this.ctx;
    return { sampleRate: c?.sampleRate ?? null, maxChannelCount: c?.destination.maxChannelCount ?? null, baseLatencyMs: c ? Math.round((c.baseLatency || 0) * 1000) : null };
  }

  // ---------------------------------------------------------------- manual loops (hardware Loop In / Out / Reloop)

  setLoopIn(deck: DeckId, at?: number): void {
    const d = this.decks?.[deck];
    if (!d?.buffer) return;
    this.loopIn[deck] = at ?? d.position();
    this.emit();
  }

  setLoopOut(deck: DeckId, at?: number): boolean {
    const d = this.decks?.[deck];
    const start = this.loopIn[deck];
    if (!d?.buffer || start === null) return false;
    const end = Math.min(at ?? d.position(), d.duration);
    if (end - start < 0.05) return false;
    d.setLoop(start, end, null);
    this.lastManualLoop[deck] = { start, end };
    this.emit();
    return true;
  }

  /** Exits an active loop, or jumps back into the last manual loop. */
  reloop(deck: DeckId): void {
    const d = this.decks?.[deck];
    if (!d?.buffer) return;
    if (d.loop) d.exitLoop();
    else {
      const l = this.lastManualLoop[deck];
      if (!l) return;
      d.seek(l.start);
      d.setLoop(l.start, l.end, null);
    }
    this.emit();
  }

  // ---------------------------------------------------------------- deck control

  async load(deck: DeckId, trackId: string): Promise<void> {
    await this.init();
    const d = this.decks[deck];
    if (this.automation && (this.automation.from === deck || this.automation.to === deck)) {
      throw new Error(`Deck ${deck} is part of an active transition. Use TAKE OVER first.`);
    }
    if (d.playing && this.deckAudible(deck)) throw new Error(`Deck ${deck} is playing on air. Pause it or bring its fader down first.`);
    const p = d.load(trackId, `echolive-media://track/${encodeURIComponent(trackId)}`);
    this.emit();
    try {
      await p;
    } finally {
      this.emit();
    }
  }

  eject(deck: DeckId): void {
    const d = this.decks?.[deck];
    if (!d || d.playing) return;
    d.unload();
    this.emit();
  }

  deckAudible(deck: DeckId): boolean {
    const d = this.decks?.[deck];
    if (!d || !d.playing || d.previewing) return false; // a deck held on CUE is not on air yet
    const x = deck === 'A' ? Math.cos((this.crossfader * Math.PI) / 2) : Math.sin((this.crossfader * Math.PI) / 2);
    return d.gainValue * x > 0.05 && !this.muted && this.master > 0.01;
  }

  async togglePlay(deck: DeckId): Promise<void> {
    await this.init();
    const d = this.decks[deck];
    if (!d.buffer) return;
    if (d.previewing) d.previewing = false; // PLAY while CUE is held: the track goes on when CUE is let go
    else if (d.playing) d.pause();
    else {
      if (d.position() >= d.duration - 0.05) d.seek(d.cuePoint);
      d.play();
    }
    this.emit();
  }

  /** Starts a deck `delay` seconds from now at `from` in the file (quantized start). */
  playAt(deck: DeckId, delay: number, from: number): void {
    const d = this.decks?.[deck];
    if (!d?.buffer || !this.ctx) return;
    d.play(this.ctx.currentTime + Math.max(0, delay), from);
    this.emit();
  }

  /**
   * CUE pressed, as on the XDJ-RX. Playing: back to the CUE point and stop. Stopped somewhere else: the CUE point is
   * set here. Stopped on the CUE point: plays until cueRelease().
   */
  cue(deck: DeckId): void {
    const d = this.decks?.[deck];
    if (!d?.buffer) return;
    if (d.playing) {
      d.pause();
      d.seek(d.cuePoint);
    } else if (atCuePoint({ position: d.position(), cuePoint: d.cuePoint })) {
      d.play();
      d.previewing = true;
    } else d.cuePoint = d.position();
    this.emit();
  }

  /** CUE let go: a deck that played only while it was held goes back to the CUE point. */
  cueRelease(deck: DeckId): void {
    const d = this.decks?.[deck];
    if (!d?.previewing) return;
    d.previewing = false;
    d.pause();
    d.seek(d.cuePoint);
    this.emit();
  }

  /** Puts the CUE point somewhere in the track. A stopped deck goes there, so that CUE and PLAY start from it. */
  setCuePoint(deck: DeckId, sec: number): void {
    const d = this.decks?.[deck];
    if (!d?.buffer) return;
    d.cuePoint = Math.max(0, Math.min(sec, d.duration - 0.05));
    if (!d.playing) d.seek(d.cuePoint);
    this.emit();
  }

  seek(deck: DeckId, sec: number): void {
    this.decks?.[deck]?.seek(sec);
    this.emit();
  }

  setRate(deck: DeckId, rate: number): void {
    this.decks?.[deck]?.setRate(rate);
    this.emit();
  }

  setDeckGain(deck: DeckId, v: number): void {
    const d = this.decks?.[deck];
    if (!d || !this.ctx) return;
    this.keep(deck, 'gain');
    d.gainValue = Math.max(0, Math.min(1, v));
    d.fader.gain.cancelScheduledValues(this.ctx.currentTime);
    d.fader.gain.setTargetAtTime(d.gainValue, this.ctx.currentTime, 0.01);
    this.emit();
  }

  setTrim(deck: DeckId, db: number): void {
    const d = this.decks?.[deck];
    if (!d || !this.ctx) return;
    d.trimDb = Math.max(-12, Math.min(9, db));
    d.trim.gain.setTargetAtTime(dbToGain(d.trimDb), this.ctx.currentTime, 0.01);
    this.emit();
  }

  setEq(deck: DeckId, band: 'low' | 'mid' | 'high', db: number): void {
    const d = this.decks?.[deck];
    if (!d || !this.ctx) return;
    if (this.automation && band === 'low' && (this.automation.from === deck || this.automation.to === deck)) return; // owned by automation
    if (band === 'low') this.keep(deck, 'low');
    this.applyEq(d, band, db, 0.01);
    this.emit();
  }

  /** `tc` 0 sets it at once. Needed on a silent deck: its audio nodes sleep, and would glide only when it plays again. */
  private applyEq(d: Deck, band: 'low' | 'mid' | 'high', db: number, tc: number): void {
    const now = this.ctx!.currentTime;
    d.eqDb[band] = Math.max(EQ_KILL_DB, Math.min(6, db));
    d[band].gain.cancelScheduledValues(now);
    if (tc > 0) d[band].gain.setTargetAtTime(d.eqDb[band], now, tc);
    else d[band].gain.setValueAtTime(d.eqDb[band], now);
  }

  setFilter(deck: DeckId, v: number): void {
    const d = this.decks?.[deck];
    if (!d || !this.ctx) return;
    this.keep(deck, 'filter');
    // A filter the DJ grabs during a transition is theirs: the sweep stops there.
    if (this.automation) d.filterNode.frequency.cancelAndHoldAtTime(this.ctx.currentTime);
    this.applyFilter(d, v);
    this.emit();
  }

  private applyFilter(d: Deck, v: number, tc = 0.02): void {
    d.filterValue = Math.max(-1, Math.min(1, v));
    const now = this.ctx!.currentTime;
    const f = d.filterNode;
    const x = d.filterValue;
    const open = Math.abs(x) <= 0.03;
    // In the middle the filter keeps its type and just opens: changing type with a closed cutoff would click.
    const type = open ? (f.type as 'lowpass' | 'highpass') : x > 0 ? 'highpass' : 'lowpass';
    if (f.type !== type) {
      f.type = type;
      f.frequency.cancelScheduledValues(now);
      f.frequency.setValueAtTime(OPEN_HZ[type], now);
    }
    const hz = open ? OPEN_HZ[type] : x > 0 ? 20 + Math.pow(x, 2.2) * 6000 : Math.max(150, 20000 * Math.pow(1 + x, 2.5));
    const q = open ? 0.7 : 1.2;
    if (tc > 0) {
      f.frequency.setTargetAtTime(hz, now, tc);
      f.Q.setTargetAtTime(q, now, tc);
    } else {
      for (const p of [f.frequency, f.Q]) p.cancelScheduledValues(now);
      f.frequency.setValueAtTime(hz, now);
      f.Q.setValueAtTime(q, now);
    }
  }

  // ---------------------------------------------------------------- giving controls back after help

  /** The DJ set this control by hand: it stays where they put it. */
  private keep(deck: DeckId, c: 'low' | 'filter' | 'gain'): void {
    const b = this.borrowed[deck];
    if (b) delete b[c];
  }

  /** Bass and filter as the DJ has them, also while EchoLive has moved them. */
  home(deck: DeckId): { low: number; filter: number } {
    const d = this.decks[deck];
    const b = this.borrowed[deck];
    return { low: b?.low ?? d.eqDb.low, filter: b?.filter ?? d.filterValue };
  }

  /** Remembers the DJ's own settings before EchoLive changes them. They return when the mix is over. */
  private borrow(deck: DeckId, home: Pick<Borrowed, 'low' | 'filter' | 'gain'>, mixed: boolean): void {
    const b = (this.borrowed[deck] ??= { mixed, aloneSince: null });
    b.low ??= home.low;
    b.filter ??= home.filter;
    b.gain ??= home.gain;
    b.mixed ||= mixed;
    this.giveBackTimer ??= window.setInterval(() => this.giveBackTick(), GIVE_BACK_TICK * 1000);
  }

  /** Smart crossfader: moves bass or filter for the DJ until endAssist(). */
  assistMove(deck: DeckId, c: 'low' | 'filter', v: number): void {
    const d = this.decks?.[deck];
    if (!d || !this.ctx || this.automation) return;
    this.assisting = true;
    this.borrow(deck, { [c]: this.home(deck)[c] }, true);
    if (c === 'low') this.applyEq(d, 'low', v, 0.03);
    else this.applyFilter(d, v);
    this.emit();
  }

  endAssist(): void {
    this.assisting = false;
  }

  /** Stops automation on a deck without a jump: the controls take over the values that are heard now. */
  private hold(d: Deck, mixed: boolean): void {
    const now = this.ctx!.currentTime;
    const home = this.home(d.id);
    const gain = d.gainValue;
    for (const p of [d.low.gain, d.fader.gain, d.filterNode.frequency]) p.cancelAndHoldAtTime(now);
    d.eqDb.low = Math.max(EQ_KILL_DB, Math.min(6, d.low.gain.value));
    d.gainValue = Math.max(0, Math.min(1, d.fader.gain.value));
    this.applyFilter(d, filterPosition(d.filterNode));
    this.borrow(d.id, { ...home, gain }, mixed);
  }

  /** Puts everything EchoLive has moved back: at once where nobody hears it, slowly on the deck that is on air. */
  private giveBackTick(): void {
    if (!this.ctx || this.automation || this.assisting) return;
    const now = this.ctx.currentTime;
    const state = (d: Deck) => {
      const x = d.id === 'A' ? Math.cos((this.crossfader * Math.PI) / 2) : Math.sin((this.crossfader * Math.PI) / 2);
      const playing = d.playing && !d.previewing;
      return { playing, heard: playing && d.gainValue * x > 0.05 };
    };
    const st = { A: state(this.decks.A), B: state(this.decks.B) };
    const together = st.A.heard && st.B.heard;
    for (const id of ['A', 'B'] as DeckId[]) {
      const b = this.borrowed[id];
      if (!b) continue;
      if (together) b.mixed = true;
      b.aloneSince = together ? null : (b.aloneSince ?? now);
      const how = giveBack(st[id], st[id === 'A' ? 'B' : 'A'], b.mixed, b.aloneSince === null ? 0 : now - b.aloneSince);
      if (how === 'wait') continue;
      const d = this.decks[id];
      const share = how === 'now' ? Infinity : GIVE_BACK_TICK / GIVE_BACK_SEC;
      if (b.low !== undefined) {
        this.applyEq(d, 'low', stepTowards(d.eqDb.low, b.low, -EQ_KILL_DB * share), how === 'now' ? 0 : 0.03);
        if (d.eqDb.low === b.low) delete b.low;
      }
      if (b.filter !== undefined) {
        this.applyFilter(d, stepTowards(d.filterValue, b.filter, share), how === 'now' ? 0 : 0.02);
        if (d.filterValue === b.filter) delete b.filter;
      }
      // Volume never rises by itself on a deck that plays.
      if (b.gain !== undefined && (!d.playing || Math.abs(b.gain - d.gainValue) < 0.005)) {
        d.gainValue = b.gain;
        d.fader.gain.cancelScheduledValues(now);
        d.fader.gain.setValueAtTime(b.gain, now);
        delete b.gain;
      }
      if (b.low === undefined && b.filter === undefined && b.gain === undefined) this.borrowed[id] = null;
    }
    if (!this.borrowed.A && !this.borrowed.B && this.giveBackTimer !== null) {
      window.clearInterval(this.giveBackTimer);
      this.giveBackTimer = null;
    }
    this.emit();
  }

  /** Equal-power crossfader. x: 0 = deck A only, 1 = deck B only. */
  setCrossfader(x: number): void {
    if (this.automation) return; // automation owns the crossfader until TAKE OVER
    this.applyCrossfader(Math.max(0, Math.min(1, x)), 0.008);
    this.emit();
  }

  private applyCrossfader(x: number, tc: number): void {
    this.crossfader = x;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const a = Math.cos((x * Math.PI) / 2);
    const b = Math.sin((x * Math.PI) / 2);
    for (const [d, g] of [
      [this.decks.A, a],
      [this.decks.B, b]
    ] as const) {
      d.xfade.gain.cancelScheduledValues(now);
      if (tc > 0) d.xfade.gain.setTargetAtTime(g, now, tc);
      else d.xfade.gain.setValueAtTime(g, now);
    }
  }

  setMaster(v: number): void {
    this.master = Math.max(0, Math.min(1, v));
    if (this.ctx) this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.master, this.ctx.currentTime, 0.015);
    this.emit();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.setMaster(this.master);
  }

  /** MIC MOMENT: ducks the music by 8 dB with a gentle ramp. Microphone routing itself is not handled. */
  setMicDuck(on: boolean): void {
    this.micDuck = on;
    if (this.ctx) this.duckGain.gain.setTargetAtTime(on ? dbToGain(-8) : 1, this.ctx.currentTime, 0.25);
    this.emit();
  }

  // ---------------------------------------------------------------- loops (BUY TIME)

  /**
   * Starts a beat-grid loop containing the current position: `bars` long, repeated `passes` times,
   * then leaves the loop seamlessly at the loop end. Requires tempo and first-beat data.
   */
  startGridLoop(deck: DeckId, bpm: number, firstBeat: number, bars = 4, passes: number | null = 4): { start: number; end: number } | null {
    const d = this.decks?.[deck];
    if (!d?.buffer || !d.playing || !this.ctx) return null;
    const barLen = (4 * 60) / bpm;
    const pos = d.position();
    const k = Math.floor((pos - firstBeat) / barLen);
    let start = firstBeat + (k - bars + 1) * barLen;
    let end = firstBeat + (k + 1) * barLen;
    if (start < 0) {
      start = firstBeat + Math.max(0, k) * barLen;
      end = start + bars * barLen;
    }
    if (end > d.duration - 0.05 || end - start < 0.25) return null;
    d.setLoop(start, end, passes);
    this.scheduleLoopExit(deck);
    this.emit();
    return { start, end };
  }

  /**
   * Auto beat loop like the XDJ-RX pads: loops `beats` beats from the beat the playhead is on, until
   * the loop is left. Also becomes the loop RELOOP/EXIT jumps back to.
   */
  startBeatLoop(deck: DeckId, bpm: number, firstBeat: number, beats: number): { start: number; end: number } | null {
    const d = this.decks?.[deck];
    if (!d?.buffer || !this.ctx) return null;
    const beat = 60 / bpm;
    const start = Math.max(0, firstBeat + Math.floor((d.position() - firstBeat) / beat + 1e-6) * beat);
    const end = start + beats * beat;
    if (end > d.duration - 0.05) return null;
    d.setLoop(start, end, null);
    this.lastManualLoop[deck] = { start, end };
    this.scheduleLoopExit(deck);
    this.emit();
    return { start, end };
  }

  private scheduleLoopExit(deck: DeckId): void {
    const d = this.decks[deck];
    if (this.loopTimers[deck]) window.clearInterval(this.loopTimers[deck]!);
    this.loopTimers[deck] = window.setInterval(() => {
      if (!d.loop) {
        window.clearInterval(this.loopTimers[deck]!);
        this.loopTimers[deck] = null;
        return;
      }
      // Exit during the final pass so playback runs straight through the loop end.
      const done = d.loopWraps();
      if ((d.loop.passesLeft !== null && done >= d.loop.passesLeft - 1) || d.loop.exitPending) {
        const pos = d.position();
        const len = d.loop.end - d.loop.start;
        if (pos >= d.loop.start + len * 0.02 && pos < d.loop.end - 0.03) {
          d.exitLoop();
          this.emit();
        }
      }
    }, 25);
  }

  /**
   * Build-up: loops from the current bar line in shorter and shorter repeats for four bars, then plays on
   * from where it started. The audio node makes the jumps; the timer only changes the loop length early in
   * a repeat, so a late timer is never heard.
   */
  startBuildUp(deck: DeckId, bpm: number, firstBeat: number): boolean {
    const d = this.decks?.[deck];
    if (!d?.buffer || !d.playing || d.loop || this.buildUp) return false;
    const beat = 60 / bpm;
    const pos = d.position();
    const start = firstBeat + Math.floor((pos - firstBeat) / (4 * beat)) * 4 * beat;
    if (start < 0 || start + 4 * beat > d.duration - 0.05) return false;
    d.setLoop(start, start + 4 * beat, null);
    let loop = d.loop;
    let length = 4;
    let beats = (pos - start) / beat;
    let last = this.ctx!.currentTime;
    const timer = window.setInterval(() => {
      const b = this.buildUp;
      // Another loop, a jump, a stop or a new track: the DJ has taken over this deck.
      if (!b || d.loop !== loop || !d.playing) return this.stopBuildUp();
      const now = this.ctx!.currentTime;
      beats += ((now - last) * d.rate) / beat;
      last = now;
      const want = buildUpLength(beats, b.ending);
      if (want === null) {
        d.exitLoop();
        this.stopBuildUp();
      } else if (want < length && beats % length < want - 0.1) {
        length = want;
        d.setLoop(start, start + want * beat, null);
        loop = d.loop;
      }
    }, 20);
    this.buildUp = { deck, timer, ending: false };
    this.emit();
    return true;
  }

  /** Lets the track run on from the next bar line. */
  endBuildUp(): void {
    if (this.buildUp) this.buildUp.ending = true;
  }

  private stopBuildUp(): void {
    if (!this.buildUp) return;
    window.clearInterval(this.buildUp.timer);
    this.buildUp = null;
    this.emit();
  }

  /** Requests an exit at the end of the current loop pass (phrase-aligned for grid loops). */
  requestLoopExit(deck: DeckId): void {
    const d = this.decks?.[deck];
    if (d?.loop) {
      d.loop.exitPending = true;
      this.emit();
    }
  }

  extendLoop(deck: DeckId, passes: number): void {
    const d = this.decks?.[deck];
    if (d?.loop && d.loop.passesLeft !== null) {
      d.loop.passesLeft += passes;
      d.loop.exitPending = false;
      this.emit();
    }
  }

  /** TAKE OVER keeps an active loop running; the DJ chooses the exit. */
  holdLoop(deck: DeckId): void {
    const d = this.decks?.[deck];
    if (d?.loop) {
      d.loop.passesLeft = null;
      d.loop.exitPending = false;
    }
  }

  loopPassesDone(deck: DeckId): number {
    return this.decks?.[deck]?.loopWraps() ?? 0;
  }

  // ---------------------------------------------------------------- transitions (Assist)

  /**
   * Runs a prepared transition from `from` to `to`, starting at ctx time `startAt` (default: now + 50 ms).
   * The incoming deck starts at plan.inStartSec. Equal-power crossfade; smooth blends swap bass at bassSwapAt.
   * Returns the automation id. Nothing starts unless this is called explicitly.
   */
  async runTransition(
    from: DeckId,
    to: DeckId,
    plan: Pick<TransitionPlan, 'template' | 'durationSec' | 'bassSwapAt' | 'inStartSec'> & { fx?: TransitionFx; beatSec?: number | null },
    startAt?: number,
    label = 'Transition'
  ): Promise<number> {
    await this.init();
    const ctx = this.ctx!;
    const A = this.decks[from];
    const B = this.decks[to];
    if (!B.buffer) throw new Error(`Load a track on deck ${to} first.`);
    if (this.automation) throw new Error('Another automation is running. Use TAKE OVER first.');
    const t0 = Math.max(startAt ?? ctx.currentTime + 0.05, ctx.currentTime + 0.02);
    const dur = plan.template === 'cut' ? 0.03 : Math.max(0.5, plan.durationSec);
    const t1 = t0 + dur;
    const id = ++this.automationSeq;

    // incoming deck: full channel fader, start at its in-point exactly at t0
    this.endAssist();
    this.keep(to, 'gain');
    B.gainValue = Math.max(B.gainValue, 0.9);
    B.fader.gain.setValueAtTime(B.gainValue, ctx.currentTime);
    if (!A.gainValue) A.gainValue = 0.9;
    if (B.previewing) B.pause();
    if (!B.playing) B.play(t0, plan.inStartSec);
    // crossfader: from current position towards `to`
    const x0 = this.crossfader;
    const x1 = to === 'B' ? 1 : 0;
    const steps = 256;
    const curveA = new Float32Array(steps);
    const curveB = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const x = x0 + (x1 - x0) * (i / (steps - 1));
      curveA[i] = Math.cos((x * Math.PI) / 2);
      curveB[i] = Math.sin((x * Math.PI) / 2);
    }
    for (const [d, c] of [
      [this.decks.A, curveA],
      [this.decks.B, curveB]
    ] as const) {
      d.xfade.gain.cancelScheduledValues(ctx.currentTime);
      d.xfade.gain.setValueAtTime(d === this.decks.A ? Math.cos((x0 * Math.PI) / 2) : Math.sin((x0 * Math.PI) / 2), ctx.currentTime);
      d.xfade.gain.setValueCurveAtTime(c, t0, dur);
    }
    // bass swap for smooth blends (and bass drop: hard swap at the swap point)
    if (plan.template === 'smooth_blend' || plan.template === 'bass_drop') {
      const ts = t0 + dur * Math.max(0.1, Math.min(0.9, plan.bassSwapAt));
      B.low.gain.cancelScheduledValues(ctx.currentTime);
      B.low.gain.setValueAtTime(EQ_KILL_DB, ctx.currentTime);
      B.low.gain.setValueAtTime(EQ_KILL_DB, ts);
      const swap = plan.template === 'bass_drop' ? 0.02 : 0.12;
      B.low.gain.linearRampToValueAtTime(this.home(to).low, ts + swap);
      A.low.gain.cancelScheduledValues(ctx.currentTime);
      A.low.gain.setValueAtTime(A.eqDb.low, ts);
      A.low.gain.linearRampToValueAtTime(EQ_KILL_DB, ts + swap);
    }
    this.scheduleFx(A, B, plan.fx ?? presetFx(plan.template), t0, dur, plan.beatSec ?? null);
    this.automation = { id, kind: 'transition', label, startCtx: t0, endCtx: t1, from, to, template: plan.template };
    // completion: stop outgoing deck, give the DJ's settings back, crossfader now belongs to `to`
    const ms = (t1 - ctx.currentTime) * 1000 + 120;
    this.automationTimers.push(
      window.setTimeout(() => {
        if (this.automation?.id !== id) return;
        this.crossfader = x1;
        A.pause();
        this.stopFx(A, B);
        this.hold(A, true);
        this.hold(B, true);
        this.automation = null;
        this.clearTimers();
        this.giveBackTick();
        this.emit();
      }, ms)
    );
    this.emit();
    return id;
  }

  /** Automates filter sweeps, echo-out and brake for a transition from A (outgoing) to B (incoming). */
  private scheduleFx(A: Deck, B: Deck, fx: TransitionFx, t0: number, dur: number, beatSec: number | null): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const f = { ...NO_FX, ...fx };
    if (dur < 0.2) return; // a cut has no room for effects
    const t1 = t0 + dur;
    const depth = (v: number) => Math.max(0.05, Math.min(1, v));
    if (f.outFilter !== 'off') {
      const fn = A.filterNode;
      fn.frequency.cancelScheduledValues(now);
      fn.type = f.outFilter;
      fn.Q.setValueAtTime(1.1, now);
      if (f.outFilter === 'highpass') {
        // Open until the transition starts; an unset cutoff would mute the track while it waits for the bar.
        const open = A.filterValue > 0.03 ? fn.frequency.value : 20;
        fn.frequency.setValueAtTime(open, now);
        fn.frequency.setValueAtTime(open, t0);
        fn.frequency.exponentialRampToValueAtTime(200 + 2800 * depth(f.outFilterAmount), t1);
      } else {
        const open = A.filterValue < -0.03 ? fn.frequency.value : 22000;
        fn.frequency.setValueAtTime(open, now);
        fn.frequency.setValueAtTime(open, t0);
        fn.frequency.exponentialRampToValueAtTime(Math.max(180, 22000 * Math.pow(1 - depth(f.outFilterAmount), 2.5)), t1);
      }
    }
    if (f.inFilter !== 'off') {
      const fn = B.filterNode;
      fn.frequency.cancelScheduledValues(now);
      fn.type = f.inFilter;
      fn.Q.setValueAtTime(1.1, now);
      if (f.inFilter === 'lowpass') {
        fn.frequency.setValueAtTime(Math.max(180, 22000 * Math.pow(1 - depth(f.inFilterAmount), 2.5)), now);
        fn.frequency.setValueAtTime(Math.max(180, 22000 * Math.pow(1 - depth(f.inFilterAmount), 2.5)), t0);
        fn.frequency.exponentialRampToValueAtTime(22000, t1);
      } else {
        fn.frequency.setValueAtTime(200 + 2800 * depth(f.inFilterAmount), now);
        fn.frequency.setValueAtTime(200 + 2800 * depth(f.inFilterAmount), t0);
        fn.frequency.exponentialRampToValueAtTime(20, t1);
      }
    }
    if (f.echoOut) {
      const beat = beatSec && beatSec > 0.2 && beatSec < 1.5 ? beatSec : 0.5;
      A.echoDelay.delayTime.setValueAtTime(Math.min(3.9, beat * (f.echoBeats || 0.75)), now);
      A.echoFeedback.gain.setValueAtTime(Math.max(0, Math.min(0.85, f.echoFeedback)), now);
      const te = t0 + dur * 0.5;
      A.echoSend.gain.cancelScheduledValues(now);
      A.echoSend.gain.setValueAtTime(0, te);
      A.echoSend.gain.linearRampToValueAtTime(0.8, te + dur * 0.25);
      // Channel closes at the end; the echo tail keeps ringing from the master.
      A.echoSend.gain.setValueAtTime(0.8, t1 - 0.05);
      A.echoSend.gain.linearRampToValueAtTime(0, t1 + 0.05);
    }
    if (f.brake && A.source) {
      const len = Math.max(0.3, Math.min(dur, f.brakeSec || 1.2));
      const tb = t1 - len;
      const r = A.source.playbackRate;
      r.cancelScheduledValues(now);
      r.setValueAtTime(A.rate, tb);
      r.linearRampToValueAtTime(0.02, t1);
    }
  }

  /** Ends echo and brake after a transition or TAKE OVER. */
  private stopFx(...decks: Deck[]): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const d of decks) {
      d.echoSend.gain.cancelScheduledValues(now);
      d.echoSend.gain.setValueAtTime(d.echoSend.gain.value, now);
      d.echoSend.gain.linearRampToValueAtTime(0, now + 0.05);
      if (d.source) {
        d.source.playbackRate.cancelScheduledValues(now);
        d.source.playbackRate.setValueAtTime(d.rate, now);
      }
    }
  }

  /** CLEAN EXIT without a next track: low-pass sweep + fader fade over `seconds`, then pause. */
  fadeOut(deck: DeckId, seconds = 8, label = 'Clean exit'): number {
    if (!this.ctx) throw new Error('Enable audio first.');
    if (this.automation) throw new Error('Another automation is running. Use TAKE OVER first.');
    const ctx = this.ctx;
    const d = this.decks[deck];
    const t0 = ctx.currentTime + 0.02;
    const t1 = t0 + seconds;
    const id = ++this.automationSeq;
    d.fader.gain.cancelScheduledValues(ctx.currentTime);
    d.fader.gain.setValueAtTime(d.gainValue, t0);
    d.fader.gain.linearRampToValueAtTime(0, t1);
    this.endAssist();
    const from = d.filterValue < -0.03 ? d.filterNode.frequency.value : 20000;
    d.filterNode.type = 'lowpass';
    d.filterNode.frequency.cancelScheduledValues(ctx.currentTime);
    d.filterNode.frequency.setValueAtTime(from, ctx.currentTime);
    d.filterNode.frequency.setValueAtTime(from, t0);
    d.filterNode.frequency.exponentialRampToValueAtTime(180, t1);
    this.automation = { id, kind: 'fade_out', label, startCtx: t0, endCtx: t1, from: deck, to: deck, template: 'equal_power' };
    this.automationTimers.push(
      window.setTimeout(() => {
        if (this.automation?.id !== id) return;
        d.pause();
        this.hold(d, false);
        this.automation = null;
        this.clearTimers();
        this.giveBackTick();
        this.emit();
      }, seconds * 1000 + 120)
    );
    this.emit();
    return id;
  }

  /** Quick bass swap between two playing decks over ~1 beat. */
  bassSwap(from: DeckId, to: DeckId, seconds = 0.5): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const A = this.decks[from];
    const B = this.decks[to];
    this.borrow(from, { low: this.home(from).low }, false);
    this.keep(to, 'low');
    A.low.gain.cancelScheduledValues(now);
    A.low.gain.setValueAtTime(A.low.gain.value, now);
    A.low.gain.linearRampToValueAtTime(EQ_KILL_DB, now + seconds);
    A.eqDb.low = EQ_KILL_DB;
    B.low.gain.cancelScheduledValues(now);
    B.low.gain.setValueAtTime(B.low.gain.value, now);
    B.low.gain.linearRampToValueAtTime(0, now + seconds);
    B.eqDb.low = 0;
    this.emit();
  }

  automationProgress(): number {
    if (!this.automation || !this.ctx) return 0;
    const { startCtx, endCtx } = this.automation;
    return Math.max(0, Math.min(1, (this.ctx.currentTime - startCtx) / Math.max(0.001, endCtx - startCtx)));
  }

  private clearTimers(): void {
    for (const t of this.automationTimers) window.clearTimeout(t);
    this.automationTimers = [];
  }

  /**
   * TAKE OVER: cancels active and pending automation, holding every automated parameter at its current
   * audible value. Manual controls are re-synced to those values so the next move starts from there.
   * Bass and filter go back to the DJ's own settings when the two tracks no longer play together.
   * Cancelled automation never restarts by itself. Active loops are kept (the DJ chooses the exit).
   */
  takeOver(): { cancelled: boolean; crossfader: number } {
    const ctx = this.ctx;
    const hadAutomation = !!this.automation;
    this.clearTimers();
    if (!ctx) return { cancelled: false, crossfader: this.crossfader };
    const now = ctx.currentTime;
    if (this.automation) {
      const a = this.automation;
      const p = this.automationProgress();
      // If the transition had not started yet, the incoming deck was scheduled: stop it silently.
      if (a.kind === 'transition' && p <= 0 && now < a.startCtx) {
        this.decks[a.to].pause();
      }
      const x1 = a.to === 'B' ? 1 : 0;
      const x0 = this.crossfader;
      const x = now < a.startCtx ? x0 : x0 + (x1 - x0) * p;
      for (const d of [this.decks.A, this.decks.B]) d.xfade.gain.cancelAndHoldAtTime(now);
      // Echo and brake stop. Bass, filter and volume stay as they sound now and go back once the mix is over.
      if (a.kind === 'transition') this.stopFx(this.decks[a.from], this.decks[a.to]);
      for (const id of new Set([a.from, a.to])) this.hold(this.decks[id], a.kind === 'transition');
      this.crossfader = a.kind === 'fade_out' ? x0 : x;
    }
    if (this.buildUp) {
      // A stutter of half a beat is nothing to hold on to: let the track play.
      this.decks[this.buildUp.deck].exitLoop();
      this.stopBuildUp();
    }
    for (const id of ['A', 'B'] as DeckId[]) this.holdLoop(id);
    this.automation = null;
    this.lastTakeover = performance.now();
    this.emit();
    return { cancelled: hadAutomation, crossfader: this.crossfader };
  }

  // ---------------------------------------------------------------- snapshot

  snapshot(): EngineSnapshot {
    const deckSnap = (d: Deck | undefined, id: DeckId): DeckSnapshot =>
      d
        ? {
            id,
            trackId: d.trackId,
            loaded: !!d.buffer,
            loading: d.loading,
            error: d.error,
            playing: d.playing,
            previewing: d.previewing,
            position: d.position(),
            duration: d.duration,
            rate: d.rate,
            cuePoint: d.cuePoint,
            loop: d.loop ? { ...d.loop } : null,
            gain: d.gainValue,
            trim: d.trimDb,
            eq: { ...d.eqDb },
            filter: d.filterValue,
            level: d.level(),
            pfl: d.pfl
          }
        : { id, trackId: null, loaded: false, loading: false, error: null, playing: false, previewing: false, position: 0, duration: 0, rate: 1, cuePoint: 0, loop: null, gain: 1, trim: 0, eq: { low: 0, mid: 0, high: 0 }, filter: 0, level: 0, pfl: false };
    let cueMeter = 0;
    if (this.ctx && this.cueAnalyser) {
      this.cueAnalyser.getFloatTimeDomainData(this.cueMeterBuf);
      for (let i = 0; i < this.cueMeterBuf.length; i++) cueMeter = Math.max(cueMeter, Math.abs(this.cueMeterBuf[i]));
    }
    let masterLevel = 0;
    if (this.ctx && this.masterAnalyser) {
      this.masterAnalyser.getFloatTimeDomainData(this.meterBuf);
      for (let i = 0; i < this.meterBuf.length; i++) masterLevel = Math.max(masterLevel, Math.abs(this.meterBuf[i]));
    }
    const p = this.automationProgress();
    let xf = this.crossfader;
    const decks = { A: deckSnap(this.decks?.A, 'A'), B: deckSnap(this.decks?.B, 'B') };
    // While automation runs, report where its controls really are, so they move on screen.
    if (this.automation && this.ctx && this.ctx.currentTime >= this.automation.startCtx) {
      for (const id of [this.automation.from, this.automation.to]) {
        const d = this.decks[id];
        decks[id].eq.low = Math.max(EQ_KILL_DB, Math.min(6, d.low.gain.value));
        decks[id].gain = Math.max(0, Math.min(1, d.fader.gain.value));
        decks[id].filter = filterPosition(d.filterNode);
      }
    }
    if (this.automation && this.automation.kind === 'transition' && this.ctx && this.ctx.currentTime >= this.automation.startCtx) {
      const x1 = this.automation.to === 'B' ? 1 : 0;
      xf = this.crossfader + (x1 - this.crossfader) * p;
    }
    return {
      ready: this.ready,
      state: this.ctx?.state ?? 'none',
      crossfader: xf,
      master: this.master,
      muted: this.muted,
      micDuck: this.micDuck,
      decks,
      automation: this.automation ? { ...this.automation } : null,
      automationProgress: p,
      buildUp: this.buildUp?.deck ?? null,
      lastTakeover: this.lastTakeover,
      masterLevel: Math.min(1, masterLevel),
      sinkId: this.sinkId,
      outputLatencyMs: this.ctx ? Math.round(((this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0)) * 1000) : null,
      cue: { mode: this.cueMode, sinkId: this.cueSinkId, active: this.cueActive, error: this.cueError, level: this.cueLevel, meter: Math.min(1, cueMeter) },
      testTone: this.tone?.target ?? null,
      output: this.outputInfo()
    };
  }
}

export const engine = new AudioEngine();

// Exposed for automated interface tests (read-only use).
(window as unknown as { __echoliveEngine?: AudioEngine }).__echoliveEngine = engine;
