import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Track, ValueSource } from '@shared/types';

// ---------------------------------------------------------------- formatting

export function fmtTime(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '--:--';
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

export function fmtBpm(t: Pick<Track, 'bpm'> | null | undefined): string {
  return t?.bpm ? t.bpm.toFixed(t.bpm % 1 ? 1 : 0) : 'UNKNOWN';
}

export function fmtBytes(n: number): string {
  if (n > 1e9) return `${(n / 1e9).toFixed(2)} GB`;
  if (n > 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  return `${Math.round(n / 1e3)} kB`;
}

export const SOURCE_LABEL: Record<ValueSource, string> = {
  unknown: 'UNKNOWN',
  imported: 'IMPORTED',
  estimated: 'ESTIMATED',
  analyzed: 'ANALYZED',
  confirmed: 'CONFIRMED',
  manual: 'MANUAL'
};

const SOURCE_COLOR: Record<ValueSource, string> = {
  unknown: 'text-slate-500 border-slate-600/40',
  imported: 'text-sky-300 border-sky-400/40',
  estimated: 'text-amber-300 border-amber-400/40',
  analyzed: 'text-emerald-300 border-emerald-400/40',
  confirmed: 'text-emerald-200 border-emerald-300/60',
  manual: 'text-[#D8B56A] border-[#D8B56A]/50'
};

export function SourceBadge({ source, confidence }: { source: ValueSource; confidence?: number | null }) {
  return (
    <span
      title={confidence !== null && confidence !== undefined ? `Confidence ${(confidence * 100).toFixed(0)}%` : undefined}
      className={`text-[7px] font-mono px-1 py-px rounded border ${SOURCE_COLOR[source]}`}
    >
      {SOURCE_LABEL[source]}
      {confidence !== null && confidence !== undefined ? ` ${(confidence * 100).toFixed(0)}%` : ''}
    </span>
  );
}

export function Unknown({ label = 'UNKNOWN' }: { label?: string }) {
  return <span className="unknown">{label}</span>;
}

// ---------------------------------------------------------------- controls from the design

export const CATEGORY_CLASS: Record<string, string> = {
  SAFETY: 'glass-cat-safety',
  MIXING: 'glass-cat-mixing',
  CREATIVE: 'glass-cat-creative',
  ENERGY: 'glass-cat-energy',
  SHOW: 'glass-cat-show',
  AUTOPILOT: 'glass-cat-autopilot'
};

export const CATEGORY_HEX: Record<string, string> = {
  SAFETY: '#10B981',
  MIXING: '#0EA5E9',
  CREATIVE: '#A855F7',
  ENERGY: '#F97316',
  SHOW: '#EC4899',
  AUTOPILOT: '#D8B56A'
};

export function RotaryKnob({
  label,
  value,
  accent = '#0EA5E9',
  onChange,
  bipolar = false,
  title
}: {
  label: string;
  value: number; // -1..1
  accent?: string;
  onChange: (v: number) => void;
  bipolar?: boolean;
  title?: string;
}) {
  const start = useRef({ y: 0, v: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    start.current = { y: e.clientY, v: value };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!(e.target as HTMLElement).hasPointerCapture(e.pointerId)) return;
    const dy = start.current.y - e.clientY;
    onChange(Math.max(-1, Math.min(1, start.current.v + dy / (e.shiftKey ? 220 : 70))));
  };
  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={-1}
        aria-valuemax={1}
        aria-valuenow={Number(value.toFixed(2))}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onDoubleClick={() => onChange(0)}
        onWheel={(e) => onChange(Math.max(-1, Math.min(1, value - Math.sign(e.deltaY) * 0.05)))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') onChange(Math.min(1, value + 0.05));
          if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') onChange(Math.max(-1, value - 0.05));
          if (e.key === '0') onChange(0);
        }}
        title={title ?? `${label}: drag vertically, scroll, or double-click to reset`}
        className="relative w-8 h-8 rounded-full bg-gradient-to-b from-[#171E2B] to-[#080B12] border border-white/15 cursor-ns-resize flex items-center justify-center shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_3px_8px_rgba(0,0,0,0.7)] touch-none"
      >
        <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke={bipolar && value < -0.05 ? '#0EA5E9' : bipolar && value > 0.05 ? '#EC4899' : accent}
            strokeWidth="2"
            strokeDasharray={94}
            strokeDashoffset={94 - Math.abs(value) * 42}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute w-0.5 h-3 bg-white origin-bottom rounded-full shadow-[0_0_5px_#fff] pointer-events-none" style={{ bottom: '50%', transform: `rotate(${value * 135}deg)` }} />
      </div>
      <span className="text-[8px] font-mono tracking-wider text-slate-400">{label}</span>
    </div>
  );
}

export function LedVuMeter({ level, heightClass = 'h-16' }: { level: number; heightClass?: string }) {
  const segs = 10;
  // perceptual scale: map peak (linear) to dB-ish segments, -40 dB..0 dB
  const db = level > 0 ? 20 * Math.log10(level) : -100;
  const active = Math.max(0, Math.min(segs, Math.round(((db + 40) / 40) * segs)));
  return (
    <div className={`flex flex-col-reverse gap-0.5 ${heightClass} justify-between py-0.5`} aria-hidden>
      {Array.from({ length: segs }).map((_, i) => {
        const lit = i < active;
        const color = i >= 9 ? '#EF4444' : i >= 7 ? '#F59E0B' : '#10B981';
        return <span key={i} className="w-1.5 flex-1 rounded-xs" style={{ backgroundColor: lit ? color : 'rgba(255,255,255,0.08)', boxShadow: lit ? `0 0 6px ${color}` : 'none' }} />;
      })}
    </div>
  );
}

export type PadState = 'AVAILABLE' | 'SUGGESTED' | 'ARMED' | 'ACTIVE' | 'UNAVAILABLE';

export function CheatPadButton({
  title,
  subtitle,
  category,
  state = 'AVAILABLE',
  progress = 0,
  activeMeta = '',
  unavailableReason = '',
  onClick,
  onDoubleClick,
  compact = false,
  big = false,
  testId
}: {
  title: string;
  subtitle: string;
  category: string;
  state?: PadState;
  progress?: number;
  activeMeta?: string;
  unavailableReason?: string;
  onClick?: () => void;
  onDoubleClick?: () => void;
  compact?: boolean;
  big?: boolean;
  testId?: string;
}) {
  const accent = CATEGORY_HEX[category] || '#D8B56A';
  const catCls = CATEGORY_CLASS[category] || 'glass-cat-autopilot';
  const filled = Math.round(progress * 10);
  const unavailable = state === 'UNAVAILABLE';
  return (
    <button
      data-testid={testId}
      onClick={unavailable ? undefined : onClick}
      onDoubleClick={unavailable ? undefined : onDoubleClick}
      aria-disabled={unavailable}
      title={unavailable ? unavailableReason : subtitle}
      className={`glass-btn-3d ${catCls} relative text-left rounded-xl flex flex-col justify-between transition-all ${big ? 'p-4 min-h-[120px]' : compact ? 'p-2 min-h-[66px]' : 'p-3 min-h-[88px]'} ${
        state === 'SUGGESTED' ? 'state-suggested' : ''
      } ${state === 'ARMED' ? 'state-armed' : ''} ${state === 'ACTIVE' ? 'state-active is-pressed' : ''} ${unavailable ? 'opacity-40 grayscale cursor-not-allowed' : ''}`}
    >
      <div className="flex items-center justify-between w-full gap-1 z-10">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accent, boxShadow: `0 0 8px ${accent}` }} />
        {state === 'SUGGESTED' && <span className="text-[7px] font-mono px-1.5 py-0.5 rounded-full border border-white/30 bg-white/10 text-white">SUGGESTED</span>}
        {state === 'ARMED' && <span className="text-[7px] font-mono px-1.5 py-0.5 rounded-full border border-pink-300/50 bg-pink-500/20 text-white">ARMED</span>}
        {state === 'ACTIVE' && (
          <svg className="w-3.5 h-3.5 -rotate-90" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2.5" />
            <circle cx="12" cy="12" r="9" fill="none" stroke={accent} strokeWidth="2.5" strokeDasharray={56.5} strokeDashoffset={56.5 * (1 - Math.max(0.12, progress))} strokeLinecap="round" />
          </svg>
        )}
      </div>
      <div className="z-10 mt-1 min-w-0">
        <div className={`font-display tracking-wider text-white leading-tight ${big ? 'text-xl' : compact ? 'text-[10px]' : 'text-sm'}`}>{title}</div>
        {unavailable ? (
          <div className="text-[8px] font-mono text-slate-300 mt-0.5 line-clamp-2">{unavailableReason || 'Unavailable'}</div>
        ) : state === 'ACTIVE' ? (
          <div className="mt-1 space-y-1">
            <div className="text-[8px] font-mono text-white/90 truncate">{activeMeta || subtitle}</div>
            <div className="flex items-center gap-0.5">
              {Array.from({ length: 10 }).map((_, i) => (
                <span key={i} className="h-1 flex-1 rounded-full" style={{ backgroundColor: i < filled ? accent : 'rgba(255,255,255,0.14)' }} />
              ))}
            </div>
          </div>
        ) : (
          <div className={`${big ? 'text-[11px]' : 'text-[8px]'} text-slate-300/80 mt-0.5 truncate`}>{subtitle}</div>
        )}
      </div>
    </button>
  );
}

