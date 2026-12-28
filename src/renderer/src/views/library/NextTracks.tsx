import { useMemo } from 'react';
import { AlertTriangle, Headphones, Loader2, Square, Waypoints } from 'lucide-react';
import { matchTracks, nextTracks } from '@core/smart/match';
import type { Track } from '@shared/types';
import { preview } from '../../audio/preview';
import { Btn, fmtBpm } from '../../components/ui';
import { MatchBadge } from '../../components/match';
import { usePreview } from '../../hooks/hooks';
import { useStore } from '../../store/store';

/** Track DNA's built-in DJ friend: the five best tracks to play after `t`, why, and how they sound together. */
export function NextTracks({ t, onBuildFlow }: { t: Track; onBuildFlow: () => void }) {
  const tracks = useStore((s) => s.tracks);
  const list = useMemo(() => nextTracks(t, tracks), [t, tracks]);
  const analysed = t.bpm !== null && t.key !== null;
  return (
    <section aria-label="Next tracks" data-testid="next-tracks" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-[17px] text-white">What to play next</h3>
        {list.length > 0 && (
          <Btn size="sm" onClick={onBuildFlow} testId="build-flow" title="Make a playlist that starts here, where every track fits the one before">
            <Waypoints className="w-3.5 h-3.5 text-[var(--gold)]" /> BUILD A FLOW
          </Btn>
        )}
      </div>
      {list.map(({ track }) => (
        <NextTrack key={track.id} from={t} to={track} />
      ))}
      {!list.length && (
        <p className="text-[14px] text-slate-300">
          {analysed
            ? 'No track in your library fits well after this one yet.'
            : t.analysisState === 'pending' || t.analysisState === 'running'
              ? 'Suggestions appear when the analysis of this track is done.'
              : 'The tempo or key of this track is unknown, so EchoLive cannot suggest a next track. Try RE-ANALYSE below.'}
        </p>
      )}
    </section>
  );
}

function NextTrack({ from, to }: { from: Track; to: Track }) {
  const m = matchTracks(from, to);
  const selectTrack = useStore((s) => s.selectTrack);
  const setSelection = useStore((s) => s.setSelection);
  return (
    <div data-testid="next-track" className="rounded-xl bg-white/[0.03] border border-white/[0.07] px-3 py-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <button
          className="min-w-0 text-left hover:text-[var(--gold)] transition-colors"
          title="Select this track and see what fits after it"
          onClick={() => {
            setSelection([to.id]);
            selectTrack(to.id);
          }}
        >
          <span className="block text-[15px] font-medium truncate">{to.title}</span>
          <span className="block text-[13px] text-slate-400 truncate">
            {to.artist || 'Unknown artist'} · <span className="font-mono text-amber-300">{fmtBpm(to)}</span> BPM
          </span>
        </button>
        <MatchBadge match={m} className="shrink-0" />
      </div>
      <p className="text-[14px] leading-snug text-slate-300">{m.reason}</p>
      {m.caution && (
        <p className="text-[13px] leading-snug text-amber-200 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {m.caution}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <HearTransition from={from} to={to} />
        {m.hint && <span className="text-[13px] text-slate-300">{m.hint}</span>}
      </div>
    </div>
  );
}

export function HearTransition({ from, to }: { from: Track; to: Track }) {
  const a = usePreview().audition;
  const mine = a?.fromId === from.id && a.toId === to.id;
  if (mine)
    return (
      <Btn size="sm" active onClick={() => preview.pause()} testId="stop-transition">
        {a.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Square className="w-3 h-3 fill-current" />} {a.loading ? 'LOADING' : 'STOP'}
      </Btn>
    );
  return (
    <Btn size="sm" cat="mixing" disabled={from.fileStatus !== 'ok'} onClick={() => void preview.playTransition(from, to)} testId="hear-transition" title="Plays the end of the selected track into the start of this one">
      <Headphones className="w-3.5 h-3.5" /> HEAR TRANSITION
    </Btn>
  );
}
