import { useState } from 'react';
import { CONTROL_BY_ID } from '@core/midi/xdjrx';
import type { CuePoint } from '@shared/types';
import type { DeckId } from '../../audio/engine';
import { fmtTime } from '../../components/ui';
import { usePads } from '../../perform/pads';
import { api, errText, useStore } from '../../store/store';
import { PRINT } from './look';

// Under the pads: what is printed on the unit, or the names of the saved spots once the track has some.

const NAMES = ['Intro', 'Vocal', 'Drop', 'Outro'];

export function PadLabels({ deck, beat }: { deck: DeckId; beat: boolean }) {
  const cues = usePads((s) => s.cues[deck]).filter((c) => c.kind === 'hot' && c.slot !== null && c.slot < 4);
  const [editing, setEditing] = useState<CuePoint | null>(null);
  const pad = (slot: number) => CONTROL_BY_ID.get(`HOTCUE${slot + 1}_${deck}`)!;
  const middle = (pad(0).x + pad(3).x) / 2;
  const current = editing && cues.find((c) => c.id === editing.id);

  const save = async (label: string) => {
    if (!current) return;
    setEditing(null);
    try {
      await api.saveCue({ ...current, label: label.trim().slice(0, 24) });
      await Promise.all((['A', 'B'] as DeckId[]).map((d) => usePads.getState().refresh(d)));
    } catch (e) {
      useStore.getState().toast('error', errText(e));
    }
  };

  if (beat || !cues.length)
    return (
      <span aria-hidden className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[13.5px] font-semibold" style={{ left: middle, top: 787, color: PRINT }}>
        {beat ? 'AUTO BEAT LOOP · 1 / 2 / 4 / 8 beats' : 'HOT CUE · empty pad stores, lit pad jumps'}
      </span>
    );
  return (
    <>
      {cues.map((c) => (
        <button key={c.id} type="button" data-testid={`cue-name-${deck}-${c.slot}`} onClick={() => setEditing(c)} title={`${fmtTime(c.positionSec)}. Click to name this spot`}
          className="absolute max-w-[90px] -translate-x-1/2 -translate-y-1/2 truncate rounded-md border border-[#3D9BFF]/50 bg-[#0e1a2e] px-[7px] py-[3px] text-[15px] font-semibold leading-none text-sky-100 hover:bg-[#17305a]"
          style={{ left: pad(c.slot!).x, top: 788 }}>
          {c.label || fmtTime(c.positionSec)}
        </button>
      ))}
      {current && (
        <form key={current.id} onSubmit={(e) => { e.preventDefault(); void save(String(new FormData(e.currentTarget).get('name') ?? '')); }}
          className="absolute z-20 w-[380px] -translate-x-1/2 -translate-y-full rounded-xl border border-white/20 bg-[#0c0f14] p-3 text-[18px] text-white shadow-[0_0_40px_10px_rgba(0,0,0,.8)]" style={{ left: middle, top: 705 }}>
          <label className="block text-slate-300">
            Name for pad {'ABCD'[current.slot ?? 0]} at {fmtTime(current.positionSec)}
            <input name="name" autoFocus defaultValue={current.label} maxLength={24} data-testid="cue-name-input" className="field mt-1.5 w-full !text-[20px]" onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); }} />
          </label>
          <div className="mt-2 flex gap-1.5">
            {NAMES.map((n) => <button key={n} type="button" onClick={() => void save(n)} className="rounded-lg bg-white/[0.1] px-2 py-1 hover:bg-white/[0.18]">{n}</button>)}
            <button type="submit" className="gold-metal ml-auto rounded-lg px-3 py-1 font-semibold text-[#1a1408]">Save</button>
          </div>
        </form>
      )}
    </>
  );
}
