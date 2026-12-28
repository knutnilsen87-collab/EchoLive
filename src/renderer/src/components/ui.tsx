import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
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

/** Camelot key (e.g. "8A") as a coloured pill. Each wheel position gets its own hue so keys can be told apart at a glance; B keys are lighter than A keys. */
export function KeyBadge({ k, className = '' }: { k: string | null | undefined; className?: string }) {
  const m = /^(\d{1,2})([AB])$/i.exec((k ?? '').trim());
  const n = m ? Number(m[1]) : 0;
  if (!m || n < 1 || n > 12) {
    return <span className={`inline-block min-w-[3rem] text-center font-mono text-[13px] text-slate-500 ${className}`}>{k || '—'}</span>;
  }
  const hue = ((n - 1) * 30 + 160) % 360;
  const minor = m[2].toUpperCase() === 'A';
  return (
    <span
      className={`inline-block min-w-[3rem] rounded-md border px-1.5 py-px text-center font-mono text-[13px] font-semibold ${className}`}
      style={{
        color: `hsl(${hue} 90% ${minor ? 72 : 82}%)`,
        background: `hsl(${hue} 70% ${minor ? 40 : 55}% / 0.22)`,
        borderColor: `hsl(${hue} 80% 60% / 0.55)`
      }}
    >
      {n}
      {m[2].toUpperCase()}
    </span>
  );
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
  manual: 'text-[#C9A66B] border-[#C9A66B]/50'
};

export function SourceBadge({ source, confidence }: { source: ValueSource; confidence?: number | null }) {
  return (
    <span
      title={confidence !== null && confidence !== undefined ? `Confidence ${(confidence * 100).toFixed(0)}%` : undefined}
      className={`text-[11px] font-mono font-medium tracking-wide px-1.5 py-px rounded-md border ${SOURCE_COLOR[source]}`}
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
  AUTOPILOT: '#C9A66B'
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
        className="relative w-9 h-9 rounded-full bg-[radial-gradient(circle_at_50%_30%,#2a2f38,#121419_70%)] border border-white/[0.12] cursor-ns-resize flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_10px_rgba(0,0,0,0.65)] touch-none hover:border-white/25 transition-colors"
      >
        <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="2.5" />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke={bipolar && value < -0.05 ? '#38BDF8' : bipolar && value > 0.05 ? '#F472B6' : accent}
            strokeWidth="2.5"
            strokeDasharray={94}
            strokeDashoffset={94 - Math.abs(value) * 42}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute w-[2px] h-3 bg-[#f5f1e8] origin-bottom rounded-full pointer-events-none" style={{ bottom: '50%', transform: `rotate(${value * 135}deg)` }} />
      </div>
      <span className="text-[11px] font-semibold tracking-[0.08em] text-slate-500">{label}</span>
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
        const color = i >= 9 ? '#F87171' : i >= 7 ? '#FBBF24' : '#34D399';
        return <span key={i} className="w-1.5 flex-1 rounded-[2px] transition-colors duration-75" style={{ backgroundColor: lit ? color : 'rgba(255,255,255,0.06)', boxShadow: lit ? `0 0 5px ${color}66` : 'none' }} />;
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
  const accent = CATEGORY_HEX[category] || '#C9A66B';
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
      className={`glass-btn-3d ${catCls} relative text-left rounded-2xl flex flex-col justify-between ${big ? 'p-5 min-h-[120px]' : compact ? 'px-3 py-2.5 min-h-[66px]' : 'px-3.5 py-3 min-h-[88px]'} ${
        state === 'SUGGESTED' ? 'state-suggested' : ''
      } ${state === 'ARMED' ? 'state-armed' : ''} ${state === 'ACTIVE' ? 'state-active is-pressed' : ''} ${unavailable ? '!bg-white/[0.02] !border-white/[0.05] opacity-60 saturate-0 cursor-not-allowed' : ''}`}
    >
      <div className="flex items-center justify-between w-full gap-1 z-10">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accent, boxShadow: `0 0 10px ${accent}aa` }} />
        {state === 'SUGGESTED' && <span className="text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded-full gold-metal text-[#1a1408]">SUGGESTED</span>}
        {state === 'ARMED' && <span className="text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded-full bg-pink-400 text-[#1a0a12]">ARMED</span>}
        {state === 'ACTIVE' && (
          <svg className="w-3.5 h-3.5 -rotate-90" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2.5" />
            <circle cx="12" cy="12" r="9" fill="none" stroke={accent} strokeWidth="2.5" strokeDasharray={56.5} strokeDashoffset={56.5 * (1 - Math.max(0.12, progress))} strokeLinecap="round" />
          </svg>
        )}
      </div>
      <div className="z-10 mt-1 min-w-0">
        <div className={`font-display tracking-[0.04em] text-white leading-tight ${big ? 'text-[22px]' : compact ? 'text-[14px]' : 'text-[15px]'}`}>{title}</div>
        {unavailable ? (
          <div className="text-[12px] text-slate-400 mt-0.5 line-clamp-2 leading-snug">{unavailableReason || 'Unavailable'}</div>
        ) : state === 'ACTIVE' ? (
          <div className="mt-1 space-y-1">
            <div className="text-[12px] font-mono text-white/90 truncate">{activeMeta || subtitle}</div>
            <div className="flex items-center gap-0.5">
              {Array.from({ length: 10 }).map((_, i) => (
                <span key={i} className="h-1 flex-1 rounded-full" style={{ backgroundColor: i < filled ? accent : 'rgba(255,255,255,0.14)' }} />
              ))}
            </div>
          </div>
        ) : (
          <div className={`${big ? 'text-[15px]' : 'text-[12px]'} text-slate-400 mt-0.5 truncate`}>{subtitle}</div>
        )}
      </div>
    </button>
  );
}

