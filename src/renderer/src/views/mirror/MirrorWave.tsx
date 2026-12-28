import { useEffect, useRef } from 'react';
import type { CuePoint, WaveformData } from '@shared/types';

// Waveforms in the colours of the XDJ-RX mirror, drawn from the analysed audio only.
// Zoom: bass amber, the rest blue, loudness white. Overview: quiet parts blue, loud parts red.

const CUE_COLORS = ['#FF9D2E', '#B7BEC8', '#3D9BFF', '#FF4B55'];
export const cueColor = (slot: number | null) => CUE_COLORS[(slot ?? 1) % CUE_COLORS.length];

function fit(c: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number; dpr: number } | null {
  const g = c.getContext('2d');
  if (!g) return null;
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h, dpr };
}

const maxIn = (a: ArrayLike<number>, i0: number, i1: number) => {
  let m = 0;
  for (let i = Math.max(0, i0); i < Math.min(a.length, i1); i++) if (a[i] > m) m = a[i];
  return m;
};

/** Loudest peak of a track, so quiet masters fill the display too. */
const peakOf = new WeakMap<WaveformData, number>();
function topPeak(d: WaveformData): number {
  let p = peakOf.get(d);
  if (p === undefined) peakOf.set(d, (p = Math.max(0.05, maxIn(d.peaks, 0, d.peaks.length))));
  return p;
}

const Empty = ({ data, label }: { data: WaveformData | null | undefined; label: string }) => (
  <span className="absolute inset-0 flex items-center justify-center text-[15px] text-slate-400">{data === undefined ? 'Loading waveform…' : label}</span>
);

interface ZoomProps {
  data: WaveformData | null | undefined;
  position: number;
  duration: number;
  bpm: number | null;
  firstBeat: number | null;
  loop: { start: number; end: number } | null;
  /** How much of the bass and of the rest gets through EQ and filter; null draws the track as it is. */
  bands: { low: number; rest: number; bright: number } | null;
  height: number;
  windowSec?: number;
  emptyLabel: string;
}

export function ZoomWave({ data, position, duration, bpm, firstBeat, loop, bands, height, windowSec = 5, emptyLabel }: ZoomProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const f = ref.current && fit(ref.current);
    if (!f || !data) return;
    const { g, w, h } = f;
    const t0 = position - windowSec / 2;
    const mid = h / 2;
    const x = (sec: number) => ((sec - t0) / windowSec) * w;
    if (loop) {
      g.fillStyle = 'rgba(255,176,46,.2)';
      g.fillRect(x(loop.start), 0, x(loop.end) - x(loop.start), h);
    }
    const pps = data.pointsPerSecond;
    const amp = (mid - 7) / topPeak(data);
    // One bar per analysed point, so the shape stands still while it scrolls.
    const step = Math.max(1, Math.round((windowSec * pps) / w));
    const bar = Math.max(1, (step / pps / windowSec) * w * 0.8);
    for (let i = Math.max(0, Math.floor((t0 * pps) / step) * step); i < Math.min(data.peaks.length, (t0 + windowSec) * pps); i += step) {
      const px = x(i / pps);
      const peak = maxIn(data.peaks, i, i + step) * amp;
      const bass = Math.min(peak, maxIn(data.lows, i, i + step) * amp);
      // Without a separate treble curve the part above the bass is what the bass does not explain.
      const lo = bands ? Math.min(amp, bass * bands.low) : bass;
      const pk = bands ? Math.min(amp, Math.max(lo, (peak - bass * 0.7) * bands.rest + lo * 0.7)) : peak;
      const rm = maxIn(data.rms, i, i + step) * amp * (peak > 0 ? pk / peak : 0);
      g.fillStyle = bands && bands.bright < 0.5 ? '#234a86' : '#2f74e6';
      g.fillRect(px, mid - pk, bar, pk * 2);
      g.fillStyle = '#d79a3c';
      g.fillRect(px, mid - Math.min(lo, pk), bar, Math.min(lo, pk) * 2);
      g.fillStyle = 'rgba(255,255,255,.8)';
      g.fillRect(px, mid - rm * 0.35, bar, rm * 0.7);
    }
    if (bpm && firstBeat !== null) {
      const beat = 60 / bpm;
      for (let k = Math.max(0, Math.ceil((t0 - firstBeat) / beat)); firstBeat + k * beat < Math.min(duration, t0 + windowSec); k++) {
        const bx = x(firstBeat + k * beat);
        const bar4 = k % 4 === 0;
        g.fillStyle = bar4 ? '#ff4b55' : 'rgba(255,255,255,.75)';
        g.fillRect(bx - 1, 0, 2, bar4 ? 8 : 6);
        g.fillRect(bx - 1, h - (bar4 ? 8 : 6), 2, bar4 ? 8 : 6);
        g.fillStyle = 'rgba(255,255,255,.16)';
        g.fillRect(bx - 0.5, 0, 1, h);
      }
    }
    g.fillStyle = '#fff';
    g.shadowColor = '#000';
    g.shadowBlur = 5;
    g.fillRect(w / 2 - 1.5, 0, 3, h);
    g.shadowBlur = 0;
  });
  return (
    <div className="relative min-w-0 flex-1" style={{ height }}>
      <canvas ref={ref} className="block h-full w-full" />
      {!data && <Empty data={data} label={emptyLabel} />}
    </div>
  );
}

