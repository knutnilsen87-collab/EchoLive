import { useMemo, useState } from 'react';
import { Ban, Lock, Play, RefreshCw, Replace, Save, Sparkles, Star, Unlock, X } from 'lucide-react';
import { TRANSITION_TEMPLATES, type GenerateResult, type SetItem, type SetMode, type SetParams, type Track, type TransitionTemplate } from '@shared/types';
import { api, errText, useStore } from '../store/store';
import { preview } from '../audio/preview';
import { Btn, fmtBpm, fmtTime, KeyBadge, Panel } from '../components/ui';
import { searchTracks } from '../App';

export const MODES: Array<{ id: SetMode; label: string; hint: string }> = [
  { id: 'smooth', label: 'Smooth', hint: 'Small steps in tempo and key' },
  { id: 'build', label: 'Build', hint: 'Energy rises through the set' },
  { id: 'peak', label: 'Peak', hint: 'Warm up, peak, land' },
  { id: 'deep_journey', label: 'Deep journey', hint: 'Low, steady energy' },
  { id: 'surprise', label: 'Surprise', hint: 'Bolder jumps, still compatible' },
  { id: 'only_mine', label: 'Only mine', hint: 'Only own productions' },
  { id: 'fresh', label: 'Fresh', hint: 'Prefer unplayed and new' },
  { id: 'build_around', label: 'Build around', hint: 'Around a seed track' },
  { id: 'same_vibe', label: 'Same vibe', hint: 'Close to a seed track' }
];

const TEMPLATES: Array<{ id: TransitionTemplate; label: string }> = TRANSITION_TEMPLATES;

