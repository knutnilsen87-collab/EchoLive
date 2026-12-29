import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Heart, LifeBuoy, Lock } from 'lucide-react';
import { create } from 'zustand';
import { compareMatch, matchTracks, nextTracks, tempoChange, type TrackMatch } from '@core/smart/match';
import { BUILTIN_COLLECTIONS, filterByRules } from '@core/smart/rules';
import type { Track } from '@shared/types';
import { searchTracks } from '../../App';
import { engine, type DeckId, type EngineSnapshot } from '../../audio/engine';
import { startAudio } from '../../audio/start';
import { MatchBadge } from '../../components/match';
import { fmtBpm } from '../../components/ui';
import { browsedAt, focusList, noteBrowse, publishBrowseRows, useHw } from '../../midi/hwStore';
import { touchOf } from '../../midi/touch';
import { isSpent, wasPlayed } from '../../perform/helpers';
import { other, trackOf, usePerform } from '../../perform/performStore';
import { api, errText, useStore } from '../../store/store';
import { DECK_COLOR, deckNo } from './look';

// The track list of one deck. The left list loads deck 1, the right one deck 2. While a deck plays, its list is
// locked and the other one is sorted by what fits: the two lists take turns, like the decks do.

type Tab = 'fits' | 'set' | 'all';

const usable = (t: Track | undefined): t is Track => !!t && t.fileStatus === 'ok' && t.playable;
const EMERGENCY = BUILTIN_COLLECTIONS.find((c) => c.id === 'emergency')!.rules;
const OPENERS = BUILTIN_COLLECTIONS.find((c) => c.id === 'openers')!.rules;
const FITS = 60;
const NO_MATCHES: ReadonlyMap<string, TrackMatch> = new Map();

/** The track being dragged from a list, so the decks can show where it can go. */
export const useDrag = create<{ id: string | null }>(() => ({ id: null }));

/** One click or a drop. The deck that plays is protected in loadToDeck, for every way of loading. */
export function loadOn(deck: DeckId, trackId: string): void {
  void startAudio()
    .then(() => usePerform.getState().loadToDeck(deck, trackId))
    .catch((e) => useStore.getState().toast('error', errText(e)));
}

interface Props {
  id: DeckId;
  snap: EngineSnapshot;
  /** Track to put the cursor on in this list. */
  suggested: string | null;
  /** Guidance is asking for a LOAD: the selected row glows with the button. */
  point: boolean;
  /** Row height in pixels. Everything else follows the font size of the parent. */
  rowHeight: number;
  /** Little room: no line about the deck. */
  compact?: boolean;
  /** Extra control in the header. */
  tool?: ReactNode;
}

