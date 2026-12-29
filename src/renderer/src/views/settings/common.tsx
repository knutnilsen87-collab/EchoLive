import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { ReadyState } from '@core/hardware/readiness';
import type { MappingStatus } from '@core/midi/mapping';
import { midi } from '../../midi/manager';
import { useHw } from '../../midi/hwStore';
import { api, useStore } from '../../store/store';

/** Re-renders when the MIDI manager reports a change (throttled to 100 ms by the manager). */
export function useMidi(): number {
  return useSyncExternalStore(
    (cb) => midi.subscribe(cb),
    () => midi.version
  );
}

const READY_STYLE: Record<ReadyState, string> = {
  READY: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30',
  WARNING: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
  BLOCKED: 'bg-red-500/15 text-red-300 border-red-500/40',
  'NOT TESTED': 'bg-white/5 text-slate-300 border-white/15',
  'NOT APPLICABLE': 'bg-transparent text-slate-500 border-white/10'
};

export function ReadyBadge({ state }: { state: ReadyState }) {
  return <span className={`inline-block shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[12px] tracking-wider ${READY_STYLE[state]}`}>{state}</span>;
}

const MAP_STYLE: Record<MappingStatus, string> = {
  DOCUMENTED: 'bg-sky-400/10 text-sky-300 border-sky-400/30',
  DETECTED: 'bg-white/5 text-slate-200 border-white/20',
  LEARNED: 'bg-[#C9A66B]/10 text-[#C9A66B] border-[#C9A66B]/40',
  VERIFIED: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/40',
  UNSUPPORTED: 'bg-transparent text-slate-500 border-white/10'
};

export function MapBadge({ status }: { status: MappingStatus }) {
  return <span className={`inline-block shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[12px] tracking-wider ${MAP_STYLE[status]}`}>{status}</span>;
}

/** Horizontal peak meter, -48..0 dBFS. */
export function HMeter({ level, label }: { level: number; label: string }) {
  const db = level > 0 ? 20 * Math.log10(level) : -100;
  const pct = Math.max(0, Math.min(100, ((db + 48) / 48) * 100));
  const color = db > -3 ? '#EF4444' : db > -12 ? '#F59E0B' : '#22D3EE';
  return (
    <div className="flex items-center gap-2">
      <span className="label w-20 shrink-0">{label}</span>
      <div className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-75" style={{ width: `${pct}%`, backgroundColor: color, boxShadow: `0 0 8px ${color}` }} />
      </div>
      <span className="w-14 shrink-0 text-right font-mono text-[13px] text-slate-300">{db <= -100 ? '−∞' : `${db.toFixed(0)} dB`}</span>
    </div>
  );
}

export function Card({ title, right, children, className = '', accent }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; accent?: 'cyan' | 'magenta' }) {
  const bar = accent === 'cyan' ? 'before:bg-[#C9A66B]/70' : accent === 'magenta' ? 'before:bg-fuchsia-400/70' : 'before:bg-transparent';
  return (
    <section className={`glass-panel relative overflow-hidden rounded-[20px] before:absolute before:left-0 before:top-0 before:h-full before:w-[3px] ${bar} ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-2 border-b border-white/[0.05] px-5 pb-3 pt-4">
          <h2 className="font-display text-[13px] uppercase tracking-[0.14em] text-slate-300">{title}</h2>
          <div className="flex shrink-0 items-center gap-1.5">{right}</div>
        </header>
      )}
      <div className="space-y-3 p-5 text-[15px] text-slate-200">{children}</div>
    </section>
  );
}

/** Primary action button: larger hit area than the compact Btn. */
export function Action({ children, onClick, disabled, testId, tone = 'cyan', title }: { children: ReactNode; onClick?: () => void; disabled?: boolean; testId?: string; tone?: 'cyan' | 'magenta' | 'neutral' | 'danger'; title?: string }) {
  const t =
    tone === 'cyan'
      ? 'border-[#C9A66B]/40 bg-[#C9A66B]/10 text-[#F3DDA6] hover:bg-[#C9A66B]/20'
      : tone === 'magenta'
        ? 'border-fuchsia-300/40 bg-fuchsia-400/10 text-fuchsia-100 hover:bg-fuchsia-400/20'
        : tone === 'danger'
          ? 'border-red-400/40 bg-red-500/10 text-red-100 hover:bg-red-500/20'
          : 'border-white/15 bg-white/[0.04] text-slate-100 hover:bg-white/[0.08]';
  return (
    <button data-testid={testId} title={title} onClick={onClick} disabled={disabled} className={`inline-flex min-h-[36px] items-center justify-center gap-2 rounded-xl border px-4 py-2 font-display text-[15px] tracking-[0.02em] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${t}`}>
      {children}
    </button>
  );
}

export function Row({ k, v, mono = true }: { k: string; v: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="label w-36 shrink-0">{k}</span>
      <span className={`min-w-0 break-words ${mono ? 'font-mono text-[14px]' : ''} text-slate-200`}>{v}</span>
    </div>
  );
}

/** Loads Windows device inventories once (and on demand). */
export function useHardwareScans(): { scanPnp: () => Promise<void>; scanAudio: () => Promise<void>; busy: boolean } {
  const [busy, setBusy] = useState(false);
  const toast = useStore((s) => s.toast);
  const scanPnp = async () => {
    setBusy(true);
    try {
      useHw.setState({ pnp: await api.scanHardware() });
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const scanAudio = async () => {
    setBusy(true);
    try {
      const [audio, outputs] = await Promise.all([api.scanAudio(), navigator.mediaDevices.enumerateDevices().then((l) => l.filter((d) => d.kind === 'audiooutput'))]);
      useHw.setState({ audio, outputs });
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { scanPnp, scanAudio, busy };
}

/** Runs the initial read-only scans when Settings opens for the first time in this app run. */
export function useInitialScans(): void {
  const { scanPnp, scanAudio } = useHardwareScans();
  useEffect(() => {
    const s = useHw.getState();
    if (!s.pnp) void scanPnp();
    if (!s.audio) void scanAudio();
    if (!s.disk) void api.diskSpace().then((disk) => useHw.setState({ disk }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