// ---------------------------------------------------------------- layout helpers

export function Panel({ title, right, children, className = '', bodyClass = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`glass-panel rounded-2xl flex flex-col min-h-0 ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2 border-b border-white/[0.06]">
          <h2 className="font-display text-[12px] tracking-[0.18em] text-white/90 truncate">{title}</h2>
          <div className="flex items-center gap-1.5 shrink-0">{right}</div>
        </header>
      )}
      <div className={`flex-1 min-h-0 ${bodyClass}`}>{children}</div>
    </section>
  );
}

export function Btn({
  children,
  onClick,
  cat,
  active,
  disabled,
  title,
  className = '',
  testId,
  size = 'sm'
}: {
  children: ReactNode;
  onClick?: () => void;
  cat?: string;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
  testId?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const pad = size === 'xs' ? 'px-1.5 py-0.5 text-[9px]' : size === 'sm' ? 'px-2.5 py-1 text-[10px]' : size === 'md' ? 'px-3.5 py-2 text-xs' : 'px-5 py-3 text-sm';
  return (
    <button
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`glass-btn-3d glass-btn-sm rounded-lg font-mono inline-flex items-center justify-center gap-1.5 ${pad} ${cat ? CATEGORY_CLASS[cat] : ''} ${active ? 'is-pressed text-white' : 'text-slate-200'} ${className}`}
    >
      {children}
    </button>
  );
}

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-[8vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className={`glass-panel rounded-2xl w-[92vw] ${wide ? 'max-w-5xl' : 'max-w-xl'} max-h-[80vh] flex flex-col`}>
        <header className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h2 className="font-display tracking-[0.16em] text-sm">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-auto p-4">{children}</div>
      </div>
    </div>
  );
}

export function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`Rating ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} disabled={!onChange} onClick={() => onChange?.(i === value ? 0 : i)} className={`text-[11px] leading-none ${i <= value ? 'text-[#D8B56A]' : 'text-white/15'} ${onChange ? 'hover:text-[#D8B56A]' : ''}`}>
          ★
        </button>
      ))}
    </span>
  );
}

/** Fixed-row virtualised list for large libraries. */
export function VirtualList<T>({ items, rowHeight, render, className = '', overscan = 8, testId }: { items: T[]; rowHeight: number; render: (item: T, index: number) => ReactNode; className?: string; overscan?: number; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(0);
  const [height, setHeight] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    setHeight(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  const first = Math.max(0, Math.floor(scroll / rowHeight) - overscan);
  const last = Math.min(items.length, Math.ceil((scroll + height) / rowHeight) + overscan);
  return (
    <div ref={ref} data-testid={testId} className={`overflow-auto relative ${className}`} onScroll={(e) => setScroll((e.target as HTMLDivElement).scrollTop)}>
      <div style={{ height: items.length * rowHeight, position: 'relative' }}>
        {items.slice(first, last).map((it, i) => (
          <div key={first + i} style={{ position: 'absolute', top: (first + i) * rowHeight, left: 0, right: 0, height: rowHeight }}>
            {render(it, first + i)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProgressBar({ value, color = '#0EA5E9' }: { value: number; color?: string }) {
  return (
    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  );
}
