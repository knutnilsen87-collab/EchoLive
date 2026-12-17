import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Disc, Download, Headphones, History, Lock, Save, Square, Trash2, Upload } from 'lucide-react';
import type { SetItem, SetStatus, SetVersion, Track, TransitionPlan, TransitionTemplate } from '@shared/types';
import { api, errText, useStore } from '../store/store';
import { engine } from '../audio/engine';
import { usePerform, plannedOutStart, itemEnd, matchTempo } from '../perform/performStore';
import { Btn, fmtBpm, fmtTime, Panel } from '../components/ui';
import { useWaveform, Waveform } from '../components/Waveform';
import { useEngine } from '../hooks/hooks';
import { camelotRelation, tempoRelation } from '@core/autoset/harmony';

const STATUSES: SetStatus[] = ['draft', 'in_progress', 'rehearsal', 'show_ready', 'performed', 'archived'];

const defaultPlan = (sec = 30): TransitionPlan => ({
  template: 'smooth_blend',
  durationSec: sec,
  bars: null,
  outStartSec: null,
  inStartSec: 0,
  bassSwapAt: 0.5,
  approved: false,
  locked: false,
  showtimeAllowed: false,
  note: ''
});

export function PrepareView() {
  const { sets, working, setWorking, patchWorking, byId, toast, setView } = useStore();
  const [versions, setVersions] = useState<Awaited<ReturnType<typeof api.listSetVersions>>>([]);
  const [sel, setSel] = useState(0); // selected transition index (i -> i+1)
  const [label, setLabel] = useState('');

  const open = async (setId: string, versionId?: string) => {
    const s = sets.find((x) => x.id === setId);
    const vid = versionId ?? s?.currentVersionId;
    if (!s || !vid) return;
    const v = await api.getSetVersion(vid);
    if (!v) return;
    setWorking({ setId: s.id, versionId: v.id, name: s.name, items: v.items, params: v.params ?? useStore.getState().params, dirty: false });
    setSel(0);
  };

  useEffect(() => {
    if (!working && sets[0]?.currentVersionId) void open(sets[0].id);
  }, [sets.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (working?.setId) void api.listSetVersions(working.setId).then(setVersions);
  }, [working?.setId, working?.versionId]);

  const set = sets.find((s) => s.id === working?.setId);
  const items = useMemo(() => working?.items ?? [], [working?.items]);

  const updateItems = (next: SetItem[]) => patchWorking({ items: next, dirty: true });
  const updatePlan = (i: number, p: Partial<TransitionPlan>) => updateItems(items.map((it, k) => (k === i ? { ...it, transition: { ...(it.transition ?? defaultPlan()), ...p } } : it)));

  const duration = useMemo(() => {
    let s = 0;
    items.forEach((it, i) => {
      s += itemEnd(it, byId.get(it.trackId)) - it.startSec;
      if (i > 0) s -= items[i - 1].transition?.durationSec ?? 0;
    });
    return Math.max(0, s);
  }, [items, byId]);

  const saveVersion = async () => {
    if (!working?.setId) return;
    try {
      const v = await api.saveSetVersion(working.setId, items, working.params, duration, label || 'Edited in Prepare');
      // remember approved connections for AutoSet
      for (let i = 0; i < items.length - 1; i++) {
        const tr = items[i].transition;
        if (tr?.approved) await api.approveConnection(items[i].trackId, items[i + 1].trackId, JSON.stringify(tr));
      }
      patchWorking({ versionId: v.id, items: v.items, dirty: false });
      setLabel('');
      await useStore.getState().refreshMeta();
      toast('success', `Saved v${v.versionNo}. Earlier versions are kept.`);
    } catch (e) {
      toast('error', errText(e));
    }
  };

  const openInPerform = async () => {
    if (!working?.versionId || !set) return;
    if (working.dirty) {
      toast('warning', 'Save this version first, so Perform plays exactly what you prepared.');
      return;
    }
    const v = await api.getSetVersion(working.versionId);
    if (!v) return;
    await usePerform.getState().openSet(v, set.name);
    setView('perform');
  };

  if (!sets.length)
    return (
      <div className="h-full flex items-center justify-center">
        <div className="glass-panel rounded-2xl p-6 text-center space-y-2">
          <div className="font-display tracking-widest">NO SETS YET</div>
          <p className="text-xs text-slate-400">Generate one in AutoSet, or import an EchoLive set file.</p>
          <div className="flex gap-2 justify-center">
            <Btn cat="autopilot" onClick={() => setView('autoset')}>
              OPEN AUTOSET
            </Btn>
            <Btn onClick={() => void api.importSetJson().then(() => useStore.getState().refreshMeta())}>
              <Upload className="w-3.5 h-3.5" /> IMPORT SET
            </Btn>
          </div>
        </div>
      </div>
    );

  const out = items[sel];
  const inc = items[sel + 1];

  return (
    <div className="h-full grid grid-cols-12 gap-2 p-2 min-h-0">
      <Panel
        title="PREPARE"
        className="col-span-12 lg:col-span-7 min-h-0"
        bodyClass="flex flex-col min-h-0"
        right={
          <>
            <select className="field" value={working?.setId ?? ''} onChange={(e) => void open(e.target.value)} data-testid="prepare-set-select">
              {sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {set && (
              <select
                className="field"
                value={set.status}
                onChange={async (e) => {
                  await api.updateSet(set.id, { status: e.target.value as SetStatus });
                  await useStore.getState().refreshMeta();
                }}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace('_', ' ')}
                  </option>
                ))}
              </select>
            )}
          </>
        }
      >
        <Timeline items={items} sel={sel} onSel={setSel} />
        <div className="flex-1 min-h-0 overflow-auto p-2 space-y-1" data-testid="prepare-items">
          {items.map((it, i) => {
            const t = byId.get(it.trackId);
            const nx = items[i + 1] ? byId.get(items[i + 1].trackId) : undefined;
            const h = nx ? camelotRelation(t?.key, nx.key) : null;
            const tr = nx ? tempoRelation(t?.bpm ?? null, nx.bpm) : null;
            return (
              <div key={it.uid}>
                <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 bg-white/[0.03] border border-white/5">
                  <span className="font-mono text-[10px] text-slate-500 w-5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] text-white truncate">
                      {t?.title ?? 'Missing track'} {t?.fileStatus !== 'ok' && <span className="text-amber-300 text-[9px]">({t?.fileStatus ?? 'missing'})</span>}
                    </div>
                    <div className="text-[9px] font-mono text-slate-400">
                      {fmtBpm(t)} · {t?.key ?? '—'} · plays {fmtTime(it.startSec)}–{fmtTime(itemEnd(it, t))}
                      {it.locked && <Lock className="inline w-3 h-3 ml-1 text-[#D8B56A]" />}
                    </div>
                  </div>
                  <button aria-label="Move up" disabled={i === 0} onClick={() => updateItems(swap(items, i, i - 1))} className="text-slate-500 hover:text-white disabled:opacity-20">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button aria-label="Move down" disabled={i === items.length - 1} onClick={() => updateItems(swap(items, i, i + 1))} className="text-slate-500 hover:text-white disabled:opacity-20">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button aria-label="Remove from set" onClick={() => updateItems(items.filter((_, k) => k !== i))} className="text-slate-500 hover:text-red-300">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {i < items.length - 1 && (
                  <button
                    data-testid={`transition-${i}`}
                    onClick={() => setSel(i)}
                    className={`ml-7 my-0.5 px-2 py-0.5 rounded text-[9px] font-mono flex items-center gap-2 ${sel === i ? 'bg-[#F97316]/20 text-orange-200 border border-orange-400/40' : 'text-slate-400 hover:text-white'}`}
                  >
                    ↓ {(it.transition?.template ?? 'smooth_blend').replace('_', ' ')} · {it.transition?.bars ? `${it.transition.bars} bars · ` : ''}
                    {Math.round(it.transition?.durationSec ?? 30)} s{h ? ` · ${h.label}` : ' · key unknown'}
                    {tr ? ` · ${tr.label}` : ''}
                    {it.transition?.approved && <Check className="w-3 h-3 text-emerald-300" />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="p-2 border-t border-white/[0.05] flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-mono text-slate-300">
            {items.length} TRACKS · {fmtTime(duration)}
            {working?.dirty && <span className="text-amber-300"> · UNSAVED</span>}
          </span>
          <input className="field flex-1 min-w-[120px]" placeholder="Version note (optional)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <Btn testId="save-version" cat="safety" onClick={() => void saveVersion()} disabled={!working?.dirty}>
            <Save className="w-3.5 h-3.5" /> SAVE VERSION
          </Btn>
          <Btn testId="open-in-perform" cat="mixing" onClick={() => void openInPerform()}>
            <Disc className="w-3.5 h-3.5" /> OPEN IN PERFORM
          </Btn>
        </div>
      </Panel>

      <div className="col-span-12 lg:col-span-5 flex flex-col gap-2 min-h-0">
        <Panel title={out && inc ? `TRANSITION ${sel + 1} → ${sel + 2}` : 'TRANSITION'} className="flex-1 min-h-0" bodyClass="overflow-auto p-3 space-y-3">
          {out && inc ? (
            <TransitionEditor out={out} inc={inc} tOut={byId.get(out.trackId)} tIn={byId.get(inc.trackId)} onChange={(p) => updatePlan(sel, p)} onInStart={(sec) => updatePlan(sel, { inStartSec: sec })} />
          ) : (
            <p className="text-xs text-slate-400">A set needs at least two tracks to have transitions.</p>
          )}
        </Panel>
        <Panel title="VERSIONS" className="h-48 shrink-0" bodyClass="overflow-auto p-2 space-y-1" right={<History className="w-3.5 h-3.5 text-slate-400" />}>
          {versions.map((v) => (
            <div key={v.id} className={`flex items-center gap-2 text-[10px] px-2 py-1 rounded ${v.id === working?.versionId ? 'bg-white/10' : ''}`}>
              <span className="font-mono text-white w-8">v{v.versionNo}</span>
              <span className="flex-1 truncate text-slate-300">{v.label || '—'}</span>
              <span className="font-mono text-slate-500">{new Date(v.createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
              {v.id !== working?.versionId && (
                <Btn
                  size="xs"
                  onClick={async () => {
                    await api.restoreSetVersion(working!.setId!, v.id);
                    await useStore.getState().refreshMeta();
                    await open(working!.setId!, v.id);
                    toast('info', `Restored v${v.versionNo} as the current version.`);
                  }}
                >
                  RESTORE
                </Btn>
              )}
            </div>
          ))}
          <div className="flex gap-1.5 pt-1">
            {(['json', 'm3u8', 'rekordbox'] as const).map((f) => (
              <Btn
                key={f}
                size="xs"
                disabled={!working?.versionId || working.dirty}
                onClick={async () => {
                  try {
                    const r = await api.exportSet(working!.versionId!, f);
                    if (r) toast(r.warnings.length > 1 ? 'warning' : 'success', `Exported ${r.items} tracks to ${r.path}. ${r.warnings.join(' ')}`);
                  } catch (e) {
                    toast('error', errText(e));
                  }
                }}
              >
                <Download className="w-3 h-3" /> {f === 'rekordbox' ? 'REKORDBOX XML' : f.toUpperCase()}
              </Btn>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function swap<T>(a: T[], i: number, j: number): T[] {
  const c = [...a];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
}

function Timeline({ items, sel, onSel }: { items: SetItem[]; sel: number; onSel: (i: number) => void }) {
  const byId = useStore((s) => s.byId);
  const blocks = useMemo(() => {
    let t = 0;
    return items.map((it, i) => {
      const len = itemEnd(it, byId.get(it.trackId)) - it.startSec;
      const start = t;
      t += len - (it.transition && i < items.length - 1 ? it.transition.durationSec : 0);
      return { start, len, overlap: i < items.length - 1 ? (it.transition?.durationSec ?? 0) : 0 };
    });
  }, [items, byId]);
  const total = Math.max(1, ...blocks.map((b) => b.start + b.len));
  return (
    <div className="p-2 border-b border-white/[0.05]">
      <div className="relative h-14 rounded bg-black/40 overflow-hidden" data-testid="timeline">
        {blocks.map((b, i) => (
          <div key={i} className="absolute" style={{ left: `${(b.start / total) * 100}%`, width: `${(b.len / total) * 100}%`, top: i % 2 ? 26 : 4, height: 22 }}>
            <div className={`h-full rounded border text-[8px] font-mono px-1 truncate ${i % 2 ? 'bg-[#A855F7]/25 border-[#A855F7]/40' : 'bg-[#0EA5E9]/25 border-[#0EA5E9]/40'}`} title={byId.get(items[i].trackId)?.title}>
              {i + 1}. {byId.get(items[i].trackId)?.title}
            </div>
            {b.overlap > 0 && (
              <button
                onClick={() => onSel(i)}
                aria-label={`Transition ${i + 1}`}
                className={`absolute top-0 bottom-0 right-0 ${sel === i ? 'bg-orange-400/50' : 'bg-orange-400/20 hover:bg-orange-400/40'}`}
                style={{ width: `${(b.overlap / b.len) * 100}%` }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[8px] font-mono text-slate-500 mt-0.5">
        <span>0:00</span>
        <span>{fmtTime(total)}</span>
      </div>
    </div>
  );
}

function TransitionEditor({ out, tOut, tIn, onChange, onInStart }: { out: SetItem; inc: SetItem; tOut?: Track; tIn?: Track; onChange: (p: Partial<TransitionPlan>) => void; onInStart: (s: number) => void }) {
  const plan = out.transition ?? defaultPlan();
  const wOut = useWaveform(tOut?.id, tOut?.analysisState);
  const wIn = useWaveform(tIn?.id, tIn?.analysisState);
  const snap = useEngine(20);
  const toast = useStore((s) => s.toast);
  const [previewing, setPreviewing] = useState(false);
  const outStart = plannedOutStart(out, tOut);
  const barSec = tOut?.bpm ? (4 * 60) / tOut.bpm : null;
  const decksOnAir = !previewing && (engine.deckAudible('A') || engine.deckAudible('B'));

  const setBars = (bars: number) => onChange({ bars, durationSec: barSec ? bars * barSec : plan.durationSec });

  const runPreview = async () => {
    if (!tOut || !tIn) return;
    if (decksOnAir) return toast('warning', 'A deck is playing on air. Stop it first — preview uses the two decks.');
    try {
      await engine.init();
      if (engine.automation) engine.takeOver();
      for (const d of ['A', 'B'] as const) if (engine.snapshot().decks[d].playing) engine.decks[d].pause();
      setPreviewing(true);
      await engine.load('A', tOut.id);
      await engine.load('B', tIn.id);
      engine.setCrossfader(0);
      engine.setDeckGain('A', 0.9);
      engine.setDeckGain('B', 0.9);
      const lead = 8;
      engine.seek('A', Math.max(0, outStart - lead));
      engine.seek('B', plan.inStartSec);
      engine.setRate('A', 1);
      engine.setRate('B', 1);
      matchTempo('A', 'B');
      engine.decks.A.play();
      await engine.runTransition('A', 'B', plan, engine.ctx!.currentTime + Math.min(lead, outStart), 'Preview');
      localStorage.setItem('echolive.previewed', '1');
    } catch (e) {
      setPreviewing(false);
      toast('error', errText(e));
    }
  };
  const stopPreview = () => {
    engine.takeOver();
    for (const d of ['A', 'B'] as const) if (engine.snapshot().decks[d].playing) engine.decks[d].pause();
    engine.setCrossfader(0);
    setPreviewing(false);
  };
  // Stop a running preview only when the editor unmounts (leaving Prepare or switching transition).
  const previewingRef = useRef(false);
  previewingRef.current = previewing;
  useEffect(
    () => () => {
      if (previewingRef.current) {
        engine.takeOver();
        for (const d of ['A', 'B'] as const) if (engine.snapshot().decks[d].playing) engine.decks[d].pause();
      }
    },
    []
  );

  const aPos = previewing ? snap.decks.A.position : outStart;
  const bPos = previewing ? snap.decks.B.position : plan.inStartSec;
  return (
    <div className="space-y-3" data-testid="transition-editor">
      <div className="space-y-1">
        <div className="text-[10px] text-slate-300 truncate">OUT · {tOut?.title}</div>
        <Waveform data={wOut} position={aPos} duration={tOut?.durationSec} height={46} region={{ start: outStart, end: outStart + plan.durationSec, color: 'rgba(249,115,22,0.22)' }} onSeek={(s) => onChange({ outStartSec: s })} className="rounded bg-black/40" />
        <div className="text-[10px] text-slate-300 truncate">IN · {tIn?.title}</div>
        <Waveform data={wIn} position={bPos} duration={tIn?.durationSec} height={46} region={{ start: plan.inStartSec, end: plan.inStartSec + plan.durationSec, color: 'rgba(14,165,233,0.22)' }} onSeek={(s) => onInStart(s)} className="rounded bg-black/40" accent="#A855F7" />
        <p className="text-[9px] text-slate-500">Click the upper waveform to set where the transition starts, the lower one to set where the next track comes in.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="label">TYPE</span>
          <select className="field w-full" value={plan.template} onChange={(e) => onChange({ template: e.target.value as TransitionTemplate })}>
            <option value="smooth_blend">Smooth blend + bass swap</option>
            <option value="short_blend">Short blend</option>
            <option value="equal_power">Equal-power fade</option>
            <option value="cut">Cut</option>
          </select>
        </label>
        <label className="space-y-0.5">
          <span className="label">{barSec ? 'LENGTH (BARS)' : 'LENGTH (S) — TEMPO UNKNOWN'}</span>
          {barSec ? (
            <select className="field w-full" value={plan.bars ?? Math.round(plan.durationSec / barSec)} onChange={(e) => setBars(Number(e.target.value))}>
              {[1, 2, 4, 8, 16, 32, 64].map((b) => (
                <option key={b} value={b}>
                  {b} bars · {Math.round(b * barSec)} s
                </option>
              ))}
            </select>
          ) : (
            <input type="number" className="field w-full" min={1} max={180} value={Math.round(plan.durationSec)} onChange={(e) => onChange({ durationSec: Math.max(0.5, Number(e.target.value)) })} />
          )}
        </label>
        <label className="space-y-0.5">
          <span className="label">STARTS AT (OUT)</span>
          <div className="flex gap-1">
            <input className="field w-full font-mono" readOnly value={`${fmtTime(outStart)}${plan.outStartSec === null ? ' (auto)' : ''}`} />
            {plan.outStartSec !== null && (
              <Btn size="xs" onClick={() => onChange({ outStartSec: null })}>
                AUTO
              </Btn>
            )}
          </div>
        </label>
        <label className="space-y-0.5">
          <span className="label">NEXT TRACK FROM</span>
          <input className="field w-full font-mono" readOnly value={fmtTime(plan.inStartSec)} />
        </label>
        {plan.template === 'smooth_blend' && (
          <label className="space-y-0.5 col-span-2">
            <span className="label">BASS SWAP AT {Math.round(plan.bassSwapAt * 100)}%</span>
            <input type="range" className="slim w-full" min={0.1} max={0.9} step={0.05} value={plan.bassSwapAt} onChange={(e) => onChange({ bassSwapAt: Number(e.target.value) })} />
          </label>
        )}
      </div>
      <input className="field w-full" placeholder="Note for the show (optional)" value={plan.note} onChange={(e) => onChange({ note: e.target.value })} />
      <div className="flex items-center gap-3 text-[11px]">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={plan.approved} onChange={(e) => onChange({ approved: e.target.checked })} data-testid="approve-transition" /> Approved
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={plan.locked} onChange={(e) => onChange({ locked: e.target.checked })} /> Locked
        </label>
      </div>
      <div className="flex gap-2">
        {!previewing ? (
          <Btn testId="preview-transition" size="md" cat="energy" className="flex-1" onClick={() => void runPreview()} disabled={!tOut || !tIn || tOut.fileStatus !== 'ok' || tIn.fileStatus !== 'ok'}>
            <Headphones className="w-4 h-4" /> PREVIEW TRANSITION
          </Btn>
        ) : (
          <Btn testId="stop-preview" size="md" cat="show" className="flex-1" onClick={stopPreview}>
            <Square className="w-4 h-4" /> STOP PREVIEW {snap.automation ? `· ${Math.round(snap.automationProgress * 100)}%` : ''}
          </Btn>
        )}
      </div>
      <p className="text-[9px] text-slate-500">
        Preview starts 8 s before the transition on the two decks through your selected output. It is the same engine Perform uses. When both tempos are known (within ±8 %), the incoming track is tempo-matched like in Perform; pitch follows.
      </p>
    </div>
  );
}

export type { SetVersion };
