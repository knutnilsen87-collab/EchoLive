import type { MatchLabel, TrackMatch } from '@core/smart/match';
import { MATCH_NAME } from '@core/smart/match';

const SHOW_KEYS = 'echolive.showKeyCodes';
/** Key codes such as 8A are for DJs who know them. Hidden unless switched on in the Library. */
export const keyCodesShown = () => localStorage.getItem(SHOW_KEYS) === 'on';
export const setKeyCodesShown = (on: boolean) => localStorage.setItem(SHOW_KEYS, on ? 'on' : 'off');

// Green always means "fits the track you picked". The name is always written out, so colour is never the only signal.
const TONE: Record<MatchLabel, { dot: string; text: string; box: string }> = {
  seamless: { dot: 'bg-emerald-400', text: 'text-emerald-200', box: 'bg-emerald-400/15 border-emerald-400/50' },
  lift: { dot: 'bg-sky-400', text: 'text-sky-200', box: 'bg-sky-400/15 border-sky-400/50' },
  short: { dot: 'bg-amber-400', text: 'text-amber-200', box: 'bg-amber-400/10 border-amber-400/40' },
  clash: { dot: 'bg-slate-600', text: 'text-slate-400', box: 'bg-white/[0.03] border-white/10' },
  unknown: { dot: 'border border-slate-500', text: 'text-slate-400 italic', box: 'bg-transparent border-dashed border-white/20' }
};

/** How a track fits the chosen one: coloured dot, everyday name and score. A "?" marks a weak analysis. */
export function MatchBadge({ match, score = true, className = '' }: { match: TrackMatch; score?: boolean; className?: string }) {
  const tone = TONE[match.label];
  return (
    <span
      data-testid="match-badge"
      data-match={match.label}
      title={[match.reason, match.hint, match.caution].filter(Boolean).join(' ')}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[13px] font-semibold ${tone.box} ${tone.text} ${className}`}
    >
      <span aria-hidden className={`w-2 h-2 rounded-full shrink-0 ${tone.dot}`} />
      {MATCH_NAME[match.label]}
      {match.caution ? '?' : ''}
      {score && match.score !== null && match.label !== 'clash' && <span className="font-mono font-medium opacity-90">{match.score}%</span>}
    </span>
  );
}
