import { useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { buildFlow, flowOptions, type FlowMood } from '@core/smart/flow';
import { matchTracks } from '@core/smart/match';
import type { Track } from '@shared/types';
import { Btn, fmtBpm, Modal } from '../../components/ui';
import { MatchBadge } from '../../components/match';
import { api, errText, useStore } from '../../store/store';
import { HearTransition } from './NextTracks';

const MOODS: Array<{ id: FlowMood; label: string; hint: string }> = [
  { id: 'steady', label: 'STEADY FLOW', hint: 'Keeps the tempo and energy you start with' },
  { id: 'build', label: 'BUILD ENERGY', hint: 'Gets a little faster and stronger along the way' },
  { id: 'calm', label: 'WIND DOWN', hint: 'Gets calmer along the way' }
];
const LENGTHS = [5, 8, 12, 20];

/** "Build a flow": start track + mood gives a playlist where every track fits the one before it. */
export function FlowBuilder({ start, onClose, onSaved }: { start: Track; onClose: () => void; onSaved: (playlistId: string) => void }) {
  const tracks = useStore((s) => s.tracks);
  const toast = useStore((s) => s.toast);
  const [mood, setMood] = useState<FlowMood>('steady');
  const [count, setCount] = useState(8);
  const [name, setName] = useState(`Flow from ${start.title}`);
  // The library is read once when the window opens, so a finished scan cannot reshuffle the list while it is edited.
  const [pool] = useState(tracks);
  const [flow, setFlow] = useState(() => buildFlow(start, pool, 'steady', 8));
  const [saving, setSaving] = useState(false);

  const rebuild = (m: FlowMood, n: number) => {
    setMood(m);
    setCount(n);
    setFlow(buildFlow(start, pool, m, n));
  };

  const save = async () => {
    setSaving(true);
    try {
      const pl = await api.createPlaylist(name.trim() || `Flow from ${start.title}`, 'playlist', null, null);
      await api.addToPlaylist(pl.id, flow.map((t) => t.id));
      await useStore.getState().refreshMeta();
      toast('success', `Saved "${pl.name}" with ${flow.length} tracks.`);
      onSaved(pl.id);
      onClose();
    } catch (e) {
      toast('error', errText(e));
      setSaving(false);
    }
  };

  return (
    <Modal title="Build a flow" onClose={onClose} wide>
      <div className="space-y-4" data-testid="flow-builder">
        <div className="flex items-center gap-2 flex-wrap">
          {MOODS.map((m) => (
            <Btn key={m.id} size="md" active={mood === m.id} title={m.hint} onClick={() => rebuild(m.id, count)} testId={`flow-${m.id}`}>
              {m.label}
            </Btn>
          ))}
          <label className="ml-auto flex items-center gap-2 text-[14px] text-slate-300">
            Tracks
            <select className="field" value={count} onChange={(e) => rebuild(mood, Number(e.target.value))} data-testid="flow-count">
              {LENGTHS.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-[14px] text-slate-300">
          {MOODS.find((m) => m.id === mood)!.hint}. Swap any track you do not like: the new one fits both the track before and after.
        </p>
        {flow.length < count && (
          <p className="text-[14px] text-amber-200" data-testid="flow-short">
            {flow.length === 1 ? 'No track in your library fits this mood after the one you picked.' : `Only ${flow.length} tracks fit together in this mood, so the flow is shorter than ${count}.`}
          </p>
        )}
        <ol className="space-y-1">
          {flow.map((t, i) => (
            <FlowRow
              key={t.id}
              flow={flow}
              index={i}
              pool={pool}
              onSwap={(next) => setFlow(flow.map((x, k) => (k === i ? next : x)))}
              onRemove={() => setFlow(flow.filter((_, k) => k !== i))}
            />
          ))}
        </ol>
        <div className="flex items-center gap-2 pt-1">
          <input className="field flex-1" value={name} onChange={(e) => setName(e.target.value)} aria-label="Playlist name" />
          <Btn size="md" cat="primary" disabled={flow.length < 2 || saving} onClick={() => void save()} testId="flow-save">
            SAVE AS PLAYLIST
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

function FlowRow({ flow, index, pool, onSwap, onRemove }: { flow: Track[]; index: number; pool: Track[]; onSwap: (t: Track) => void; onRemove: () => void }) {
  const t = flow[index];
  const prev = index ? flow[index - 1] : null;
  const match = prev && matchTracks(prev, t);
  const options = useMemo(() => (index ? flowOptions(flow, index, pool) : []), [flow, index, pool]);
  // Swap steps through the options in order and starts over after the last one.
  const next = options.length > 1 || (options.length === 1 && options[0].id !== t.id) ? options[(options.findIndex((o) => o.id === t.id) + 1) % options.length] : null;
  return (
    <li data-testid="flow-row" className="grid grid-cols-[28px_minmax(0,1fr)_56px_150px_300px] items-center gap-3 px-3 py-2 rounded-xl odd:bg-white/[0.035]">
      <span className="font-mono text-[14px] text-slate-400 text-right">{index + 1}</span>
      <div className="min-w-0">
        <div className="text-[15px] font-medium truncate">{t.title}</div>
        <div className="text-[13px] text-slate-400 truncate">{match ? match.reason : t.artist || 'Unknown artist'}</div>
      </div>
      <span className="font-mono text-[15px] text-amber-300 text-right">{fmtBpm(t)}</span>
      {match ? <MatchBadge match={match} className="justify-self-start" /> : <span className="text-[13px] font-semibold text-[var(--gold)]">START</span>}
      {prev ? (
        <span className="flex items-center justify-end gap-1.5">
          <HearTransition from={prev} to={t} />
          <Btn disabled={!next} onClick={() => next && onSwap(next)} testId="flow-swap" title={next ? 'Try another track here' : 'No other track fits here'}>
            <RefreshCw className="w-3.5 h-3.5" /> SWAP
          </Btn>
          <button onClick={onRemove} aria-label={`Remove ${t.title}`} title="Remove" className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08]">
            <X className="w-4 h-4" />
          </button>
        </span>
      ) : (
        <span />
      )}
    </li>
  );
}