// ---------------------------------------------------------------- layout helpers

export function Panel({ title, right, children, className = '', bodyClass = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`glass-panel rounded-[20px] flex flex-col min-h-0 ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-3 border-b border-white/[0.05]">
          <h2 className="font-display text-[13px] uppercase tracking-[0.14em] text-slate-300 truncate">{title}</h2>
          <div className="flex items-center gap-2 shrink-0">{right}</div>
        </header>
      )}
      <div className={`flex-1 min-h-0 ${bodyClass}`}>{children}</div>
    </section>
  );
}

function holdHandlers(onHold: (down: boolean) => void) {
  const up = () => onHold(false);
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      onHold(true);
    },
    onPointerUp: up,
    onPointerCancel: up,
    onKeyDown: (e: ReactKeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) onHold(true);
    },
    onKeyUp: up,
    onBlur: up
  };
}

export function Btn({
  children,
  onClick,
  onHold,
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
  /** For a button that works while it is held: true when pressed, false when let go. Replaces onClick. */
  onHold?: (down: boolean) => void;
  cat?: string;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
  testId?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const pad = size === 'xs' ? 'h-7 px-2 text-[12px] rounded-lg' : size === 'sm' ? 'h-8 px-3 text-[13px] rounded-lg' : size === 'md' ? 'h-10 px-4 text-[14px] rounded-xl' : 'h-12 px-6 text-[16px] rounded-xl';
  return (
    <button
      data-testid={testId}
      onClick={onClick}
      {...(onHold && holdHandlers(onHold))}
      disabled={disabled}
      title={title}
      className={
        cat === 'primary'
          ? `whitespace-nowrap inline-flex items-center justify-center gap-2 font-semibold ${pad} gold-metal text-[#1a1408] shadow-[0_10px_28px_-10px_rgba(201,166,107,0.8)] hover:brightness-110 active:translate-y-px transition-all disabled:opacity-40 ${className}`
          : `glass-btn-3d glass-btn-sm whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${pad} ${cat ? CATEGORY_CLASS[cat.toUpperCase()] ?? CATEGORY_CLASS[cat] ?? '' : ''} ${active ? 'is-pressed text-white' : 'text-slate-200'} ${className}`
      }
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
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-start justify-center pt-[8vh] animate-[fadeIn_.18s_ease-out]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className={`glass-panel rounded-3xl w-[92vw] ${wide ? 'max-w-5xl' : 'max-w-xl'} max-h-[80vh] flex flex-col shadow-[0_40px_80px_-20px_rgba(0,0,0,0.9)]`}>
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
          <h2 className="font-display text-[18px] tracking-tight">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors">
            <X className="w-4 h-4" />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-auto p-6">{children}</div>
      </div>
    </div>
  );
}

export function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`Rating ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} disabled={!onChange} onClick={() => onChange?.(i === value ? 0 : i)} className={`text-[14px] leading-none ${i <= value ? 'text-[#C9A66B]' : 'text-white/15'} ${onChange ? 'hover:text-[#C9A66B]' : ''}`}>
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
      <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  );
}
