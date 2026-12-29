// Library / transport preview player. Streams the file (range requests) instead of decoding it fully,
// so browsing the library stays light. Independent from the two performance decks.

import type { Track } from '@shared/types';
import { planAudition, type AuditionPlan } from '@core/smart/audition';

export interface PreviewState {
  trackId: string | null;
  playing: boolean;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  error: string | null;
  queue: string[];
  index: number;
  /** "Hear the transition" is loading or playing. */
  audition: { fromId: string; toId: string; loading: boolean } | null;
}

type Listener = (s: PreviewState) => void;

const mediaUrl = (id: string) => `echolive-media://track/${encodeURIComponent(id)}`;

/** The few seconds of a file that a transition needs, so whole decoded tracks are not kept in memory. */
interface Clip {
  buffer: AudioBuffer;
  from: number;
}

class PreviewPlayer {
  private el = new Audio();
  private listeners = new Set<Listener>();
  state: PreviewState = { trackId: null, playing: false, position: 0, duration: 0, volume: 0.8, muted: false, error: null, queue: [], index: -1, audition: null };
  onTrackStarted: ((id: string) => void) | null = null;

  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private sink = '';
  private token = 0; // a new play, stop or transition cancels a transition that is still loading
  private stopClips: (() => void) | null = null;
  private lastOut: { key: string; clip: Clip } | null = null;

  constructor() {
    this.el.preload = 'auto';
    this.el.volume = this.state.volume;
    const sync = () => !this.state.audition && this.set({ playing: !this.el.paused, position: this.el.currentTime, duration: Number.isFinite(this.el.duration) ? this.el.duration : this.state.duration });
    this.el.addEventListener('timeupdate', sync);
    this.el.addEventListener('play', sync);
    this.el.addEventListener('pause', sync);
    this.el.addEventListener('loadedmetadata', sync);
    this.el.addEventListener('ended', () => {
      if (this.state.audition) return;
      sync();
      void this.next();
    });
    this.el.addEventListener('error', () => !this.state.audition && this.set({ playing: false, error: 'This file could not be played (missing or unsupported format).' }));
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    l(this.state);
    return () => this.listeners.delete(l);
  }

  private set(p: Partial<PreviewState>): void {
    this.state = { ...this.state, ...p };
    for (const l of this.listeners) l(this.state);
  }

  async setSink(id: string): Promise<void> {
    const el = this.el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (el.setSinkId) await el.setSinkId(id);
    this.sink = id;
    await this.applySink();
  }

  private async applySink(): Promise<void> {
    const c = this.ctx as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (c?.setSinkId) await c.setSinkId(this.sink);
  }

  private async clip(id: string, from: number, length: number): Promise<Clip> {
    const res = await fetch(mediaUrl(id));
    if (!res.ok) throw new Error('File not available');
    const full = await this.ctx!.decodeAudioData(await res.arrayBuffer());
    const start = Math.max(0, Math.min(full.length - 1, Math.floor(from * full.sampleRate)));
    const n = Math.min(full.length - start, Math.ceil(length * full.sampleRate));
    const buffer = this.ctx!.createBuffer(full.numberOfChannels, n, full.sampleRate);
    for (let ch = 0; ch < full.numberOfChannels; ch++) buffer.copyToChannel(full.getChannelData(ch).subarray(start, start + n), ch);
    return { buffer, from: start / full.sampleRate };
  }