export function AutoSetView() {
  const { tracks, byId, params, setParams, playlists, folders, toast, setView } = useStore();
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [alt, setAlt] = useState(0);
  const [items, setItems] = useState<SetItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [name, setName] = useState(() => `Set ${new Date().toLocaleDateString('en-GB')}`);
  const [replaceFor, setReplaceFor] = useState<{ index: number; options: Array<{ id: string; reason: string }> } | null>(null);

  const generate = async (nextSeed = seed, keepLocks = true) => {
    setBusy(true);
    try {
      const locked = keepLocks && items ? items.map((it, index) => ({ index, trackId: it.trackId, locked: it.locked })).filter((x) => x.locked).map(({ index, trackId }) => ({ index, trackId })) : [];
      const r = await api.generateSets(params, nextSeed, locked);
      setResult(r);
      const a = Math.min(alt, Math.max(0, r.alternatives.length - 1));
      setAlt(a);
      setItems(r.alternatives[a]?.items ?? null);
      setSeed(nextSeed);
      if (!r.feasible) toast('warning', 'Constraints could not all be met. See the notes.');
    } catch (e) {
      toast('error', errText(e));
    } finally {
      setBusy(false);
    }
  };

  const chosen = result?.alternatives[alt];
  const estimated = useMemo(() => {
    if (!items) return 0;
    let s = 0;
    items.forEach((it, i) => {
      const t = byId.get(it.trackId);
      const end = it.endSec ?? (t?.audioEndSec || t?.durationSec || 0);
      s += Math.max(0, end - it.startSec);
      if (i > 0) s -= items[i - 1].transition?.durationSec ?? 0;
    });
    return Math.max(0, s);
  }, [items, byId]);

  const save = async () => {
    if (!items?.length) return;
    try {
      const set = await api.createSet(name.trim() || 'Untitled set');
      const v = await api.saveSetVersion(set.id, items, params, estimated, `Generated (${chosen?.name ?? 'AutoSet'})`);
      await useStore.getState().refreshMeta();
      useStore.getState().setWorking({ setId: set.id, versionId: v.id, name: set.name, items: v.items, params, dirty: false });
      toast('success', `Saved "${set.name}" v1. Open Prepare to preview transitions.`);
      setView('prepare');
    } catch (e) {
      toast('error', errText(e));
    }
  };

  const toggle = (i: number, k: 'locked' | 'mandatory') => setItems(items!.map((it, j) => (j === i ? { ...it, [k]: !it[k] } : it)));
  const exclude = (id: string) => {
    setParams({ excludedIds: [...new Set([...params.excludedIds, id])], mandatoryIds: params.mandatoryIds.filter((x) => x !== id) });
    toast('info', 'Excluded. Press LOCK & REGENERATE to fill the gap.');
  };
  const replace = async (index: number) => {
    if (!items) return;
    try {
      const opts = await api.suggestReplacements(params, items.map((i) => i.trackId), index);
      setReplaceFor({ index, options: opts });
    } catch (e) {
      toast('error', errText(e));
    }
  };

  const usable = tracks.filter((t) => t.fileStatus === 'ok' && t.playable);

  return (
    <div className="h-full grid grid-cols-12 gap-3 p-3 min-h-0">
      <Panel title="AUTOSET GENERATOR" className="col-span-12 lg:col-span-5 min-h-0" bodyClass="overflow-auto p-3 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              data-testid={`mode-${m.id}`}
              onClick={() => setParams({ mode: m.id })}
              title={m.hint}
              className={`glass-btn-3d glass-btn-sm rounded-xl px-3 py-2.5 text-left ${params.mode === m.id ? 'glass-cat-autopilot is-pressed' : ''}`}
            >
              <div className="text-[15px] font-display tracking-[0.03em] text-white">{m.label.toUpperCase()}</div>
              <div className={`text-[13px] truncate ${params.mode === m.id ? 'text-[#EADBB8]' : 'text-slate-300'}`}>{m.hint}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Field label="LENGTH (MIN)">
            <input data-testid="target-minutes" type="number" min={5} max={600} className="field w-full" value={params.targetMinutes} onChange={(e) => setParams({ targetMinutes: Math.max(5, Number(e.target.value) || 60) })} />
          </Field>
          <Field label="SOURCE">
            <select
              className="field w-full"
              value={params.source.kind === 'playlist' ? `pl:${params.source.playlistId}` : params.source.kind === 'folder' ? `f:${params.source.folderId}` : params.source.kind}
              onChange={(e) => {
                const v = e.target.value;
                if (v.startsWith('pl:')) setParams({ source: { kind: 'playlist', playlistId: v.slice(3) } });
                else if (v.startsWith('f:')) setParams({ source: { kind: 'folder', folderId: v.slice(2) } });
                else setParams({ source: { kind: v as SetParams['source']['kind'] } });
              }}
            >
              <option value="library">Whole library</option>
              <option value="favorites">Favorites</option>
              <option value="mine">My productions</option>
              <option value="recent">Added last 30 days</option>
              {playlists
                .filter((p) => p.kind !== 'folder')
                .map((p) => (
                  <option key={p.id} value={`pl:${p.id}`}>
                    {p.kind === 'smart' ? '✦ ' : ''}
                    {p.name}
                  </option>
                ))}
              {folders.map((f) => (
                <option key={f.id} value={`f:${f.id}`}>
                  Folder: {f.path.split(/[\\/]/).pop()}
                </option>
              ))}
            </select>
          </Field>
          <Field label="BPM MIN / MAX">
            <div className="flex gap-1">
              <input type="number" className="field w-full" placeholder="any" value={params.bpmMin ?? ''} onChange={(e) => setParams({ bpmMin: e.target.value ? Number(e.target.value) : null })} />
              <input type="number" className="field w-full" placeholder="any" value={params.bpmMax ?? ''} onChange={(e) => setParams({ bpmMax: e.target.value ? Number(e.target.value) : null })} />
            </div>
          </Field>
          <Field label="GENRE CONTAINS">
            <input className="field w-full" placeholder="any" value={params.genre} onChange={(e) => setParams({ genre: e.target.value })} />
          </Field>
          <Field label={`OWN MUSIC PREFERENCE ${params.ownPercent}%`}>
            <input type="range" className="slim w-full" min={0} max={100} step={5} value={params.ownPercent} onChange={(e) => setParams({ ownPercent: Number(e.target.value) })} />
          </Field>
          <Field label="SKIP PLAYED IN LAST (DAYS)">
            <input type="number" min={0} className="field w-full" value={params.excludeRecentDays} onChange={(e) => setParams({ excludeRecentDays: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          <Field label="TRANSITION">
            <select className="field w-full" value={params.transitionTemplate} onChange={(e) => setParams({ transitionTemplate: e.target.value as TransitionTemplate })}>
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`TRANSITION LENGTH ${params.transitionSec} S`}>
            <input type="range" className="slim w-full" min={4} max={90} step={1} value={params.transitionSec} onChange={(e) => setParams({ transitionSec: Number(e.target.value) })} />
          </Field>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(['startEnergy', 'peakEnergy', 'endEnergy'] as const).map((k) => (
            <Field key={k} label={`${k.replace('Energy', '').toUpperCase()} ENERGY ${params[k]}`}>
              <input type="range" className="slim w-full" min={0} max={10} step={0.5} value={params[k]} onChange={(e) => setParams({ [k]: Number(e.target.value) } as Partial<SetParams>)} />
            </Field>
          ))}
        </div>
        <p className="text-[12px] text-slate-500">Energy is a measured estimate (loudness + onset density). Tracks without analysis use tempo as a weaker hint, and the result says so.</p>

        <div className="space-y-2">
          <TrackPicker label="MANDATORY" ids={params.mandatoryIds} onChange={(ids) => setParams({ mandatoryIds: ids })} tracks={usable} cat="safety" />
          <TrackPicker label="EXCLUDED" ids={params.excludedIds} onChange={(ids) => setParams({ excludedIds: ids })} tracks={tracks} cat="show" />
          <div className="grid grid-cols-2 gap-2">
            <TrackPicker label="OPENER" ids={params.openerId ? [params.openerId] : []} single onChange={(ids) => setParams({ openerId: ids[0] ?? null })} tracks={usable} />
            <TrackPicker label="CLOSER" ids={params.closerId ? [params.closerId] : []} single onChange={(ids) => setParams({ closerId: ids[0] ?? null })} tracks={usable} />
          </div>
          {(params.mode === 'build_around' || params.mode === 'same_vibe') && (
            <TrackPicker label="SEED TRACK" ids={params.seedTrackId ? [params.seedTrackId] : []} single onChange={(ids) => setParams({ seedTrackId: ids[0] ?? null })} tracks={usable} />
          )}
        </div>

        <div className="flex gap-2">
          <Btn testId="generate" size="md" cat="primary" className="flex-1" disabled={busy || !usable.length} onClick={() => void generate(Math.floor(Math.random() * 1e6), false)}>
            <Sparkles className="w-4 h-4" /> {busy ? 'GENERATING…' : 'GENERATE 3 ALTERNATIVES'}
          </Btn>
        </div>
        {!usable.length && <p className="text-[13px] text-amber-300">Add music first — there are no playable tracks.</p>}
      </Panel>

      <Panel
        title="SETLIST"
        className="col-span-12 lg:col-span-7 min-h-0"
        bodyClass="flex flex-col min-h-0"
        right={
          items && (
            <Btn testId="regenerate" cat="autopilot" disabled={busy} onClick={() => void generate(seed + 1, true)} title="Keeps locked tracks in their positions, mandatory tracks in the set, and excluded tracks out">
              <RefreshCw className="w-3 h-3" /> LOCK & REGENERATE SETLIST
            </Btn>
          )
        }
      >
        {result && (
          <div className="p-2 border-b border-white/[0.05] space-y-2">
            <div className="grid grid-cols-3 gap-1.5" data-testid="alternatives">
              {result.alternatives.map((a, i) => (
                <button
                  key={i}
                  data-testid={`alt-${i}`}
                  onClick={() => {
                    setAlt(i);
                    setItems(a.items);
                  }}
                  className={`glass-btn-3d glass-btn-sm rounded-xl px-3 py-2.5 text-left ${alt === i ? 'glass-cat-autopilot is-pressed' : ''}`}
                >
                  <div className="text-[15px] font-display tracking-[0.03em] text-white">{a.name.toUpperCase()}</div>
                  <div className="text-[14px] font-mono font-medium text-white/90">
                    {a.items.length} tracks · {fmtTime(a.estimatedSec)}
                  </div>
                  <div className="text-[13px] text-slate-300 line-clamp-2">{a.summary}</div>
                </button>
              ))}
            </div>
            {[...result.warnings, ...(chosen?.warnings ?? [])].map((w, i) => (
              <div key={i} className="text-[13px] text-amber-300">
                ⚠ {w}
              </div>
            ))}
            {result.limitations.map((w, i) => (
              <div key={i} className="text-[13px] text-slate-300">
                ⓘ {w}
              </div>
            ))}
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-auto p-2 space-y-1.5" data-testid="setlist">
          {items?.map((it, i) => (
            <SetRow
              key={it.uid}
              i={i}
              it={it}
              t={byId.get(it.trackId)}
              onToggleLock={() => toggle(i, 'locked')}
              onToggleMandatory={() => {
                toggle(i, 'mandatory');
                setParams({ mandatoryIds: it.mandatory ? params.mandatoryIds.filter((x) => x !== it.trackId) : [...new Set([...params.mandatoryIds, it.trackId])] });
              }}
              onExclude={() => exclude(it.trackId)}
              onReplace={() => void replace(i)}
            />
          ))}
          {!items && (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center p-6">
              Choose a mode and press GENERATE. You get three alternatives, each with a reason for every track. Lock what you like and regenerate the rest.
            </div>
          )}
        </div>
        {items && (
          <div className="p-2 border-t border-white/[0.05] flex items-center gap-2">
            <span className="text-[13px] font-mono text-slate-300" data-testid="set-duration">
              {items.length} TRACKS · {fmtTime(estimated)} / TARGET {fmtTime(params.targetMinutes * 60)}
            </span>
            <input className="field flex-1" value={name} onChange={(e) => setName(e.target.value)} aria-label="Set name" data-testid="set-name" />
            <Btn testId="save-set" cat="safety" onClick={() => void save()}>
              <Save className="w-3.5 h-3.5" /> SAVE SET
            </Btn>
          </div>
        )}
      </Panel>

      {replaceFor && items && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center" onMouseDown={(e) => e.target === e.currentTarget && setReplaceFor(null)}>
          <div className="glass-panel rounded-2xl p-4 w-[520px] space-y-2">
            <div className="flex justify-between">
              <span className="font-display tracking-[0.06em] text-sm">REPLACE #{replaceFor.index + 1}</span>
              <button onClick={() => setReplaceFor(null)} aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>
            {replaceFor.options.map((o) => {
              const t = byId.get(o.id);
              return (
                <button
                  key={o.id}
                  onClick={() => {
                    setItems(items.map((x, j) => (j === replaceFor.index ? { ...x, trackId: o.id, explanation: `Replaced by you. ${o.reason}` } : x)));
                    setReplaceFor(null);
                  }}
                  className="w-full text-left rounded-lg px-2 py-1.5 bg-white/[0.04] hover:bg-white/10"
                >
                  <div className="text-xs text-white">{t?.title}</div>
                  <div className="text-[13px] text-slate-400">
                    {fmtBpm(t)} · {t?.key ?? '—'} · {o.reason}
                  </div>
                </button>
              );
            })}
            {!replaceFor.options.length && <div className="text-xs text-slate-400">No compatible replacements found.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function SetRow({ i, it, t, onToggleLock, onToggleMandatory, onExclude, onReplace }: { i: number; it: SetItem; t: Track | undefined; onToggleLock: () => void; onToggleMandatory: () => void; onExclude: () => void; onReplace: () => void }) {
  return (
    <div className={`group rounded-xl border px-3 py-2 transition-colors ${it.locked ? 'border-[#C9A66B]/60 bg-[#C9A66B]/[0.12]' : i % 2 ? 'border-white/[0.08] bg-white/[0.055] hover:bg-white/[0.08]' : 'border-white/[0.08] bg-white/[0.025] hover:bg-white/[0.06]'}`} data-testid="set-row">
      <div className="flex items-center gap-3">
        <span className="font-mono text-[14px] font-medium text-slate-300 w-6 text-right">{i + 1}</span>
        <button onClick={() => void preview.play(it.trackId)} aria-label="Preview" className="w-7 h-7 rounded-full flex items-center justify-center text-slate-200 bg-white/[0.06] hover:bg-[#f5f1e8] hover:text-[#0a0b0e] transition-colors">
          <Play className="w-3.5 h-3.5 fill-current ml-px" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[16px] font-medium text-white truncate">
            {t?.title ?? 'Missing track'} <span className="font-normal text-slate-300">· {t?.artist}</span>
          </div>
          <div className="text-[13px] text-slate-300 truncate" title={it.explanation}>
            {it.explanation}
          </div>
        </div>
        <span className={`text-[15px] font-mono font-medium w-14 text-right ${t?.bpm ? 'text-amber-300' : 'text-slate-500'}`}>{fmtBpm(t)}</span>
        <KeyBadge k={t?.key} />
        <span className="text-[14px] font-mono text-slate-200 w-11 text-right">{fmtTime((it.endSec ?? (t?.audioEndSec || t?.durationSec || 0)) - it.startSec)}</span>
        <button onClick={onToggleLock} title={it.locked ? 'Unlock position' : 'Lock in this position'} data-testid={`lock-${i}`} className={it.locked ? 'text-[#C9A66B]' : 'text-slate-400 hover:text-white'}>
          {it.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
        </button>
        <button onClick={onToggleMandatory} title="Mandatory" className={it.mandatory ? 'text-emerald-300' : 'text-slate-400 hover:text-white'}>
          <Star className="w-3.5 h-3.5" />
        </button>
        <button onClick={onReplace} title="Suggest replacements" className="text-slate-400 hover:text-white">
          <Replace className="w-3.5 h-3.5" />
        </button>
        <button onClick={onExclude} title="Exclude from future sets in this session" className="text-slate-400 hover:text-red-300">
          <Ban className="w-3.5 h-3.5" />
        </button>
      </div>
      {it.transition && (
        <div className="text-[12px] font-mono text-[#C9A66B]/90 pl-[76px] mt-1">
          ↓ {it.transition.template.replace('_', ' ')} · {it.transition.bars ? `${it.transition.bars} bars` : ''} {Math.round(it.transition.durationSec)} s
        </div>
      )}
    </div>
  );
}

export function TrackPicker({ label, ids, onChange, tracks, single = false, cat }: { label: string; ids: string[]; onChange: (ids: string[]) => void; tracks: Track[]; single?: boolean; cat?: string }) {
  const byId = useStore((s) => s.byId);
  const [q, setQ] = useState('');
  const results = useMemo(() => (q.trim() ? searchTracks(tracks, q).slice(0, 8) : []), [tracks, q]);
  return (
    <div className="space-y-1">
      <span className="label">{label}</span>
      <div className="flex flex-wrap gap-1">
        {ids.map((id) => (
          <span key={id} className={`text-[13px] px-1.5 py-0.5 rounded-full border ${cat === 'show' ? 'border-pink-400/40 bg-pink-500/10' : 'border-emerald-400/40 bg-emerald-500/10'} flex items-center gap-1`}>
            {byId.get(id)?.title ?? 'Unknown'}
            <button onClick={() => onChange(ids.filter((x) => x !== id))} aria-label="Remove">
              ×
            </button>
          </span>
        ))}
      </div>
      {(!single || !ids.length) && (
        <div className="relative">
          <input className="field w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search to add…" />
          {results.length > 0 && (
            <div className="absolute z-20 left-0 right-0 mt-1 glass-panel rounded-lg p-1 max-h-52 overflow-auto">
              {results.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    onChange(single ? [t.id] : [...new Set([...ids, t.id])]);
                    setQ('');
                  }}
                  className="w-full text-left px-2 py-1 rounded hover:bg-white/10 text-[14px]"
                >
                  {t.title} <span className="text-slate-400">· {fmtBpm(t)} · {t.key ?? '—'}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
