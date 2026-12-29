import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Disc, Download, Headphones, Heart, History, ListPlus, Lock, Save, Square, Trash2, Upload, Wand2 } from 'lucide-react';
import { fxSummary, NO_FX, presetFx, TRANSITION_TEMPLATES, type SetItem, type SetStatus, type SetVersion, type Track, type TransitionFx, type TransitionPlan, type TransitionTemplate } from '@shared/types';
import { api, errText, useStore } from '../store/store';
import { engine } from '../audio/engine';
import { preview } from '../audio/preview';
import { usePerform, plannedOutStart, itemEnd, matchTempo } from '../perform/performStore';
import { Btn, fmtBpm, fmtTime, KeyBadge, Panel, ProgressBar, Stars } from '../components/ui';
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
          <div className="font-display tracking-[0.06em]">NO SETS YET</div>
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
    <div className="h-full grid grid-cols-12 gap-3 p-3 min-h-0">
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
                <div className={`group flex items-center gap-3 rounded-xl px-3 py-2 border border-white/[0.08] ${i % 2 ? 'bg-white/[0.055]' : 'bg-white/[0.025]'}`}>
                  <span className="font-mono text-[14px] font-medium text-slate-300 w-6 text-right">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[16px] font-medium text-white truncate flex items-center gap-1.5">
                      {t?.favorite && <Heart className="w-3.5 h-3.5 text-pink-400 fill-pink-400 shrink-0" />}
                      <span className="truncate">{t?.title ?? 'Missing track'}</span> {t?.fileStatus !== 'ok' && <span className="text-amber-300 text-[12px]">({t?.fileStatus ?? 'missing'})</span>}
                    </div>
                    <div className="text-[13px] text-slate-300 flex items-center gap-2">
                      <span className={`font-mono font-medium ${t?.bpm ? 'text-amber-300' : 'text-slate-500'}`}>{fmtBpm(t)}</span>
                      <KeyBadge k={t?.key} />
                      <span className="font-mono">plays {fmtTime(it.startSec)}–{fmtTime(itemEnd(it, t))}</span>
                      {it.locked && <Lock className="inline w-3 h-3 text-[#C9A66B]" />}
                    </div>
                  </div>
                  {t && <TrackActions t={t} />}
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
                    className={`ml-9 my-1 px-2.5 py-1 rounded-lg text-[13px] font-mono flex items-center gap-2 transition-colors ${sel === i ? 'bg-[#C9A66B]/[0.16] text-[#EADBB8] border border-[#C9A66B]/50' : 'text-[#C9A66B]/90 hover:text-white border border-transparent'}`}
                  >
                    ↓ {templateLabel(it.transition?.template ?? 'smooth_blend')} · {it.transition?.bars ? `${it.transition.bars} bars · ` : ''}
                    {Math.round(it.transition?.durationSec ?? 30)} s{h ? ` · ${h.label}` : ' · key unknown'}
                    {tr ? ` · ${tr.label}` : ''}
                    {it.transition && fxSummary(it.transition.fx, it.transition.template) ? ` · FX: ${fxSummary(it.transition.fx, it.transition.template)}` : ''}
                    {it.transition?.approved && <Check className="w-3 h-3 text-emerald-300" />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="p-2 border-t border-white/[0.05] flex items-center gap-2 flex-wrap">
          <span className="text-[13px] font-mono text-slate-300">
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
            <div key={v.id} className={`flex items-center gap-2 text-[13px] px-2 py-1 rounded ${v.id === working?.versionId ? 'bg-white/10' : ''}`}>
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
            <div className={`h-full rounded border text-[11px] font-mono px-1 truncate ${i % 2 ? 'bg-[#A855F7]/25 border-[#A855F7]/40' : 'bg-[#0EA5E9]/25 border-[#0EA5E9]/40'}`} title={byId.get(items[i].trackId)?.title}>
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
      <div className="flex justify-between text-[11px] font-mono text-slate-500 mt-0.5">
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
      // The library mini-player uses its own output; stop it so the two never play over each other.
      preview.pause();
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
      await engine.runTransition('A', 'B', { ...plan, beatSec: tOut.bpm ? 60 / (tOut.bpm * (engine.snapshot().decks.A.rate || 1)) : null }, engine.ctx!.currentTime + Math.min(lead, outStart), 'Preview');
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
        <div className="text-[13px] text-slate-300 truncate">OUT · {tOut?.title}</div>
        <Waveform data={wOut} position={aPos} duration={tOut?.durationSec} height={46} region={{ start: outStart, end: outStart + plan.durationSec, color: 'rgba(249,115,22,0.22)' }} onSeek={(s) => onChange({ outStartSec: s })} className="rounded bg-black/40" />
        <div className="text-[13px] text-slate-300 truncate">IN · {tIn?.title}</div>
        <Waveform data={wIn} position={bPos} duration={tIn?.durationSec} height={46} region={{ start: plan.inStartSec, end: plan.inStartSec + plan.durationSec, color: 'rgba(14,165,233,0.22)' }} onSeek={(s) => onInStart(s)} className="rounded bg-black/40" accent="#A855F7" />
        <p className="text-[12px] text-slate-500">Click the upper waveform to set where the transition starts, the lower one to set where the next track comes in.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="label">TYPE</span>
          <select
            className="field w-full"
            value={plan.template}
            title={TRANSITION_TEMPLATES.find((x) => x.id === plan.template)?.hint}
            onChange={(e) => {
              const template = e.target.value as TransitionTemplate;
              onChange({ template, fx: presetFx(template) });
            }}
          >
            {TRANSITION_TEMPLATES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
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
        {(plan.template === 'smooth_blend' || plan.template === 'bass_drop') && (
          <label className="space-y-0.5 col-span-2">
            <span className="label">BASS SWAP AT {Math.round(plan.bassSwapAt * 100)}%</span>
            <input type="range" className="slim w-full" min={0.1} max={0.9} step={0.05} value={plan.bassSwapAt} onChange={(e) => onChange({ bassSwapAt: Number(e.target.value) })} />
          </label>
        )}
      </div>
      <p className="text-[13px] text-slate-300 -mt-1">{TRANSITION_TEMPLATES.find((x) => x.id === plan.template)?.hint}</p>
      {plan.template !== 'cut' && <FxPanel fx={plan.fx ?? presetFx(plan.template)} onChange={(fx) => onChange({ fx })} onReset={() => onChange({ fx: presetFx(plan.template) })} />}
      <input className="field w-full" placeholder="Note for the show (optional)" value={plan.note} onChange={(e) => onChange({ note: e.target.value })} />
      <div className="flex items-center gap-3 text-[14px]">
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
      {previewing && <PreviewStatus />}
      <p className="text-[12px] text-slate-500">
        Preview starts 8 s before the transition on the two decks through your selected output. It is the same engine Perform uses. When both tempos are known (within ±8 %), the incoming track is tempo-matched like in Perform; pitch follows.
      </p>
    </div>
  );
}

