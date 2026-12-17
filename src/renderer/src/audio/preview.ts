// Library / transport preview player. Streams the file (range requests) instead of decoding it fully,
// so browsing the library stays light. Independent from the two performance decks.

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
}

type Listener = (s: PreviewState) => void;

class PreviewPlayer {
  private el = new Audio();
  private listeners = new Set<Listener>();
  state: PreviewState = { trackId: null, playing: false, position: 0, duration: 0, volume: 0.8, muted: false, error: null, queue: [], index: -1 };
  onTrackStarted: ((id: string) => void) | null = null;

  constructor() {
    this.el.preload = 'auto';
    this.el.volume = this.state.volume;
    const sync = () => this.set({ playing: !this.el.paused, position: this.el.currentTime, duration: Number.isFinite(this.el.duration) ? this.el.duration : this.state.duration });
    this.el.addEventListener('timeupdate', sync);
    this.el.addEventListener('play', sync);
    this.el.addEventListener('pause', sync);
    this.el.addEventListener('loadedmetadata', sync);
    this.el.addEventListener('ended', () => {
      sync();
      void this.next();
    });
    this.el.addEventListener('error', () => this.set({ playing: false, error: 'This file could not be played (missing or unsupported format).' }));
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
  }

  async play(trackId: string, queue?: string[]): Promise<void> {
    const q = queue && queue.includes(trackId) ? queue : this.state.queue.includes(trackId) ? this.state.queue : [trackId];
    this.set({ trackId, queue: q, index: q.indexOf(trackId), error: null, position: 0, duration: 0 });
    this.el.src = `echolive-media://track/${encodeURIComponent(trackId)}`;
    try {
      await this.el.play();
      this.onTrackStarted?.(trackId);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') this.set({ error: 'Playback could not start.' });
    }
  }

  toggle(): void {
    if (!this.state.trackId) return;
    if (this.el.paused) void this.el.play();
    else this.el.pause();
  }

  pause(): void {
    this.el.pause();
  }

  stop(): void {
    this.el.pause();
    this.el.currentTime = 0;
    this.set({ playing: false, position: 0 });
  }

  restart(): void {
    this.el.currentTime = 0;
    if (this.el.paused) void this.el.play();
  }

  seek(sec: number): void {
    if (!this.state.trackId) return;
    this.el.currentTime = Math.max(0, Math.min(sec, this.state.duration || sec));
    this.set({ position: this.el.currentTime });
  }

  async next(): Promise<void> {
    const i = this.state.index + 1;
    if (i < this.state.queue.length) await this.play(this.state.queue[i]);
    else this.set({ playing: false });
  }

  async prev(): Promise<void> {
    if (this.el.currentTime > 3) return this.restart();
    const i = this.state.index - 1;
    if (i >= 0) await this.play(this.state.queue[i]);
  }

  setVolume(v: number): void {
    this.el.volume = Math.max(0, Math.min(1, v));
    this.set({ volume: this.el.volume });
  }

  setMuted(m: boolean): void {
    this.el.muted = m;
    this.set({ muted: m });
  }
}

export const preview = new PreviewPlayer();