export function DeckList({ id, snap, suggested, point, rowHeight, compact = false, tool }: Props) {
  const tracks = useStore((s) => s.tracks);
  const byId = useStore((s) => s.byId);
  const version = usePerform((s) => s.version);
  const setName = usePerform((s) => s.setName);
  const index = usePerform((s) => s.index);
  const live = usePerform((s) => s.liveDeck);
  const mixedOut = usePerform((s) => s.mixedOut);
  const active = useHw((s) => s.browseDeck === id);
  const cursor = useHw((s) => (s.browseDeck === id ? s.browseIndex : s.parked[id]));
  const [choice, setChoice] = useState<{ tab: Tab; when: string } | null>(null);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);

  const me = snap.decks[id];
  const opp = snap.decks[other(id)];
  const locked = me.playing && !me.previewing;
  const opposite = opp.playing || !isSpent(other(id)) ? trackOf(opp.trackId) : undefined;
  const ref = locked ? undefined : opposite;
  const refBpm = ref?.bpm ? Math.round(ref.bpm * opp.rate * 100) / 100 : null;
  const empty = !me.trackId && !opp.trackId;

  // ---------------------------------------------------------------- rows

  const fits = useMemo(() => (ref ? nextTracks(ref, tracks.filter((t) => !wasPlayed(t.id)), FITS).map((s) => s.track) : []), [ref, tracks]);
  const when = `${locked}|${version?.id ?? ''}`; // a tab chosen by hand lasts until the list changes hands
  const auto: Tab = version ? 'set' : fits.length ? 'fits' : 'all';
  const wanted = choice?.when === when ? choice.tab : auto;
  const tab: Tab = q || (wanted === 'set' && !version) || (wanted === 'fits' && !fits.length) ? 'all' : wanted;
  const openers = useMemo(() => new Set(filterByRules(tracks, OPENERS).map((t) => t.id)), [tracks]);
  const opening = !ref && !locked;
  const rows = useMemo(() => {
    if (tab === 'fits') return fits;
    if (tab === 'set' && version) return version.items.map((i) => byId.get(i.trackId)).filter(usable);
    const all = searchTracks(tracks.filter(usable), q);
    return (opening && !q && openers.size ? [...all.filter((t) => openers.has(t.id)), ...all.filter((t) => !openers.has(t.id))] : all).slice(0, 500);
  }, [tab, fits, version, byId, tracks, q, opening, openers]);
  const matches = useMemo(() => (ref ? new Map(rows.filter((t) => t.id !== ref.id).map((t) => [t.id, matchTracks(ref, t)] as const)) : NO_MATCHES), [ref, rows]);
  const nextIndex = trackOf(snap.decks[live].trackId) ? index + 1 : index;
  const nextInSet = version?.items[nextIndex]?.trackId ?? null;
  const past = useMemo(() => new Set(tab === 'set' && version ? version.items.slice(0, index).map((i) => i.trackId) : []), [tab, version, index]);

  // ---------------------------------------------------------------- cursor

  const at = useRef<string | null>(null); // track under the cursor, so it is found again when the rows change
  const place = (i: number) => {
    const s = useHw.getState();
    if (s.browseDeck === id) useHw.setState({ browseIndex: i });
    else useHw.setState({ parked: { ...s.parked, [id]: i } });
  };
  useEffect(() => {
    publishBrowseRows(id, rows.map((t) => t.id));
    place(Math.max(0, rows.findIndex((t) => t.id === at.current)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, id]);
  // Put the cursor on the suggested track, unless the DJ is choosing.
  const turned = touchOf('BROWSE')?.t ?? -Infinity;
  useEffect(() => {
    if (!suggested || q || performance.now() - Math.max(browsedAt(), turned) < 8000) return;
    const i = rows.findIndex((t) => t.id === suggested);
    if (i >= 0) place(i);
    // Only when the suggestion changes: moving the cursor away from it must stick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggested, rows]);
  const clicked = useRef(false);
  useEffect(() => {
    at.current = rows[cursor]?.id ?? null;
    // A clicked row stays under the mouse.
    if (box.current && !clicked.current) box.current.scrollTop = Math.max(0, (cursor - 2) * rowHeight);
    clicked.current = false;
  }, [cursor, rows, rowHeight]);

  const pick = useCallback(
    (i: number, trackId: string) => {
      noteBrowse();
      const s = useHw.getState();
      clicked.current = i !== (s.browseDeck === id ? s.browseIndex : s.parked[id]);
      if (!engine.snapshot().decks[id].playing) focusList(id, i);
      loadOn(id, trackId);
    },
    [id]
  );

  // ---------------------------------------------------------------- the emergency track that fits best now

  const rescue = useMemo(() => {
    const list = filterByRules(tracks, EMERGENCY).filter((t) => usable(t) && t.id !== ref?.id);
    return ref ? list.sort((a, b) => compareMatch(matchTracks(ref, a), matchTracks(ref, b)))[0] : list[0];
  }, [tracks, ref]);

  const coming = !isSpent(other(id)) && trackOf(opp.trackId) ? trackOf(opp.trackId) : trackOf(nextInSet);
  const tabButton = (t: Tab, text: string, title: string, off = false) => (
    <button type="button" role="tab" aria-selected={tab === t} disabled={off} title={title} data-testid={`tab-${id}-${t}`}
      onClick={() => { setQ(''); setChoice({ tab: t, when }); }}
      className={`rounded-lg px-[0.7em] py-[0.25em] font-medium leading-tight disabled:opacity-40 ${tab === t ? 'bg-white/[0.16] text-white' : 'text-slate-300 enabled:hover:text-white'}`}>
      {text}
    </button>
  );

  return (
    <section aria-label={`Deck ${deckNo(id)} tracks`} data-testid={`list-${id}`} data-active={active || undefined} data-locked={locked || undefined} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className={`flex shrink-0 items-center gap-[0.4em] ${compact ? 'mb-1' : 'mb-[0.5em]'}`}>
        <button type="button" onClick={() => focusList(id)} title={locked ? `Deck ${deckNo(id)} is playing, so nothing can be loaded over it` : `Tracks for deck ${deckNo(id)}`}
          className="flex shrink-0 items-center gap-[0.35em] whitespace-nowrap rounded-md px-[0.55em] py-[0.3em] font-semibold leading-none" style={{ color: DECK_COLOR[id], background: `${DECK_COLOR[id]}2b`, boxShadow: `inset 0 0 0 1px ${DECK_COLOR[id]}40` }}>
          DECK {deckNo(id)}
          {locked && <Lock aria-label="Locked" className="h-[0.85em] w-[0.85em]" />}
        </button>
        <div role="tablist" aria-label={`Tracks to show for deck ${deckNo(id)}`} className="flex">
          {tabButton('fits', 'Fits', ref ? `Best matches for ${ref.title}` : 'Needs a track on the other deck', !fits.length)}
          {tabButton('set', 'Set', version ? 'The open set, in order' : 'No set is open', !version)}
          {tabButton('all', 'All', 'The whole library')}
        </div>
        {compact ? <SearchField id={id} q={q} setQ={setQ} /> : <span className="flex-1" />}
        {tool}
      </div>
      {!compact && (
        <>
          <div className="flex shrink-0"><SearchField id={id} q={q} setQ={setQ} /></div>
          <div className="my-[0.45em] min-h-[1.4em] shrink-0 truncate text-[0.88em] leading-[1.4] text-slate-300" data-testid={`list-${id}-line`}>
            {locked && mixedOut === id ? `Out of the mix. Stop deck ${deckNo(id)} to load here`
              : locked ? <>On air{coming && coming.id !== me.trackId && <>. Next: <span className="text-white">{coming.title}</span></>}</>
                : empty && id === 'B' ? 'Pick a track on the left first'
                  : empty ? 'Pick a track to start with'
                    : tab === 'fits' && ref ? <>Best after <span className="text-white">{ref.title}</span></>
                      : tab === 'set' && version ? `${setName}, track ${index + 1} of ${version.items.length}` : ''}
          </div>
        </>
      )}
      <div ref={box} className={`min-h-0 flex-1 overflow-y-auto transition-opacity ${locked ? 'opacity-50' : empty && id === 'B' ? 'opacity-60' : ''}`}>
        <Rows id={id} rows={rows} cursor={cursor} active={active} point={point && active} locked={locked} height={rowHeight} matches={matches} refBpm={refBpm}
          mine={me.trackId} theirs={opp.trackId} next={tab === 'set' ? nextInSet : null} past={past} numbered={tab === 'set'} openers={opening && tab === 'all' ? openers : null} pick={pick} />
        {!rows.length && <p className="p-[0.6em] text-slate-300">{tracks.length ? 'No matches.' : 'Your library is empty. Add music in Library.'}</p>}
      </div>
      {!compact && rescue && !locked && (
        <button type="button" data-testid={`emergency-${id}`} disabled={me.trackId === rescue.id} onClick={() => loadOn(id, rescue.id)} title={`Emergency track. Click to load on deck ${deckNo(id)}`}
          className="mt-[0.5em] flex shrink-0 items-center gap-[0.55em] rounded-lg border border-white/[0.1] px-[0.6em] py-[0.4em] text-left text-slate-200 enabled:hover:bg-white/[0.07] disabled:opacity-60">
          <LifeBuoy aria-label="Emergency track" className="h-[1.1em] w-[1.1em] shrink-0 text-[#E6CD94]" />
          <span className="min-w-0 flex-1 truncate">{rescue.title}</span>
          {ref && <MatchBadge match={matchTracks(ref, rescue)} score={false} className="!text-[0.78em]" />}
        </button>
      )}
    </section>
  );
}

function SearchField({ id, q, setQ }: { id: DeckId; q: string; setQ: (q: string) => void }) {
  return (
    <input className="field min-w-0 flex-1 !py-[0.25em] !text-[0.95em]" aria-label={`Search tracks for deck ${deckNo(id)}`} data-testid={`search-${id}`} placeholder="Search title, BPM…" value={q}
      onFocus={() => focusList(id)} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }} />
  );
}

// ------------------------------------------------------------------ rows

interface RowsProps {
  id: DeckId;
  rows: Track[];
  cursor: number;
  active: boolean;
  point: boolean;
  locked: boolean;
  height: number;
  matches: ReadonlyMap<string, TrackMatch>;
  /** Tempo of the other deck as it sounds now. */
  refBpm: number | null;
  mine: string | null;
  theirs: string | null;
  /** Next track of the open set. */
  next: string | null;
  /** Tracks of the set that are behind us. */
  past: ReadonlySet<string>;
  numbered: boolean;
  openers: ReadonlySet<string> | null;
  pick: (i: number, trackId: string) => void;
}

/** "+0.5": how much faster than the other deck, in BPM. Half and double time count as the same tempo. */
function bpmGap(ref: number | null, bpm: number | null): string | null {
  const pct = tempoChange(ref, bpm);
  if (pct === null) return null;
  const d = Math.round((ref! * pct) / 10) / 10;
  return d === 0 ? '0.0' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`;
}

async function toggleEmergency(t: Track): Promise<void> {
  const on = t.tags.includes('emergency');
  try {
    await api.patchTrack(t.id, { tags: on ? t.tags.filter((x) => x !== 'emergency') : [...t.tags, 'emergency'] });
    useStore.getState().toast('info', on ? `"${t.title}" is no longer an emergency track.` : `"${t.title}" is now an emergency track.`);
  } catch (e) {
    useStore.getState().toast('error', errText(e));
  }
}

/** Kept apart and memoised: Perform redraws many times a second, the rows only when something in them changes. */
const Rows = memo(function Rows({ id, rows, cursor, active, point, locked, height, matches, refBpm, mine, theirs, next, past, numbered, openers, pick }: RowsProps) {
  return rows.map((t, i) => {
    const here = i === cursor && !locked;
    const blue = here && active;
    const m = matches.get(t.id);
    const loaded = t.id === mine;
    const gap = loaded || t.id === theirs ? null : bpmGap(refBpm, t.bpm);
    const status = loaded ? (locked ? 'On air' : 'Loaded') : t.id === theirs ? `On deck ${deckNo(other(id))}` : null;
    const rescue = t.tags.includes('emergency');
    const quiet = 'text-[0.8em] text-slate-300';
    return (
      <div key={`${t.id}-${i}`} className="group relative" style={{ height }}>
        <button
          type="button"
          data-row={i}
          data-track={t.id}
          aria-current={blue}
          disabled={loaded && !locked}
          draggable={!locked}
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', t.title);
            e.dataTransfer.effectAllowed = 'copy';
            window.setTimeout(() => useDrag.setState({ id: t.id })); // after the browser has taken its picture of the row
          }}
          onDragEnd={() => useDrag.setState({ id: null })}
          title={`${t.artist ? `${t.artist} – ` : ''}${t.title}. ${locked ? `Deck ${deckNo(id)} is on air, so it is locked` : loaded ? `On deck ${deckNo(id)}` : `Click to load on deck ${deckNo(id)}`}`}
          onClick={() => pick(i, t.id)}
          className={`flex h-full w-full items-center gap-[0.5em] rounded-md px-[0.45em] text-left text-white ${point && blue ? 'mirror-row-pulse ' : ''}${blue ? 'bg-[linear-gradient(90deg,#2f74ea,#1f57c4)]' : loaded ? 'bg-white/[0.12]' : here ? 'bg-white/[0.06] shadow-[inset_0_0_0_1.5px_rgba(148,170,200,.55)]' : i % 2 ? 'bg-white/[0.04]' : ''} ${locked ? 'cursor-not-allowed' : 'enabled:hover:brightness-125'}`}
        >
          {numbered && (next === t.id && !loaded
            ? <span className="w-[2.6em] shrink-0 rounded-md border border-[#C9A66B]/70 bg-[#0b0e13]/70 text-center text-[0.78em] font-semibold text-[#E6CD94]">Next</span>
            : <span className={`w-[2.6em] shrink-0 text-center tabular-nums !text-[0.78em] ${quiet}`}>{i + 1}</span>)}
          <span className={`min-w-0 flex-1 truncate font-medium ${!blue && (past.has(t.id) || m?.label === 'clash') ? 'text-slate-400' : ''}`}>{t.title}</span>
          {t.favorite && <Heart aria-label="Favorite" className="h-[0.85em] w-[0.85em] shrink-0 fill-pink-400 text-pink-400" />}
          {openers?.has(t.id) && <span className={`shrink-0 ${quiet}`}>Opener</span>}
          <span className={`shrink-0 text-right tabular-nums ${blue ? 'text-white' : 'text-amber-300'}`}>{t.bpm ? fmtBpm(t) : '—'}</span>
          {refBpm !== null && <span className={`w-[2.7em] shrink-0 text-right tabular-nums ${blue ? 'text-[0.8em] text-white' : quiet}`} title="BPM compared with the other deck">{gap ?? ''}</span>}
          <span className={`flex shrink-0 justify-end ${matches.size ? 'w-[6.3em]' : mine || theirs ? 'w-[4.2em]' : 'w-0'}`}>
            {status ? <span className={blue ? 'text-[0.8em] text-white' : quiet}>{status}</span> : m && <MatchBadge match={m} score={false} className={`!px-[0.45em] !text-[0.78em] ${blue ? '!bg-[#0b1830]' : ''}`} />}
          </span>
        </button>
        {!locked && (
          <button type="button" aria-label={rescue ? 'Remove as emergency track' : 'Keep as emergency track'} title={rescue ? 'Emergency track. Click to remove the mark' : 'Keep as emergency track'} data-testid={`rescue-${id}-${i}`}
            onClick={() => void toggleEmergency(t)}
            className="absolute right-[6.9em] top-1/2 hidden -translate-y-1/2 rounded-md bg-[#141920] p-[0.3em] text-[#E6CD94] shadow-[0_0_8px_4px_#141920] hover:bg-[#2a323d] group-hover:block">
            <LifeBuoy className={`h-[1.05em] w-[1.05em] ${rescue ? '' : 'opacity-60'}`} />
          </button>
        )}
      </div>
    );
  });
});

// ------------------------------------------------------------------ drag and drop onto the decks

/** Shown over the unit while a track is dragged: left half is deck 1, right half is deck 2. */
export function DropZones({ snap, width }: { snap: EngineSnapshot; width: number }) {
  const id = useDrag((s) => s.id);
  const [over, setOver] = useState<DeckId | null>(null);
  if (!id) return null;
  return (
    <div className="absolute inset-y-2 left-1/2 z-30 flex -translate-x-1/2 gap-2" style={{ width }}>
      {(['A', 'B'] as DeckId[]).map((d) => {
        const locked = snap.decks[d].playing;
        return (
          <div key={d} data-testid={`drop-${d}`}
            onDragOver={(e) => {
              if (locked) return; // the browser shows "not allowed" and refuses the drop
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              setOver(d);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              useDrag.setState({ id: null });
              setOver(null);
              if (!locked) loadOn(d, id);
            }}
            className="flex flex-1 items-center justify-center gap-3 rounded-[20px] border-2 text-[26px] font-semibold"
            style={{ borderColor: locked ? 'rgba(255,255,255,.15)' : DECK_COLOR[d], color: locked ? '#A3ABB6' : '#fff', background: locked ? 'rgba(5,7,11,.72)' : over === d ? `${DECK_COLOR[d]}55` : 'rgba(5,7,11,.5)' }}>
            {locked && <Lock aria-hidden className="h-7 w-7" />}
            {locked ? `Deck ${deckNo(d)} is on air` : `Drop on deck ${deckNo(d)}`}
          </div>
        );
      })}
    </div>
  );
}