const templateLabel = (t: TransitionTemplate) => TRANSITION_TEMPLATES.find((x) => x.id === t)?.label.replace(' + bass swap', '').toLowerCase() ?? t.replace('_', ' ');

/** Star rating, favourite and "add to list" for a track in the set, without leaving Prepare. */
function TrackActions({ t }: { t: Track }) {
  const playlists = useStore((s) => s.playlists);
  const toast = useStore((s) => s.toast);
  const patch = async (p: Partial<Pick<Track, 'rating' | 'favorite'>>) => {
    try {
      await api.patchTrack(t.id, p);
      await useStore.getState().refreshLibrary();
    } catch (e) {
      toast('error', errText(e));
    }
  };
  const lists = playlists.filter((p) => p.kind === 'playlist');
  return (
    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
      <Stars value={t.rating} onChange={(v) => void patch({ rating: v })} />
      <button
        aria-label={t.favorite ? 'Remove from favorites' : 'Add to favorites'}
        title={t.favorite ? 'Remove from favorites' : 'Add to favorites'}
        onClick={() => void patch({ favorite: !t.favorite })}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${t.favorite ? 'text-pink-400 bg-pink-400/10' : 'text-slate-400 hover:text-pink-300 hover:bg-white/[0.06]'}`}
      >
        <Heart className={`w-4 h-4 ${t.favorite ? 'fill-pink-400' : ''}`} />
      </button>
      <label className="relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer" title="Add to a playlist">
        <ListPlus className="w-4 h-4" />
        <select
          aria-label={`Add ${t.title} to a playlist`}
          className="absolute inset-0 opacity-0 cursor-pointer"
          value=""
          onChange={async (e) => {
            const id = e.target.value;
            if (!id) return;
            try {
              await api.addToPlaylist(id, [t.id]);
              await useStore.getState().refreshMeta();
              toast('success', `Added to ${playlists.find((p) => p.id === id)?.name ?? 'playlist'}`);
            } catch (err) {
              toast('error', errText(err));
            }
          }}
        >
          <option value="">{lists.length ? 'Add to playlist…' : 'No playlists yet — make one in Library'}</option>
          {lists.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** Build your own transition: filter sweeps, echo-out and brake, saved with the transition and played by preview and Perform. */
function FxPanel({ fx, onChange, onReset }: { fx: TransitionFx; onChange: (fx: TransitionFx) => void; onReset: () => void }) {
  const f = { ...NO_FX, ...fx };
  const set = (p: Partial<TransitionFx>) => onChange({ ...f, ...p });
  const seg = <T extends string>(value: T, options: Array<[T, string]>, pick: (v: T) => void, testId: string) => (
    <div className="flex items-center gap-0.5 bg-white/[0.035] p-1 rounded-xl border border-white/[0.08]" role="radiogroup" data-testid={testId}>
      {options.map(([v, l]) => (
        <button
          key={v}
          role="radio"
          aria-checked={value === v}
          onClick={() => pick(v)}
          className={`px-3 py-1 rounded-lg text-[13px] font-medium transition-all ${value === v ? 'bg-[#C9A66B]/[0.18] text-[#EADBB8] shadow-[inset_0_0_0_1px_rgba(201,166,107,0.45)]' : 'text-slate-300 hover:text-white'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
  const toggle = (on: boolean, pick: (v: boolean) => void, label: string, testId: string) => (
    <button
      role="switch"
      aria-checked={on}
      data-testid={testId}
      onClick={() => pick(!on)}
      className={`px-3 py-1 rounded-xl text-[13px] font-semibold border transition-all ${on ? 'gold-metal text-[#1a1408] border-transparent' : 'border-white/[0.1] bg-white/[0.035] text-slate-300 hover:text-white'}`}
    >
      {on ? `${label} ON` : `${label} OFF`}
    </button>
  );
  const slider = (label: string, value: number, min: number, max: number, step: number, pick: (v: number) => void, show: string) => (
    <label className="flex items-center gap-3 flex-1 min-w-[200px] max-w-full">
      <span className="text-[12px] font-semibold tracking-[0.06em] text-slate-400 w-20 shrink-0">{label}</span>
      <input type="range" className="slim flex-1 min-w-0 w-0" min={min} max={max} step={step} value={value} onChange={(e) => pick(Number(e.target.value))} />
      <span className="text-[13px] font-mono text-white w-12 text-right">{show}</span>
    </label>
  );
  return (
    <section className="rounded-2xl border border-white/[0.1] bg-[radial-gradient(120%_120%_at_0%_0%,rgba(201,166,107,0.08),transparent_60%),rgba(255,255,255,0.02)] p-4 space-y-3.5" data-testid="fx-panel" aria-label="Transition effects">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wand2 className="w-4 h-4 text-[#C9A66B]" />
          <span className="font-display text-[13px] uppercase tracking-[0.14em] text-slate-200">FX · build your own transition</span>
        </div>
        <button onClick={onReset} className="text-[13px] text-slate-400 hover:text-white transition-colors">Reset to type</button>
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="label w-24 shrink-0">Out filter</span>
          {seg(f.outFilter, [['off', 'Off'], ['highpass', 'High-pass'], ['lowpass', 'Low-pass']], (v) => set({ outFilter: v }), 'fx-out-filter')}
          {f.outFilter !== 'off' && slider('Depth', f.outFilterAmount, 0.1, 1, 0.05, (v) => set({ outFilterAmount: v }), `${Math.round(f.outFilterAmount * 100)}%`)}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="label w-24 shrink-0">In filter</span>
          {seg(f.inFilter, [['off', 'Off'], ['lowpass', 'Low-pass'], ['highpass', 'High-pass']], (v) => set({ inFilter: v }), 'fx-in-filter')}
          {f.inFilter !== 'off' && slider('Depth', f.inFilterAmount, 0.1, 1, 0.05, (v) => set({ inFilterAmount: v }), `${Math.round(f.inFilterAmount * 100)}%`)}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="label w-24 shrink-0">Echo out</span>
          {toggle(f.echoOut, (v) => set({ echoOut: v }), 'ECHO', 'fx-echo')}
          {f.echoOut && seg(String(f.echoBeats) as '0.5' | '0.75' | '1', [['0.5', '1/2 beat'], ['0.75', '3/4 beat'], ['1', '1 beat']], (v) => set({ echoBeats: Number(v) }), 'fx-echo-beats')}
          {f.echoOut && slider('Feedback', f.echoFeedback, 0, 0.85, 0.05, (v) => set({ echoFeedback: v }), `${Math.round(f.echoFeedback * 100)}%`)}
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="label w-24 shrink-0">Brake</span>
          {toggle(f.brake, (v) => set({ brake: v }), 'BRAKE', 'fx-brake')}
          {f.brake && slider('Length', f.brakeSec, 0.3, 4, 0.1, (v) => set({ brakeSec: v }), `${f.brakeSec.toFixed(1)} s`)}
        </div>
      </div>
      <p className="text-[12px] text-slate-400">Effects play automatically during the transition, in Preview and in Perform. TAKE OVER stops them and gives you your own filter back.</p>
    </section>
  );
}

/** Shows what the transition preview is doing and where the sound goes, so silence can be told apart from a routing problem. */
function PreviewStatus() {
  const snap = useEngine(15);
  const [label, setLabel] = useState<string>('');
  const sinkId = snap.sinkId;
  useEffect(() => {
    let alive = true;
    if (!sinkId) {
      setLabel('System default output');
      return;
    }
    void navigator.mediaDevices
      .enumerateDevices()
      .then((l) => alive && setLabel(l.find((d) => d.kind === 'audiooutput' && d.deviceId === sinkId)?.label || 'Selected output (name unavailable)'))
      .catch(() => alive && setLabel('Selected output'));
    return () => {
      alive = false;
    };
  }, [sinkId]);
  const loading = snap.decks.A.loading || snap.decks.B.loading;
  const err = snap.decks.A.error || snap.decks.B.error;
  const playing = snap.decks.A.playing || snap.decks.B.playing;
  const state = err ? `Could not load: ${err}` : loading ? 'Loading both tracks…' : snap.automation ? `Transition running · ${Math.round(snap.automationProgress * 100)}%` : playing ? 'Playing — waiting for the transition point' : 'Stopped';
  const xdj = /xdj|pioneer/i.test(label);
  return (
    <div className="rounded-xl border border-white/[0.1] bg-white/[0.035] px-4 py-3 space-y-2" data-testid="preview-status">
      <div className="flex items-center justify-between gap-3 text-[14px]">
        <span className={`font-medium ${err ? 'text-red-300' : loading ? 'text-amber-300' : 'text-white'}`}>{state}</span>
        <span className="text-slate-300 truncate">Output: <span className="text-white">{label || '…'}</span></span>
      </div>
      <div className="flex items-center gap-3">
        <span className="label w-14 shrink-0">Signal</span>
        <div className="flex-1">
          <ProgressBar value={Math.min(1, snap.masterLevel * 1.4)} color={snap.masterLevel > 0.01 ? '#34D399' : '#475569'} />
        </div>
      </div>
      {playing && !loading && (
        <p className="text-[13px] text-slate-300">
          {snap.masterLevel > 0.01
            ? xdj
              ? 'Sound is going to the XDJ-RX. If you hear nothing, raise the channel set to PC/USB on the XDJ-RX and its master volume, or pick your speakers in Settings → Audio Routing.'
              : 'Sound is leaving EchoLive. If you hear nothing, check the volume on this output, or pick another one in Settings → Audio Routing.'
            : 'No signal yet. Check Master volume in Perform and that the tracks have audio at this point.'}
        </p>
      )}
    </div>
  );
}

export type { SetVersion };
