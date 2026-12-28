import { useEffect, useMemo, useState } from 'react';
import { api, useStore } from '../store/store';
import { Panel } from '../components/ui';

// Intelligence = reports from real local data only: sessions, approved connections, library stats.

type Session = Awaited<ReturnType<typeof api.listSessions>>[number];
type Ev = Awaited<ReturnType<typeof api.sessionEvents>>[number];

export function IntelView() {
  const { tracks, byId } = useStore();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [events, setEvents] = useState<Ev[]>([]);
  const [conns, setConns] = useState<Array<{ from: string; to: string }>>([]);

  useEffect(() => {
    void api.listSessions().then((s) => {
      setSessions(s);
      if (s[0]) setSel(s[0].id);
    });
    void api.approvedConnections().then(setConns);
  }, []);
  useEffect(() => {
    if (sel) void api.sessionEvents(sel).then(setEvents);
  }, [sel]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of events) c[e.type] = (c[e.type] ?? 0) + 1;
    return c;
  }, [events]);

  const bpmHist = useMemo(() => {
    const bins = new Map<number, number>();
    for (const t of tracks) if (t.bpm) bins.set(Math.round(t.bpm / 2) * 2, (bins.get(Math.round(t.bpm / 2) * 2) ?? 0) + 1);
    return [...bins.entries()].sort((a, b) => a[0] - b[0]);
  }, [tracks]);
  const keyHist = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of tracks) if (t.key) m.set(t.key, (m.get(t.key) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => parseInt(a[0]) - parseInt(b[0]) || a[0].localeCompare(b[0]));
  }, [tracks]);
  const maxB = Math.max(1, ...bpmHist.map((b) => b[1]));
  const unknownBpm = tracks.filter((t) => !t.bpm).length;
  const unknownKey = tracks.filter((t) => !t.key).length;

  return (
    <div className="h-full grid grid-cols-12 gap-3 p-3 min-h-0">
      <Panel title="LIVE SESSIONS" className="col-span-12 lg:col-span-4 min-h-0" bodyClass="overflow-auto p-2 space-y-1">
        {sessions.map((s) => (
          <button key={s.id} onClick={() => setSel(s.id)} className={`w-full text-left rounded-lg px-2 py-1.5 border text-[14px] ${sel === s.id ? 'border-pink-400/40 bg-pink-500/10' : 'border-white/5 bg-white/[0.03]'}`}>
            <div className="text-white">{new Date(s.startedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</div>
            <div className="text-[12px] font-mono text-slate-400">
              {s.events} events · {s.setVersionId ? 'prepared set' : 'manual'} · {s.endedAt ? 'ended' : 'open'}
            </div>
          </button>
        ))}
        {!sessions.length && <p className="text-xs text-slate-500 p-2">No sessions yet. A session starts when you open a set in Perform or press play.</p>}
      </Panel>

      <Panel title="SESSION REPORT" className="col-span-12 lg:col-span-4 min-h-0" bodyClass="overflow-auto p-3 space-y-3">
        {sel ? (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                ['TRANSITIONS', counts.transition ?? 0],
                ['DEVIATIONS', counts.deviation ?? 0],
                ['TAKE OVERS', counts.take_over ?? 0],
                ['CHEATS', counts.cheat ?? 0],
                ['CROWD', counts.crowd ?? 0],
                ['TRACKS ON AIR', counts.on_air ?? 0]
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-white/[0.04] p-2">
                  <div className="font-mono text-lg text-white">{v}</div>
                  <div className="label">{k}</div>
                </div>
              ))}
            </div>
            <p className="text-[13px] text-slate-400">Deviations are changes from the prepared set during the show. They are stored in this live session; the prepared set version is unchanged.</p>
            <div className="space-y-0.5">
              {events.map((e, i) => (
                <div key={i} className="text-[13px] font-mono">
                  <span className="text-slate-500">{new Date(e.t).toTimeString().slice(0, 8)} </span>
                  <span className={e.type === 'deviation' ? 'text-amber-300' : e.type === 'take_over' ? 'text-[#C9A66B]' : 'text-slate-300'}>{String(e.payload.text ?? e.type)}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500">Select a session.</p>
        )}
      </Panel>

      <div className="col-span-12 lg:col-span-4 flex flex-col gap-2 min-h-0">
        <Panel title="LIBRARY TEMPO" bodyClass="p-3">
          <div className="flex items-end gap-0.5 h-24">
            {bpmHist.map(([b, n]) => (
              <div key={b} className="flex-1 bg-[#0EA5E9]/60 rounded-t-sm" style={{ height: `${(n / maxB) * 100}%` }} title={`${b} BPM: ${n}`} />
            ))}
          </div>
          <div className="flex justify-between text-[11px] font-mono text-slate-500 mt-1">
            <span>{bpmHist[0]?.[0] ?? ''}</span>
            <span>{unknownBpm} unknown</span>
            <span>{bpmHist[bpmHist.length - 1]?.[0] ?? ''}</span>
          </div>
        </Panel>
        <Panel title="KEYS" bodyClass="p-3">
          <div className="flex flex-wrap gap-1">
            {keyHist.map(([k, n]) => (
              <span key={k} className="text-[13px] font-mono px-1.5 py-0.5 rounded bg-[#A855F7]/20 border border-[#A855F7]/30">
                {k} · {n}
              </span>
            ))}
            {!keyHist.length && <span className="text-[13px] text-slate-500">No keys measured yet.</span>}
          </div>
          <div className="text-[12px] font-mono text-slate-500 mt-1">{unknownKey} unknown</div>
        </Panel>
        <Panel title="APPROVED CONNECTIONS" className="flex-1 min-h-0" bodyClass="overflow-auto p-2 space-y-1">
          {conns.map((c, i) => (
            <div key={i} className="text-[13px] truncate">
              {byId.get(c.from)?.title ?? '?'} <span className="text-[#C9A66B]">→</span> {byId.get(c.to)?.title ?? '?'}
            </div>
          ))}
          {!conns.length && <p className="text-[13px] text-slate-500">Approve transitions in Prepare. AutoSet prefers approved pairs.</p>}
        </Panel>
      </div>
    </div>
  );
}
