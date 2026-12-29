import { useEffect, useRef, useState } from 'react';
import type { CuePoint, WaveformData } from '@shared/types';
import { api } from '../store/store';

// Waveforms are drawn from analysed audio (peaks / RMS / low band per 20 ms). Never synthesised.

const cache = new Map<string, WaveformData | null>();
const pending = new Map<string, Promise<WaveformData | null>>();

export function invalidateWaveform(id: string): void {
  cache.delete(id);
}

export function useWaveform(trackId: string | null | undefined, analysisState?: string): WaveformData | null | undefined {
  const [data, setData] = useState<WaveformData | null | undefined>(trackId ? cache.get(trackId) : null);
  useEffect(() => {
    if (!trackId) {
      setData(null);
      return;
    }
    if (cache.has(trackId) && cache.get(trackId)) {
      setData(cache.get(trackId));
      return;
    }
    let alive = true;
    setData(undefined);
    let p = pending.get(trackId);
    if (!p) {
      p = api.waveform(trackId);
      pending.set(trackId, p);
    }
    void p.then((w) => {
      pending.delete(trackId);
      cache.set(trackId, w);
      if (alive) setData(w);
    });
    return () => {
      alive = false;
    };
  }, [trackId, analysisState]);
  return data;
}

interface Props {
  data: WaveformData | null | undefined;
  position?: number; // seconds
  duration?: number;
  height?: number;
  cues?: CuePoint[];
  markers?: Array<{ sec: number; color: string; label?: string }>;
  region?: { start: number; end: number; color: string } | null;
  loop?: { start: number; end: number } | null;
  onSeek?: (sec: number) => void;
  /** zoom window in seconds; when set the view scrolls around the playhead */
  windowSec?: number;
  accent?: string;
  className?: string;
  emptyLabel?: string;
}

export function Waveform({ data, position = 0, duration, height = 56, cues, markers, region, loop, onSeek, windowSec, accent = '#0EA5E9', className = '', emptyLabel }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dur = duration || data?.durationSec || 0;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!data || !dur) return;
    const t0 = windowSec ? position - windowSec / 2 : 0;
    const span = windowSec ?? dur;
    const x = (sec: number) => ((sec - t0) / span) * w;
    const mid = h / 2;
    // region (planned transition zone)
    if (region) {
      g.fillStyle = region.color;
      g.fillRect(x(region.start), 0, Math.max(1, x(region.end) - x(region.start)), h);
    }
    if (loop) {
      g.fillStyle = 'rgba(16,185,129,0.18)';
      g.fillRect(x(loop.start), 0, Math.max(1, x(loop.end) - x(loop.start)), h);
    }
    const pps = data.pointsPerSecond;
    for (let px = 0; px < w; px++) {
      const secA = t0 + (px / w) * span;
      const secB = t0 + ((px + 1) / w) * span;
      if (secB < 0 || secA > dur) continue;
      const i0 = Math.max(0, Math.floor(secA * pps));
      const i1 = Math.min(data.peaks.length, Math.max(i0 + 1, Math.ceil(secB * pps)));
      let pk = 0;
      let rm = 0;
      let lo = 0;
      for (let i = i0; i < i1; i++) {
        pk = Math.max(pk, data.peaks[i] ?? 0);
        rm = Math.max(rm, data.rms[i] ?? 0);
        lo = Math.max(lo, data.lows[i] ?? 0);
      }
      const played = secA < position;
      const ph = pk * (h / 2 - 1);
      const rh = rm * (h / 2 - 1);
      // low-band dominance shifts colour toward accent purple
      const lowMix = Math.min(1, lo * 1.3);
      g.fillStyle = played ? 'rgba(148,163,184,0.35)' : `rgba(${Math.round(14 + lowMix * 154)},${Math.round(165 - lowMix * 80)},${Math.round(233 + lowMix * 14)},0.55)`;
      g.fillRect(px, mid - ph, 1, ph * 2);
      g.fillStyle = played ? 'rgba(226,232,240,0.55)' : 'rgba(255,255,255,0.85)';
      g.fillRect(px, mid - rh, 1, rh * 2);
    }
    for (const m of markers ?? []) {
      g.fillStyle = m.color;
      g.fillRect(x(m.sec), 0, 2, h);
    }
    for (const cue of cues ?? []) {
      g.fillStyle = cue.kind === 'hot' ? '#F97316' : cue.kind === 'loop' ? '#10B981' : '#EF4444';
      const cx = x(cue.positionSec);
      g.beginPath();
      g.moveTo(cx - 4, 0);
      g.lineTo(cx + 4, 0);
      g.lineTo(cx, 6);
      g.fill();
    }
    // playhead
    const phx = x(position);
    g.fillStyle = accent;
    g.shadowColor = accent;
    g.shadowBlur = 6;
    g.fillRect(phx - 1, 0, 2, h);
    g.shadowBlur = 0;
  });

  return (
    <div className={`relative ${className}`} style={{ height }}>
      <canvas
        ref={ref}
        className={`w-full h-full block ${onSeek && data ? 'cursor-pointer' : ''}`}
        onClick={(e) => {
          if (!onSeek || !dur) return;
          const r = (e.target as HTMLCanvasElement).getBoundingClientRect();
          const f = (e.clientX - r.left) / r.width;
          const t0 = windowSec ? position - windowSec / 2 : 0;
          onSeek(Math.max(0, Math.min(dur, t0 + f * (windowSec ?? dur))));
        }}
      />
      {!data && (
        <div className="absolute inset-0 flex items-center justify-center text-[12px] font-mono text-slate-500">
          {data === undefined ? 'LOADING WAVEFORM…' : (emptyLabel ?? 'WAVEFORM NOT ANALYSED YET')}
        </div>
      )}
    </div>
  );
}