interface OverviewProps {
  data: WaveformData | null | undefined;
  position: number;
  duration: number;
  cues: CuePoint[];
  region: { start: number; end: number } | null;
  loop: { start: number; end: number } | null;
  height: number;
}

const FLAG = 17;

export function OverviewWave({ data, position, duration, cues, region, loop, height }: OverviewProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cache = useRef<{ key: WaveformData; w: number; h: number; img: HTMLCanvasElement } | null>(null);
  useEffect(() => {
    const f = ref.current && fit(ref.current);
    if (!f || !data || !duration) return;
    const { g, w, h, dpr } = f;
    const base = h - 4;
    // The whole track is thousands of points: draw it once and reuse the picture.
    if (!cache.current || cache.current.key !== data || cache.current.w !== w * dpr || cache.current.h !== h * dpr) {
      const img = document.createElement('canvas');
      img.width = Math.round(w * dpr);
      img.height = Math.round(h * dpr);
      const o = img.getContext('2d')!;
      o.scale(dpr, dpr);
      const n = data.peaks.length;
      const top = Math.max(0.01, maxIn(data.rms, 0, n));
      for (let px = 0; px < w; px += 1.5) {
        const i0 = Math.floor((px / w) * n);
        const i1 = Math.max(i0 + 1, Math.ceil(((px + 1.5) / w) * n));
        const loud = maxIn(data.rms, i0, i1) / top;
        const bh = Math.max(1, (maxIn(data.peaks, i0, i1) / topPeak(data)) * (base - FLAG));
        const heat = Math.max(0, Math.min(1, (loud - 0.35) / 0.45));
        o.fillStyle = `rgb(${Math.round(52 + heat * 178)},${Math.round(112 - heat * 24)},${Math.round(200 - heat * 128)})`;
        o.fillRect(px, base - bh, 1.2, bh);
        o.fillStyle = heat > 0.5 ? '#e7a052' : '#a9c4ee';
        o.fillRect(px, base - bh, 1.2, Math.max(1, bh * 0.22));
      }
      cache.current = { key: data, w: w * dpr, h: h * dpr, img };
    }
    const x = (sec: number) => (sec / duration) * w;
    const band = (r: { start: number; end: number }, color: string) => {
      g.fillStyle = color;
      g.fillRect(x(r.start), FLAG, Math.max(2, x(r.end) - x(r.start)), base - FLAG);
    };
    g.drawImage(cache.current.img, 0, 0, w, h);
    g.fillStyle = 'rgba(4,6,10,.55)';
    g.fillRect(0, FLAG, x(position), base - FLAG);
    if (region) band(region, 'rgba(201,166,107,.4)');
    if (loop) band(loop, 'rgba(255,176,46,.4)');
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.fillRect(0, base, w, 1.5);
    g.font = '700 12px Inter, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const cue of cues) {
      const cx = Math.max(8, Math.min(w - 8, x(cue.positionSec)));
      g.fillStyle = cueColor(cue.slot);
      g.fillRect(cx - 7.5, 0, 15, 14);
      g.fillRect(cx - 0.75, 14, 1.5, base - 14);
      g.fillStyle = '#0b0d10';
      g.fillText(cue.kind === 'hot' && cue.slot !== null ? ('ABCDEFGH'[cue.slot] ?? '') : 'M', cx, 7.8);
    }
    g.fillStyle = '#fff';
    g.fillRect(x(position) - 1.5, 6, 3, h - 6);
  });
  return (
    <div className="relative min-w-0 flex-1" style={{ height }}>
      <canvas ref={ref} className="block h-full w-full" />
    </div>
  );
}
