import { useMemo } from 'react';
import { loudnessGap } from '@core/smart/coach';
import { syncRate } from '@core/smart/companion';
import { matchTracks } from '@core/smart/match';
import type { DeckId, EngineSnapshot } from '../../audio/engine';
import { MatchBadge } from '../../components/match';
import { fmtTime } from '../../components/ui';
import type { CheatPad } from '../../midi/hwStore';
import { gridOf, helpLevel, isSpent, mixOver, toggleSafetyLoop } from '../../perform/helpers';
import { other, plannedOutStart, trackOf, usePerform } from '../../perform/performStore';
import { deckNo } from './look';

// Beside and between the waveforms on the on-screen XDJ-RX: four help pads, three lamps, and one pill that says how
// the two tracks fit. Each thing is shown here and nowhere else.

function Pad({ text, sub, onClick, why, on = false, wide = false, testId, title }: { text: string; sub: string; onClick: () => void; why: string | null; on?: boolean; wide?: boolean; testId: string; title: string }) {
  return (
    <button type="button" data-testid={testId} onClick={onClick} disabled={!!why} aria-pressed={on || undefined} title={why ?? title}
      className={`flex flex-col items-center justify-center rounded-xl border leading-none transition-colors ${wide ? 'col-span-2' : ''} ${on ? 'border-[#FFB02E] bg-[#FFB02E]/25 text-white' : 'border-[#C9A66B]/45 bg-[#C9A66B]/[0.12] text-white enabled:hover:bg-[#C9A66B]/25'} disabled:border-white/10 disabled:bg-white/[0.03] disabled:text-slate-400`}>
      <span className="text-[25px] font-semibold">{text}</span>
      <span className={`mt-[7px] text-[15px] ${why ? 'text-slate-400' : 'text-slate-200'}`}>{sub}</span>
    </button>
  );
}

const LAMPS: Array<[string, string]> = [
  ['Quantize', 'Starts and jumps land on the beat'],
  ['Auto-gain', 'New tracks get the same loudness as the one playing'],
  ['Auto-loop', 'A track about to end repeats 4 bars until you mix']
];

export function MixPads({ snap, bassSwap }: { snap: EngineSnapshot; bassSwap: CheatPad }) {
  const live = usePerform((s) => s.liveDeck);
  const version = usePerform((s) => s.version);
  const index = usePerform((s) => s.index);
  const d = snap.decks[live];
  const next = other(live);
  const o = snap.decks[next];
  const ready = o.loaded && !isSpent(next);
  const idle = !d.playing ? 'Start a track first' : snap.automation ? 'EchoLive is mixing' : snap.buildUp ? 'Wait for the build-up to finish' : null;
  const planned = version?.items[index + 1]?.trackId;
  const prepared = !!planned && (!ready || o.trackId === planned);
  const tooFar = ready && syncRate((trackOf(d.trackId)?.bpm ?? 0) * d.rate, trackOf(o.trackId)?.bpm) === null;
  const loopWhy = idle ?? (!gridOf(trackOf(d.trackId)) ? 'The beat of this track is not analysed' : d.loop?.exitPending ? 'Goes on at the end of this repeat' : null);
  const assist = helpLevel() === 'ASSIST';
  return (
    <div className="flex h-full flex-col gap-2 p-2.5" data-testid="mix-pads">
      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2">
        {prepared || tooFar ? (
          <Pad wide testId="mix-over" text="Mix" sub={prepared ? 'as prepared' : 'old track echoes out'} why={idle} title="Plays the whole transition for you and moves the controls" onClick={() => void mixOver()} />
        ) : (
          <>
            <Pad testId="mix-over-8" text="Mix 8" sub="bars" why={idle} title="Plays a short transition for you and moves the controls" onClick={() => void mixOver(8)} />
            <Pad testId="mix-over" text="Mix 16" sub="bars" why={idle} title="Plays a long transition for you and moves the controls" onClick={() => void mixOver(16)} />
          </>
        )}
        <Pad testId="pad-bass" text="Bass" sub="swap" why={bassSwap.run && bassSwap.state !== 'UNAVAILABLE' ? null : (bassSwap.reason ?? 'Not available now')} title={`Moves the bass from deck ${deckNo(live)} to deck ${deckNo(next)}`} onClick={() => bassSwap.run?.()} />
        <Pad testId="pad-loop" text="Loop 4" sub={d.loop ? 'tap to let go' : 'bars'} on={!!d.loop} why={loopWhy} title={`Repeats 4 bars on deck ${deckNo(live)}. Press again to let the track go on`} onClick={toggleSafetyLoop} />
      </div>
      <div className="flex shrink-0 justify-between px-1 text-[14px] leading-none" data-testid="lamps">
        {LAMPS.map(([name, hint]) => (
          <span key={name} title={`${hint}. ${assist ? 'On' : 'Off: comes with the help level Assist'}`} aria-label={`${name} ${assist ? 'on' : 'off'}`} className={`flex items-center gap-[6px] ${assist ? 'text-slate-200' : 'text-slate-400'}`}>
            <span aria-hidden className={`h-[9px] w-[9px] rounded-full ${assist ? 'bg-emerald-400' : 'border border-slate-500'}`} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}

/** On the line between the two waveforms, at the edge that has already been played. */
export function BetweenWaves({ snap }: { snap: EngineSnapshot }) {
  const live = usePerform((s) => s.liveDeck);
  const item = usePerform((s) => s.version?.items[s.index]);
  const next: DeckId = other(live);
  const d = snap.decks[live];
  const a = trackOf(d.trackId);
  const b = isSpent(next) ? undefined : trackOf(snap.decks[next].trackId);
  const match = useMemo(() => (a && b && a.id !== b.id ? matchTracks(a, b) : null), [a, b]);
  if (!match || !a || !b) return null;
  const gap = d.playing ? loudnessGap({ rmsDb: a.rmsDb, trim: d.trim }, { rmsDb: b.rmsDb, trim: snap.decks[next].trim }) : null;
  const out = item?.transition && item.trackId === a.id && d.playing && !d.loop && !snap.automation ? (plannedOutStart(item, a) - d.position) / d.rate : 0;
  const chip = 'rounded-md border border-white/15 bg-[#0b0e13] px-2 py-[3px] text-[16px] font-semibold leading-tight';
  return (
    <div className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 items-center gap-2" data-testid="between-waves">
      <span className="rounded-md bg-[#0b0e13]"><MatchBadge match={match} score={false} className="!py-[3px] !text-[16px] leading-tight" /></span>
      {gap && <span role="status" data-testid="loudness" className={`${chip} text-amber-200`}>{`Deck ${deckNo(next)} ${gap} · TRIM ${gap === 'louder' ? 'down' : 'up'}`}</span>}
      {out > 0 && <span className={`${chip} tabular-nums text-slate-200`}>Mix in {fmtTime(out)}</span>}
    </div>
  );
}