  /** Plays the end of `a` blended into the start of `b`, in tempo and on the beat when both are analysed. */
  async playTransition(a: Track, b: Track): Promise<void> {
    this.cancelAudition();
    const token = ++this.token;
    this.set({ audition: { fromId: a.id, toId: b.id, loading: true }, trackId: a.id, queue: [a.id, b.id], index: 0, playing: false, position: 0, duration: a.durationSec, error: null });
    this.el.pause();
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.connect(this.ctx.destination);
        await this.applySink().catch(() => undefined); // a missing device falls back to the system default
      }
      await this.ctx.resume();
      const plan = planAudition(a, b);
      const key = `${a.id}:${plan.outFrom}:${plan.lead + plan.overlap}`;
      const out = this.lastOut?.key === key ? this.lastOut.clip : await this.clip(a.id, plan.outFrom, plan.lead + plan.overlap);
      this.lastOut = { key, clip: out };
      if (token !== this.token) return;
      const inn = await this.clip(b.id, plan.inFrom, (plan.overlap + plan.tail) * plan.inRate);
      if (token !== this.token) return;
      this.startClips(a, b, out, inn, plan);
    } catch {
      if (token !== this.token) return;
      this.set({ audition: null, playing: false, error: 'This transition could not be played (missing or unsupported format).' });
    }
  }

  private startClips(a: Track, b: Track, out: Clip, inn: Clip, plan: AuditionPlan): void {
    const ctx = this.ctx!;
    this.applyVolume();
    const t0 = ctx.currentTime + 0.05;
    const blend = t0 + plan.lead;
    const mid = blend + plan.overlap / 2;
    const end = blend + plan.overlap + plan.tail;
    const channel = (clip: Clip, trimDb: number) => {
      const src = ctx.createBufferSource();
      src.buffer = clip.buffer;
      const low = ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 200;
      const gain = ctx.createGain();
      const trim = ctx.createGain();
      trim.gain.value = Math.pow(10, trimDb / 20);
      src.connect(low).connect(gain).connect(trim).connect(this.out!);
      return { src, low, gain };
    };
    // Bring the louder track down to the quieter one, never up, so nothing distorts.
    const diff = a.rmsDb !== null && b.rmsDb !== null ? a.rmsDb - b.rmsDb : 0;
    const A = channel(out, Math.max(-10, Math.min(0, -diff)));
    const B = channel(inn, Math.max(-10, Math.min(0, diff)));
    B.src.playbackRate.value = plan.inRate;
    const curve = (f: (x: number) => number) => Float32Array.from({ length: 33 }, (_, i) => f(i / 32));
    A.gain.gain.setValueCurveAtTime(curve((x) => Math.cos((x * Math.PI) / 2)), blend, plan.overlap);
    B.gain.gain.setValueCurveAtTime(curve((x) => Math.sin((x * Math.PI) / 2)), blend, plan.overlap);
    if (plan.onBeat) {
      // Only one bass at a time: they swap in the middle of the blend.
      A.low.gain.setValueAtTime(0, mid);
      A.low.gain.linearRampToValueAtTime(-26, mid + 0.1);
      B.low.gain.setValueAtTime(-26, t0);
      B.low.gain.setValueAtTime(-26, mid);
      B.low.gain.linearRampToValueAtTime(0, mid + 0.1);
    }
    A.src.start(t0);
    B.src.start(blend);
    this.out!.gain.setValueAtTime(this.level(), end - 0.6);
    this.out!.gain.linearRampToValueAtTime(0, end);
    this.set({ audition: { fromId: a.id, toId: b.id, loading: false }, playing: true });
    const tick = () => {
      const now = ctx.currentTime;
      if (now >= end) return this.cancelAudition();
      const second = now >= mid;
      this.set(
        second
          ? { trackId: b.id, index: 1, duration: b.durationSec, position: inn.from + (now - blend) * plan.inRate }
          : { trackId: a.id, index: 0, duration: a.durationSec, position: out.from + Math.max(0, now - t0) }
      );
    };
    const timer = window.setInterval(tick, 100);
    tick();
    this.stopClips = () => {
      window.clearInterval(timer);
      A.src.stop();
      B.src.stop();
    };
  }

  /** Ends a transition and leaves the normal player paused where it stopped, so Play continues from there. */
  private cancelAudition(): void {
    if (!this.state.audition) return;
    this.token++;
    this.stopClips?.();
    this.stopClips = null;
    const { trackId, position } = this.state;
    if (trackId) {
      this.el.src = mediaUrl(trackId);
      this.el.currentTime = position;
    }
    this.set({ audition: null, playing: false });
  }

  private level(): number {
    return this.state.muted ? 0 : this.state.volume;
  }

  private applyVolume(): void {
    if (!this.out || !this.ctx) return;
    this.out.gain.cancelScheduledValues(0);
    this.out.gain.setValueAtTime(this.level(), this.ctx.currentTime);
  }

  async play(trackId: string, queue?: string[]): Promise<void> {
    this.cancelAudition();
    const q = queue && queue.includes(trackId) ? queue : this.state.queue.includes(trackId) ? this.state.queue : [trackId];
    this.set({ trackId, queue: q, index: q.indexOf(trackId), error: null, position: 0, duration: 0 });
    this.el.src = mediaUrl(trackId);
    try {
      await this.el.play();
      this.onTrackStarted?.(trackId);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') this.set({ error: 'Playback could not start.' });
    }
  }

  toggle(): void {
    if (this.state.audition) return this.cancelAudition();
    if (!this.state.trackId) return;
    if (this.el.paused) void this.el.play();
    else this.el.pause();
  }

  pause(): void {
    this.cancelAudition();
    this.el.pause();
  }

  stop(): void {
    this.cancelAudition();
    this.el.pause();
    this.el.currentTime = 0;
    this.set({ playing: false, position: 0 });
  }

  restart(): void {
    this.cancelAudition();
    this.el.currentTime = 0;
    if (this.el.paused) void this.el.play();
  }

  seek(sec: number): void {
    if (!this.state.trackId) return;
    this.cancelAudition();
    this.el.currentTime = Math.max(0, Math.min(sec, this.state.duration || sec));
    this.set({ position: this.el.currentTime });
  }

  async next(): Promise<void> {
    this.cancelAudition();
    const i = this.state.index + 1;
    if (i < this.state.queue.length) await this.play(this.state.queue[i]);
    else this.set({ playing: false });
  }

  async prev(): Promise<void> {
    this.cancelAudition();
    if (this.el.currentTime > 3) return this.restart();
    const i = this.state.index - 1;
    if (i >= 0) await this.play(this.state.queue[i]);
  }

  setVolume(v: number): void {
    this.el.volume = Math.max(0, Math.min(1, v));
    this.set({ volume: this.el.volume });
    this.applyVolume();
  }

  setMuted(m: boolean): void {
    this.el.muted = m;
    this.set({ muted: m });
    this.applyVolume();
  }
}

export const preview = new PreviewPlayer();
