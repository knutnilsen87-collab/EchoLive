import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Copy, Folder, FolderPlus, Heart, ListPlus, Loader2, Play, Plus, RefreshCw, Search, Sparkles, Star, Trash2, Wand2 } from 'lucide-react';
import { compareMatch, matchTracks, type TrackMatch } from '@core/smart/match';
import { parsePhrases } from '@core/smart/query';
import { genreChoices, groupByGenre, isGuessed, isUnsure, type GenreGroup } from '@core/smart/genre';
import { BUILTIN_COLLECTIONS, filterByRules } from '@core/smart/rules';
import type { CuePoint, Playlist, Rule, RuleField, RuleGroup, RuleOp, Track, TrackPatch, VersionRole } from '@shared/types';
import { api, errText, useStore } from '../store/store';
import { preview } from '../audio/preview';
import { usePerform } from '../perform/performStore';
import { engine } from '../audio/engine';
import { Btn, fmtBytes, fmtTime, KeyBadge, Modal, Panel, SourceBadge, Stars, Unknown, VirtualList } from '../components/ui';
import { GenreLabel } from '../components/genre';
import { keyCodesShown, MatchBadge, setKeyCodesShown } from '../components/match';
import { useWaveform, Waveform } from '../components/Waveform';
import { searchTracks } from '../App';
import { useDebounced } from '../hooks/hooks';
import { FlowBuilder } from './library/FlowBuilder';
import { NextTracks } from './library/NextTracks';

type Source = { kind: 'builtin'; id: string } | { kind: 'playlist'; id: string } | { kind: 'folder'; id: string } | { kind: 'duplicates' } | { kind: 'versions' };

type SortKey = 'title' | 'artist' | 'bpm' | 'key' | 'durationSec' | 'dateAdded' | 'rating' | 'energy' | 'genre';

// Long enough for a double-click to land on the same row before the list is sorted around the clicked track.
const RESORT_MS = 350;

export function LibraryView() {
  const { tracks, playlists, folders, selectedTrackId, selection, selectTrack, setSelection, toast } = useStore();
  const [source, setSource] = useState<Source>({ kind: 'builtin', id: 'all' });
  const [q, setQ] = useState('');
  const dq = useDebounced(q, 120);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'dateAdded', dir: -1 });
  const [matchFirst, setMatchFirst] = useState(true);
  const [onlyMatches, setOnlyMatches] = useState(false);
  const [showKeys, setShowKeys] = useState(keyCodesShown);
  const [refId, setRefId] = useState(selectedTrackId);
  const [flowFrom, setFlowFrom] = useState<Track | null>(null);
  const [dupIds, setDupIds] = useState<string[][]>([]);
  const [editing, setEditing] = useState<Playlist | 'new-smart' | null>(null);

  useEffect(() => {
    if (source.kind === 'duplicates') void api.duplicates().then((g) => setDupIds(g.map((x) => x.trackIds)));
    if (source.kind === 'versions') void api.versionGroups().then((g) => setDupIds(g.map((x) => x.trackIds)));
  }, [source, tracks]);

  // The track everything is compared with. Picking several tracks for a bulk edit keeps the last one.
  const picking = selection.length > 1;
  useEffect(() => {
    if (picking) return;
    const id = setTimeout(() => setRefId(selectedTrackId), selectedTrackId ? RESORT_MS : 0);
    return () => clearTimeout(id);
  }, [selectedTrackId, picking]);
  const picked = refId ? tracks.find((t) => t.id === refId) ?? null : null;
  const phrases = useMemo(() => parsePhrases(dq, tracks, picked), [dq, tracks, picked]);
  const reference = phrases?.reference ?? picked; // "fits with ..." in the search names its own track
  const matches = useMemo(() => {
    const m = new Map<string, TrackMatch>();
    if (reference) for (const t of tracks) if (t.id !== reference.id) m.set(t.id, matchTracks(reference, t));
    return m;
  }, [tracks, reference]);
  const keepOrder = (source.kind === 'playlist' && playlists.find((p) => p.id === source.id)?.kind === 'playlist') || source.kind === 'duplicates' || source.kind === 'versions';
  const byMatch = !!reference && matchFirst && !keepOrder;

  const list = useMemo(() => {
    let base: Track[];
    if (source.kind === 'builtin') base = filterByRules(tracks, BUILTIN_COLLECTIONS.find((c) => c.id === source.id)!.rules);
    else if (source.kind === 'folder') base = tracks.filter((t) => t.rootId === source.id);
    else if (source.kind === 'duplicates' || source.kind === 'versions') {
      const byId = new Map(tracks.map((t) => [t.id, t]));
      base = dupIds.flat().map((id) => byId.get(id)!).filter(Boolean);
    } else {
      const pl = playlists.find((p) => p.id === source.id);
      if (!pl) base = [];
      else if (pl.kind === 'smart' && pl.rules) base = filterByRules(tracks, pl.rules);
      else {
        const byId = new Map(tracks.map((t) => [t.id, t]));
        base = pl.trackIds.map((id) => byId.get(id)!).filter(Boolean);
      }
    }
    let res = searchTracks(base, dq);
    if (phrases) {
      // Everyday phrases, plus any track that literally has those words in its title or tags.
      const literal = new Set(res.map((t) => t.id));
      const meant = new Set(searchTracks(base.filter(phrases.test), phrases.rest).map((t) => t.id));
      res = base.filter((t) => literal.has(t.id) || meant.has(t.id));
    }
    if (reference && onlyMatches) res = res.filter((t) => t.id === reference.id || !['clash', 'unknown'].includes(matches.get(t.id)!.label));
    if (keepOrder && !dq) return res;
    const k = sort.key;
    return [...res].sort((a, b) => {
      if (byMatch) {
        if (a.id === reference.id || b.id === reference.id) return a.id === reference.id ? -1 : 1;
        const d = compareMatch(matches.get(a.id)!, matches.get(b.id)!);
        if (d) return d;
      }
      if (k === 'genre') return a.title.localeCompare(b.title); // grouped below
      const va = a[k] ?? (typeof a[k] === 'number' ? -1 : '');
      const vb = b[k] ?? (typeof b[k] === 'number' ? -1 : '');
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });
  }, [tracks, playlists, source, dq, sort, dupIds, reference, matches, onlyMatches, byMatch, keepOrder, phrases]);

  // Sorted by genre, the list gets a heading per genre.
  const byGenre = sort.key === 'genre' && !byMatch && !keepOrder;
  const rows = useMemo<Array<Track | GenreGroup<Track>>>(() => (byGenre ? groupByGenre(list, sort.dir).flatMap((g) => [g, ...g.tracks]) : list), [byGenre, list, sort.dir]);
  const shown = useMemo(() => rows.filter((r): r is Track => 'id' in r), [rows]);
  const missingGenre = useMemo(() => tracks.filter((t) => !t.genre).length, [tracks]);

  const selected = selectedTrackId ? tracks.find((t) => t.id === selectedTrackId) : null;

  const onRowClick = (e: React.MouseEvent, t: Track) => {
    if (e.ctrlKey || e.metaKey) {
      setSelection(selection.includes(t.id) ? selection.filter((x) => x !== t.id) : [...selection, t.id]);
    } else if (e.shiftKey && selectedTrackId) {
      const a = shown.findIndex((x) => x.id === selectedTrackId);
      const b = shown.indexOf(t);
      const [s, en] = a < b ? [a, b] : [b, a];
      setSelection(shown.slice(s, en + 1).map((x) => x.id));
    } else {
      setSelection([t.id]);
    }
    selectTrack(t.id);
  };

  const sortBtn = (key: SortKey, label: string, cls = '') => (
    <button
      className={`text-left hover:text-white transition-colors ${!byMatch && sort.key === key ? 'text-[var(--gold)]' : ''} ${cls}`}
      onClick={() => {
        setSort({ key, dir: !byMatch && sort.key === key ? (-sort.dir as 1 | -1) : 1 });
        setMatchFirst(false);
      }}
    >
      {label}
      {!byMatch && sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </button>
  );

  // Rating gives way to the match while a track is picked; Track DNA still shows it.
  // A picked track shows the match instead of the genre, unless the list is sorted by genre.
  const showGenre = !reference || byGenre;
  const columns = { gridTemplateColumns: ['28px', 'minmax(0,1fr)', '60px', ...(showGenre ? ['minmax(110px,0.45fr)'] : []), ...(reference ? ['148px'] : []), ...(showKeys ? ['56px'] : []), '48px', ...(reference ? [] : ['72px'])].join(' ') };

  return (
    <div className="h-full grid grid-cols-12 gap-3 p-3 min-h-0">
      <Panel
        title="COLLECTIONS"
        className="col-span-3 min-h-0"
        bodyClass="overflow-auto p-3 space-y-5"
        right={
          <>
            <button title="Add music folder" onClick={() => void api.addFolderDialog().catch((e) => toast('error', errText(e)))} className="text-slate-400 hover:text-white">
              <FolderPlus className="w-4 h-4" />
            </button>
          </>
        }
      >
        {(['INBOX', 'MY MUSIC', 'DJ READY', 'MAINTENANCE'] as const).map((g) => (
          <div key={g}>
            <div className="label mb-1.5 px-2.5">{g}</div>
            {BUILTIN_COLLECTIONS.filter((c) => c.group === g).map((c) => (
              <TreeItem key={c.id} active={source.kind === 'builtin' && source.id === c.id} onClick={() => setSource({ kind: 'builtin', id: c.id })} count={filterByRules(tracks, c.rules).length} title={c.hint} testId={`col-${c.id}`}>
                {c.name}
              </TreeItem>
            ))}
            {g === 'MAINTENANCE' && (
              <>
                <TreeItem active={source.kind === 'duplicates'} onClick={() => setSource({ kind: 'duplicates' })} title="Identical audio content (SHA-256)">
                  Exact Duplicates
                </TreeItem>
                <TreeItem active={source.kind === 'versions'} onClick={() => setSource({ kind: 'versions' })} title="Several files of the same production">
                  Versions
                </TreeItem>
              </>
            )}
          </div>
        ))}
        <div>
          <div className="flex items-center justify-between mb-1.5 px-2.5">
            <span className="label">PLAYLISTS</span>
            <span className="flex gap-1.5">
              <button
                title="New playlist"
                data-testid="new-playlist"
                onClick={async () => {
                  const pl = await api.createPlaylist(`Playlist ${playlists.filter((p) => p.kind === 'playlist').length + 1}`, 'playlist', null, null);
                  await useStore.getState().refreshMeta();
                  setSource({ kind: 'playlist', id: pl.id });
                }}
                className="text-slate-400 hover:text-white"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button title="New smart collection" onClick={() => setEditing('new-smart')} className="text-slate-400 hover:text-white">
                <Wand2 className="w-3.5 h-3.5" />
              </button>
              <button
                title="New folder"
                onClick={async () => {
                  await api.createPlaylist('New folder', 'folder', null, null);
                  await useStore.getState().refreshMeta();
                }}
                className="text-slate-400 hover:text-white"
              >
                <Folder className="w-3.5 h-3.5" />
              </button>
            </span>
          </div>
          <PlaylistTree parentId={null} source={source} setSource={setSource} onEdit={setEditing} depth={0} />
          {!playlists.length && <p className="text-[13px] text-slate-500">No playlists yet.</p>}
        </div>
        <div>
          <div className="label mb-1.5 px-2.5">FOLDERS</div>
          {folders.map((f) => (
            <TreeItem key={f.id} active={source.kind === 'folder' && source.id === f.id} onClick={() => setSource({ kind: 'folder', id: f.id })} count={f.trackCount} title={f.path}>
              <span className={f.online ? '' : 'text-amber-300'}>
                {f.path.split(/[\\/]/).filter(Boolean).pop()} {!f.online && '(offline)'}
              </span>
            </TreeItem>
          ))}
          {!folders.length && <p className="text-[13px] text-slate-500">Drop a folder anywhere in the window.</p>}
        </div>
      </Panel>

      <Panel
        title={sourceTitle(source, playlists, folders)}
        className="col-span-5 min-h-0"
        bodyClass="flex flex-col min-h-0"
        right={<span className="text-[12px] font-mono font-medium tracking-wide px-2.5 py-1 rounded-full bg-white/[0.05] text-slate-300" data-testid="library-count">{list.length} TRACKS</span>}
      >
        <div className="px-3 py-3 flex items-center gap-2 border-b border-white/[0.05]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input data-testid="library-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={showKeys ? 'Search · 124 = BPM · 8A = key' : 'Try "fits with …", "calm" or "a bit faster"'} className="field w-full !pl-10 !py-2" />
          </div>
          <Btn
            active={byGenre}
            testId="sort-genre"
            disabled={keepOrder}
            title={keepOrder ? 'This list keeps its own order' : 'Put the tracks in groups, one per genre'}
            onClick={() => {
              setSort(byGenre ? { key: 'dateAdded', dir: -1 } : { key: 'genre', dir: 1 });
              setMatchFirst(byGenre);
            }}
          >
            BY GENRE
          </Btn>
          <Btn
            active={showKeys}
            testId="toggle-keys"
            title="Show the key codes DJs use, such as 8A. You do not need them: the match already takes them into account."
            onClick={() => {
              setKeyCodesShown(!showKeys);
              setShowKeys(!showKeys);
            }}
          >
            KEY CODES
          </Btn>
        </div>
        {phrases && (
          <p className="px-4 py-2 text-[14px] text-slate-300 border-b border-white/[0.05]" data-testid="search-understood">
            {phrases.understood.length > 0 && (
              <>
                Showing: <span className="text-white">{phrases.understood.join(' · ')}</span>{' '}
              </>
            )}
            {phrases.problem && <span className="text-amber-200">{phrases.problem}</span>}
          </p>
        )}
        {reference && (
          <div className="px-4 py-2.5 flex items-center gap-2 flex-wrap border-b border-white/[0.05] bg-emerald-400/[0.05]" data-testid="match-bar">
            <span className="text-[14px] text-slate-300 truncate flex-1 min-w-[160px]">
              What fits after <b className="font-semibold text-white">{reference.title}</b>
            </span>
            {!keepOrder && (
              <Btn size="xs" active={matchFirst} onClick={() => setMatchFirst(!matchFirst)} testId="match-first">
                BEST FIRST
              </Btn>
            )}
            <Btn size="xs" active={onlyMatches} onClick={() => setOnlyMatches(!onlyMatches)} testId="only-matches">
              ONLY MATCHES
            </Btn>
            <Btn
              size="xs"
              title="Back to the normal list"
              testId="clear-match"
              onClick={() => {
                setSelection([]);
                selectTrack(null);
                if (phrases?.reference) setQ('');
              }}
            >
              CLEAR
            </Btn>
          </div>
        )}
        {byGenre && <GenreStatus missing={missingGenre} />}
        {selection.length > 1 && <BulkBar ids={selection} onDone={() => setSelection([])} />}
        <div style={columns} className="grid gap-3 px-4 py-2 text-[11px] font-semibold tracking-[0.1em] text-slate-500 border-b border-white/[0.05]">
          <span />
          {sortBtn('title', 'TITLE / ARTIST')}
          {sortBtn('bpm', 'BPM', 'text-right')}
          {showGenre && sortBtn('genre', 'GENRE')}
          {reference && (
            <button className={`text-left hover:text-white transition-colors ${byMatch ? 'text-[var(--gold)]' : ''}`} disabled={keepOrder} onClick={() => setMatchFirst(true)}>
              MATCH{byMatch ? ' ▼' : ''}
            </button>
          )}
          {showKeys && sortBtn('key', 'KEY')}
          {sortBtn('durationSec', 'TIME', 'text-right')}
          {!reference && sortBtn('rating', 'RATING')}
        </div>
        {rows.length ? (
          <VirtualList
            key={byMatch ? reference.id : byGenre ? 'genre' : 'list'} // back to the top when the list is sorted around a new track
            testId="track-list"
            className="flex-1 min-h-0"
            items={rows}
            rowHeight={56}
            render={(t, i) => {
              if (!('id' in t)) {
                return (
                  <div data-testid="genre-heading" className="h-full flex items-end gap-2.5 px-4 pb-2 border-b border-[var(--gold)]/40 bg-black/30">
                    <span className="text-[19px] font-semibold text-[var(--gold)] truncate">{t.name || 'No genre yet'}</span>
                    <span className="text-[14px] text-slate-300 pb-px whitespace-nowrap">{t.tracks.length === 1 ? '1 track' : `${t.tracks.length} tracks`}</span>
                  </div>
                );
              }
              const match = matches.get(t.id);
              const dim = match?.label === 'clash';
              return (
              <div
                role="row"
                aria-selected={selection.includes(t.id)}
                data-testid="track-row"
                onClick={(e) => onRowClick(e, t)}
                onDoubleClick={() => void preview.play(t.id, shown.map((x) => x.id))}
                style={columns}
                className={`group grid gap-3 items-center px-4 h-full cursor-default border-b border-white/[0.05] transition-colors duration-150 ${
                  selection.includes(t.id) ? 'bg-[var(--gold)]/[0.12] shadow-[inset_3px_0_0_var(--gold)]' : i % 2 ? 'bg-white/[0.035] hover:bg-white/[0.07]' : 'hover:bg-white/[0.06]'
                } ${t.fileStatus !== 'ok' ? 'opacity-60' : ''}`}
              >
                <button
                  aria-label={`Preview ${t.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void preview.play(t.id, shown.map((x) => x.id));
                  }}
                  disabled={t.fileStatus !== 'ok'}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 group-hover:text-[#0a0b0e] group-hover:bg-[#f5f1e8] hover:scale-110 transition-all disabled:text-slate-700 disabled:group-hover:bg-transparent"
                >
                  <Play className="w-3.5 h-3.5 fill-current ml-px" />
                </button>
                <div className="min-w-0">
                  <div className={`text-[15px] truncate flex items-center gap-1.5 ${dim ? 'text-slate-500' : 'font-medium text-white'}`}>
                    {t.favorite && <Heart className="w-3 h-3 text-pink-400 fill-pink-400 shrink-0" />}
                    {t.isDemo && <span className="text-[11px] font-mono px-1 rounded bg-white/10 text-slate-300">DEMO</span>}
                    {t.isOwnProduction && <span className="text-[11px] font-mono px-1 rounded bg-[#C9A66B]/20 text-[#C9A66B]">MINE</span>}
                    <span className="truncate">{t.title}</span>
                  </div>
                  <div className={`text-[13px] truncate flex items-center gap-1 ${dim ? 'text-slate-500' : 'text-slate-400'}`}>
                    {t.fileStatus !== 'ok' && <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />}
                    {t.analysisState === 'running' && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                    {t.artist || <Unknown label="Unknown artist" />}
                    {t.versionLabel ? ` · ${t.versionLabel}` : ''}
                  </div>
                </div>
                <span className={`text-[15px] font-mono font-medium text-right ${!t.bpm ? 'text-slate-600' : dim ? 'text-slate-500' : 'text-amber-300'}`}>{t.bpm ? t.bpm.toFixed(1) : '—'}</span>
                {showGenre && <GenreLabel t={t} dim={dim} />}
                {reference && <span>{match ? <MatchBadge match={match} /> : <span className="text-[13px] font-semibold text-[var(--gold)]">SELECTED</span>}</span>}
                {showKeys && <KeyBadge k={t.key} />}
                <span className={`text-[13px] font-mono text-right ${dim ? 'text-slate-500' : 'text-slate-300'}`}>{fmtTime(t.durationSec)}</span>
                {!reference && <Stars value={t.rating} />}
              </div>
              );
            }}
          />
        ) : (
          <EmptyList hasTracks={tracks.length > 0} />
        )}
      </Panel>

      <div className="col-span-4 min-h-0">{selected ? <TrackDna key={selected.id} t={selected} showKeys={showKeys} onBuildFlow={() => setFlowFrom(selected)} /> : <Panel title="TRACK DNA" className="h-full" bodyClass="p-4 text-sm text-slate-300">Click a track to see what fits after it.</Panel>}</div>

      {flowFrom && <FlowBuilder start={flowFrom} onClose={() => setFlowFrom(null)} onSaved={(id) => setSource({ kind: 'playlist', id })} />}
      {editing && <SmartEditor playlist={editing === 'new-smart' ? null : editing} onClose={() => setEditing(null)} onSaved={(id) => setSource({ kind: 'playlist', id })} />}
    </div>
  );
}

function sourceTitle(s: Source, playlists: Playlist[], folders: Array<{ id: string; path: string }>): string {
  if (s.kind === 'builtin') return BUILTIN_COLLECTIONS.find((c) => c.id === s.id)!.name.toUpperCase();
  if (s.kind === 'playlist') return (playlists.find((p) => p.id === s.id)?.name ?? 'PLAYLIST').toUpperCase();
  if (s.kind === 'folder') return (folders.find((f) => f.id === s.id)?.path.split(/[\\/]/).pop() ?? 'FOLDER').toUpperCase();
  return s.kind === 'duplicates' ? 'EXACT DUPLICATES' : 'VERSIONS';
}

function EmptyList({ hasTracks }: { hasTracks: boolean }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6 text-center">
      {hasTracks ? (
        <p className="text-xs text-slate-400">No tracks here.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-white">Add your music</p>
          <p className="text-xs text-slate-400">Drop a folder here, or choose one. Files are only read.</p>
          <Btn cat="creative" onClick={() => void api.addFolderDialog()}>
            <FolderPlus className="w-3.5 h-3.5" /> ADD MUSIC FOLDER
          </Btn>
        </div>
      )}
    </div>
  );
}

function TreeItem({ children, active, onClick, count, title, testId, depth = 0 }: { children: React.ReactNode; active: boolean; onClick: () => void; count?: number; title?: string; testId?: string; depth?: number }) {
  return (
    <button
      data-testid={testId}
      onClick={onClick}
      title={title}
      style={{ paddingLeft: 10 + depth * 12 }}
      className={`w-full flex items-center justify-between gap-2 pr-2.5 py-1.5 rounded-lg text-[15px] text-left transition-colors ${active ? 'bg-white/[0.07] text-white shadow-[inset_2px_0_0_var(--gold)]' : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'}`}
    >
      <span className="truncate">{children}</span>
      {count !== undefined && <span className={`text-[12px] font-mono ${active ? 'text-[var(--gold)]' : count ? 'text-slate-500' : 'text-slate-700'}`}>{count}</span>}
    </button>
  );
}

function PlaylistTree({ parentId, source, setSource, onEdit, depth }: { parentId: string | null; source: Source; setSource: (s: Source) => void; onEdit: (p: Playlist) => void; depth: number }) {
  const playlists = useStore((s) => s.playlists);
  const tracks = useStore((s) => s.tracks);
  const toast = useStore((s) => s.toast);
  const [renaming, setRenaming] = useState<string | null>(null);
  const children = playlists.filter((p) => p.parentId === parentId);
  return (
    <>
      {children.map((p) => (
        <div key={p.id} className="group">
          {renaming === p.id ? (
            <input
              autoFocus
              defaultValue={p.name}
              className="field w-full"
              onBlur={async (e) => {
                await api.renamePlaylist(p.id, e.target.value.trim() || p.name);
                setRenaming(null);
                await useStore.getState().refreshMeta();
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <div className="flex items-center" onDoubleClick={() => setRenaming(p.id)}>
              <div className="flex-1 min-w-0">
                <TreeItem
                  depth={depth}
                  active={source.kind === 'playlist' && source.id === p.id}
                  onClick={() => p.kind !== 'folder' && setSource({ kind: 'playlist', id: p.id })}
                  count={p.kind === 'folder' ? undefined : p.kind === 'smart' && p.rules ? filterByRules(tracks, p.rules).length : p.trackIds.length}
                  title={p.kind === 'smart' ? 'Smart collection' : p.kind === 'folder' ? 'Folder' : 'Playlist'}
                >
                  {p.kind === 'smart' ? '✦ ' : p.kind === 'folder' ? '▸ ' : ''}
                  {p.name}
                </TreeItem>
              </div>
              <span className="hidden group-hover:flex gap-1 pl-1">
                {p.kind === 'smart' && (
                  <button title="Edit rules" onClick={() => onEdit(p)} className="text-slate-400 hover:text-white">
                    <Wand2 className="w-3 h-3" />
                  </button>
                )}
                {p.kind !== 'folder' && (
                  <button
                    title="Duplicate"
                    onClick={async () => {
                      await api.duplicatePlaylist(p.id);
                      await useStore.getState().refreshMeta();
                    }}
                    className="text-slate-400 hover:text-white"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                )}
                <button
                  title="Delete (tracks are not deleted)"
                  onClick={async () => {
                    await api.deletePlaylist(p.id);
                    await useStore.getState().refreshMeta();
                    toast('info', `Deleted "${p.name}". Tracks stay in the library.`);
                  }}
                  className="text-slate-400 hover:text-red-300"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            </div>
          )}
          {p.kind === 'folder' && <PlaylistTree parentId={p.id} source={source} setSource={setSource} onEdit={onEdit} depth={depth + 1} />}
        </div>
      ))}
    </>
  );
}

function BulkBar({ ids, onDone }: { ids: string[]; onDone: () => void }) {
  const allPlaylists = useStore((s) => s.playlists);
  const playlists = useMemo(() => allPlaylists.filter((p) => p.kind === 'playlist'), [allPlaylists]);
  const toast = useStore((s) => s.toast);
  const [tag, setTag] = useState('');
  const [genre, setGenre] = useState('');
  const apply = async (patch: TrackPatch & { addTags?: string[] }, msg: string) => {
    try {
      await api.bulkPatch(ids, patch);
      toast('success', `${msg} · ${ids.length} tracks`);
    } catch (e) {
      toast('error', errText(e));
    }
  };
  return (
    <div className="px-3 py-2 flex items-center gap-2 flex-wrap border-b border-white/[0.05] bg-[var(--gold)]/[0.08]" data-testid="bulk-bar">
      <span className="text-[13px] font-mono font-medium text-[var(--gold)]">{ids.length} SELECTED</span>
      <Btn size="xs" onClick={() => void apply({ favorite: true }, 'Marked favorite')}>
        <Heart className="w-3 h-3" /> FAV
      </Btn>
      <Btn size="xs" onClick={() => void apply({ djReady: true }, 'Marked DJ ready')}>DJ READY</Btn>
      <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="tag" className="field w-20 py-0.5" />
      <Btn size="xs" disabled={!tag.trim()} onClick={() => void apply({ addTags: [tag.trim().toLowerCase()] }, `Tagged "${tag.trim()}"`).then(() => setTag(''))}>
        + TAG
      </Btn>
      <input value={genre} onChange={(e) => setGenre(e.target.value)} placeholder="genre" list="genre-choices" className="field w-32 py-0.5" />
      <Btn size="xs" disabled={!genre.trim()} onClick={() => void apply({ genre: genre.trim() }, `Genre set to "${genre.trim()}"`).then(() => setGenre(''))}>
        SET GENRE
      </Btn>
      <select
        className="field py-0.5"
        value=""
        onChange={async (e) => {
          if (!e.target.value) return;
          await api.addToPlaylist(e.target.value, ids);
          await useStore.getState().refreshMeta();
          toast('success', `Added ${ids.length} tracks to playlist`);
        }}
      >
        <option value="">Add to playlist…</option>
        {playlists.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <Btn size="xs" onClick={() => void api.reanalyze(ids).then(() => toast('info', 'Queued for analysis'))}>
        <RefreshCw className="w-3 h-3" /> ANALYSE
      </Btn>
      <Btn size="xs" onClick={onDone}>
        CLEAR
      </Btn>
    </div>
  );
}

const VERSION_ROLES: Array<{ v: VersionRole; label: string }> = [
  { v: 'none', label: '—' },
  { v: 'preferred_dj', label: 'Preferred DJ version' },
  { v: 'current_master', label: 'Current master' },
  { v: 'release', label: 'Release' },
  { v: 'extended', label: 'Extended' },
  { v: 'wip', label: 'Work in progress' },
  { v: 'archived', label: 'Archived (never in sets)' },
  { v: 'do_not_play', label: 'Do not play' }
];

function TrackDna({ t, showKeys, onBuildFlow }: { t: Track; showKeys: boolean; onBuildFlow: () => void }) {
  const toast = useStore((s) => s.toast);
  const allPlaylists = useStore((s) => s.playlists);
  const playlists = useMemo(() => allPlaylists.filter((p) => p.kind === 'playlist'), [allPlaylists]);
  const wf = useWaveform(t.id, t.analysisState);
  const [details, setDetails] = useState<Awaited<ReturnType<typeof api.analysisDetails>>>([]);
  const [cues, setCues] = useState<CuePoint[]>([]);
  const [usedIn, setUsedIn] = useState<Array<{ setName: string }>>([]);
  const [tagInput, setTagInput] = useState('');
  const p = usePreviewPos(t.id);

  useEffect(() => {
    void api.analysisDetails(t.id).then(setDetails);
    void api.listCues(t.id).then(setCues);
    if (t.productionId) void api.setsUsingProduction(t.productionId).then(setUsedIn);
  }, [t.id, t.analysisState, t.productionId]);

  const patch = async (pt: TrackPatch) => {
    try {
      await api.patchTrack(t.id, pt);
    } catch (e) {
      toast('error', errText(e));
    }
  };

  const det = (f: string) => details.find((d) => d.field === f);

  return (
    <Panel
      title="TRACK DNA"
      className="h-full"
      bodyClass="overflow-auto p-4 space-y-4"
      right={
        <span className="flex gap-1">
          <Btn size="xs" cat="mixing" onClick={() => void preview.play(t.id)} disabled={t.fileStatus !== 'ok'} testId="dna-preview">
            <Play className="w-3 h-3" /> PREVIEW
          </Btn>
          <Btn size="xs" onClick={() => void loadTo('A', t.id)} disabled={t.fileStatus !== 'ok'} title="Load on deck A">
            →A
          </Btn>
          <Btn size="xs" onClick={() => void loadTo('B', t.id)} disabled={t.fileStatus !== 'ok'} title="Load on deck B">
            →B
          </Btn>
        </span>
      }
    >
      <div>
        <input
          className="bg-transparent font-display text-[24px] tracking-tight text-white w-full outline-none focus:bg-black/40 rounded-md px-1 -mx-1"
          defaultValue={t.title}
          onBlur={(e) => e.target.value.trim() && e.target.value !== t.title && void patch({ title: e.target.value.trim() })}
          aria-label="Title"
        />
        <input
          className="bg-transparent text-[16px] text-slate-400 w-full outline-none focus:bg-black/40 rounded-md px-1 -mx-1"
          defaultValue={t.artist}
          placeholder="Unknown artist"
          onBlur={(e) => e.target.value !== t.artist && void patch({ artist: e.target.value })}
          aria-label="Artist"
        />
      </div>

      {t.fileStatus !== 'ok' && (
        <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-2 text-[14px] text-amber-200 flex items-center justify-between gap-2">
          <span>
            File is <b>{t.fileStatus}</b>. The record is kept{t.fileStatus === 'offline' ? ' — the drive may be disconnected' : ''}.
          </span>
          <Btn size="xs" cat="energy" onClick={() => void api.relinkDialog(t.id).then((r) => r && toast('success', 'Relinked'))}>
            RELINK
          </Btn>
        </div>
      )}

      <Waveform data={wf} position={p.trackId === t.id ? p.position : 0} duration={t.durationSec} cues={cues} height={64} onSeek={(s) => (p.trackId === t.id ? preview.seek(s) : void preview.play(t.id).then(() => preview.seek(s)))} className="rounded-xl bg-black/40" />

      <NextTracks t={t} onBuildFlow={onBuildFlow} />

      <div className="grid grid-cols-2 gap-2">
        <ValueCell label="BPM" source={t.bpmSource} confidence={t.bpmConfidence} method={det('bpm')}>
          <NumberEdit value={t.bpm} step={0.01} min={40} max={250} onCommit={(v) => void patch({ bpm: v })} testId="dna-bpm" />
        </ValueCell>
        {showKeys && (
          <ValueCell label="KEY (CAMELOT)" source={t.keySource} confidence={t.keyConfidence} method={det('key')}>
            <TextEdit value={t.key} onCommit={(v) => void patch({ key: v || null })} placeholder="UNKNOWN" />
          </ValueCell>
        )}
        <ValueCell label="ENERGY (ESTIMATE)" source={t.energySource} method={det('energy')}>
          <NumberEdit value={t.energy} step={0.1} min={0} max={10} onCommit={(v) => void patch({ energy: v })} />
        </ValueCell>
        <ValueCell label="LENGTH">
          <span className="font-mono text-[22px] font-semibold tracking-tight">{fmtTime(t.durationSec)}</span>
        </ValueCell>
        <ValueCell label="LOUDNESS (RMS / PEAK)">
          <span className="font-mono text-xs">{t.rmsDb !== null ? `${t.rmsDb.toFixed(1)} / ${t.peakDb?.toFixed(1)} dBFS` : <Unknown />}</span>
        </ValueCell>
        <ValueCell label="AUDIBLE START / END">
          <span className="font-mono text-xs">{t.audioStartSec !== null ? `${t.audioStartSec.toFixed(2)} s / ${fmtTime(t.audioEndSec)}` : <Unknown />}</span>
        </ValueCell>
      </div>

      <div className="flex items-center gap-3 flex-wrap text-[14px]">
        <Stars value={t.rating} onChange={(v) => void patch({ rating: v })} />
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={t.favorite} onChange={(e) => void patch({ favorite: e.target.checked })} /> <Heart className="w-3 h-3" /> Favorite
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={t.djReady} onChange={(e) => void patch({ djReady: e.target.checked })} /> <Star className="w-3 h-3" /> DJ ready
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={t.isOwnProduction} onChange={(e) => void patch({ isOwnProduction: e.target.checked })} /> My production
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <GenreField t={t} onSave={(genre) => void patch({ genre })} />
        <label className="space-y-0.5">
          <span className="label">VERSION ROLE</span>
          <select className="field w-full" value={t.versionRole} onChange={(e) => void patch({ versionRole: e.target.value as VersionRole })}>
            {VERSION_ROLES.map((r) => (
              <option key={r.v} value={r.v}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1">
        <span className="label">TAGS</span>
        <div className="flex flex-wrap gap-1">
          {t.tags.map((tag) => (
            <button key={tag} onClick={() => void patch({ tags: t.tags.filter((x) => x !== tag) })} className="text-[13px] px-2.5 py-1 rounded-full bg-white/[0.07] border border-white/[0.06] hover:bg-red-500/25 hover:border-red-400/40 transition-colors" title="Remove tag">
              {tag} ×
            </button>
          ))}
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && tagInput.trim()) {
                void patch({ tags: [...new Set([...t.tags, tagInput.trim().toLowerCase()])] });
                setTagInput('');
              }
            }}
            placeholder="+ tag (opener, closer, emergency…)"
            className="field py-0.5 flex-1 min-w-[120px]"
          />
        </div>
      </div>

      <label className="block space-y-0.5">
        <span className="label">NOTES</span>
        <textarea className="field w-full h-14 resize-none" defaultValue={t.notes} onBlur={(e) => e.target.value !== t.notes && void patch({ notes: e.target.value })} />
      </label>

      <div className="flex items-center gap-1.5 flex-wrap">
        <select
          className="field py-0.5"
          value=""
          onChange={async (e) => {
            if (!e.target.value) return;
            await api.addToPlaylist(e.target.value, [t.id]);
            await useStore.getState().refreshMeta();
            toast('success', 'Added to playlist');
          }}
        >
          <option value="">
            Add to playlist…
          </option>
          {playlists.map((pl) => (
            <option key={pl.id} value={pl.id}>
              {pl.name}
            </option>
          ))}
        </select>
        <Btn size="xs" onClick={() => void api.reanalyze([t.id])}>
          <RefreshCw className="w-3 h-3" /> RE-ANALYSE
        </Btn>
        <Btn size="xs" onClick={() => void api.revealFile(t.id)} disabled={t.fileStatus !== 'ok'}>
          SHOW IN FOLDER
        </Btn>
        <ListPlus className="hidden" />
        <Sparkles className="hidden" />
      </div>

      {usedIn.length > 0 && <p className="text-[13px] text-sky-300">Used in {usedIn.length} set(s): {[...new Set(usedIn.map((u) => u.setName))].join(', ')}</p>}

      <div className="rounded-xl bg-black/30 border border-white/[0.04] px-3 py-2.5 space-y-1 text-[12px] font-code text-slate-500 select-text">
        <div className="truncate" title={t.path}>
          {t.path}
        </div>
        <div>
          {t.format.toUpperCase()} {t.codec ? `· ${t.codec}` : ''} · {t.sampleRate ? `${(t.sampleRate / 1000).toFixed(1)} kHz` : '? kHz'} · {t.bitDepth ? `${t.bitDepth}-bit` : ''} {t.channels ? `· ${t.channels} ch` : ''} · {fmtBytes(t.sizeBytes)}
        </div>
        <div>
          SHA-256 {t.hash ? `${t.hash.slice(0, 16)}…` : 'pending'} · Analysis: {t.analysisState}
          {t.analysisError ? ` — ${t.analysisError}` : ''}
        </div>
        {details.length > 0 && <div>Method: {details[0].method} {details[0].version}</div>}
      </div>
    </Panel>
  );
}

/** What is going on when tracks still lack a genre. */
function GenreStatus({ missing }: { missing: number }) {
  const analysis = useStore((s) => s.analysis);
  const left = analysis ? analysis.queued + analysis.running : 0;
  if (!missing && !left) return null;
  const one = missing === 1;
  return (
    <p className="px-4 py-2 text-[14px] text-slate-300 border-b border-white/[0.05]" data-testid="genre-status">
      {left > 0 && !analysis?.paused
        ? `Listening to your music to find the genre. ${left} left, about half a minute each.`
        : left > 0
          ? 'Analysis is paused. Genres are found when it continues.'
          : `EchoLive could not find a genre for ${one ? '1 track' : `${missing} tracks`}. Click ${one ? 'it' : 'one'} and type the genre in Track DNA.`}
    </p>
  );
}

function GenreField({ t, onSave }: { t: Track; onSave: (genre: string) => void }) {
  const tracks = useStore((s) => s.tracks);
  const choices = useMemo(() => genreChoices(tracks), [tracks]);
  const guessed = isGuessed(t);
  return (
    <div className="space-y-1" data-testid="dna-genre">
      <label className="block space-y-0.5">
        <span className="label">GENRE</span>
        <input
          key={t.genre}
          list="genre-choices"
          className="field w-full !text-[16px]"
          defaultValue={t.genre}
          placeholder="Choose or type a genre"
          onBlur={(e) => e.target.value.trim() !== t.genre && onSave(e.target.value.trim())}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <datalist id="genre-choices">
          {choices.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </label>
      {guessed && (
        <div className="space-y-1.5">
          <p className="text-[14px] text-slate-300">{isUnsure(t) ? 'Guessed from the sound. Not sure.' : 'Guessed from the sound.'}</p>
          <div className="flex gap-1.5 flex-wrap">
            <Btn size="xs" onClick={() => onSave(t.genre)} testId="genre-keep">
              THAT IS RIGHT
            </Btn>
            {t.genreAlternative && (
              <Btn size="xs" onClick={() => onSave(t.genreAlternative!)} testId="genre-alternative" title="The second-best guess">
                IT IS {t.genreAlternative.toUpperCase()}
              </Btn>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

async function loadTo(deck: 'A' | 'B', id: string) {
  if (!engine.ready) await engine.init();
  const ok = await usePerform.getState().loadToDeck(deck, id);
  if (ok) useStore.getState().toast('success', `Loaded on deck ${deck}. Open Perform to play.`);
}

function usePreviewPos(_id: string) {
  void _id;
  const [s, setS] = useState(preview.state);
  useEffect(() => preview.subscribe(setS), []);
  return s;
}

function ValueCell({ label, source, confidence, method, children }: { label: string; source?: Track['bpmSource']; confidence?: number | null; method?: { method: string; version: string; confidence: number | null; value: unknown }; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/[0.05] px-3 py-2.5 space-y-1.5" title={method ? `Measured by ${method.method} ${method.version}: ${String(method.value)}` : undefined}>
      <span className="label !text-[11px] leading-tight block">{label}</span>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        {source && <span className="shrink-0 mb-1"><SourceBadge source={source} confidence={confidence} /></span>}
      </div>
    </div>
  );
}

function NumberEdit({ value, step, min, max, onCommit, testId }: { value: number | null; step: number; min: number; max: number; onCommit: (v: number | null) => void; testId?: string }) {
  const [v, setV] = useState(value === null ? '' : String(Number(value.toFixed(2))));
  useEffect(() => setV(value === null ? '' : String(Number(value.toFixed(2)))), [value]);
  return (
    <input
      data-testid={testId}
      className="bg-transparent font-mono text-[22px] font-semibold tracking-tight w-full outline-none focus:bg-black/40 rounded-md px-1 -mx-1 placeholder:text-slate-600 placeholder:italic placeholder:text-base placeholder:font-normal"
      value={v}
      placeholder="UNKNOWN"
      inputMode="decimal"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const n = v.trim() === '' ? null : Number(v.replace(',', '.'));
        if (n !== null && (!Number.isFinite(n) || n < min || n > max)) {
          setV(value === null ? '' : String(value));
          return;
        }
        if (n !== value) onCommit(n === null ? null : Math.round(n / step) * step);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

function TextEdit({ value, onCommit, placeholder }: { value: string | null; onCommit: (v: string) => void; placeholder?: string }) {
  return (
    <input
      key={value ?? ''}
      className="bg-transparent font-mono text-[22px] font-semibold tracking-tight w-full outline-none focus:bg-black/40 rounded-md px-1 -mx-1 placeholder:text-slate-600 placeholder:italic placeholder:text-base placeholder:font-normal"
      defaultValue={value ?? ''}
      placeholder={placeholder}
      onBlur={(e) => e.target.value.trim() !== (value ?? '') && onCommit(e.target.value.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

// ------------------------------------------------------------------ smart collection editor

const FIELDS: Array<{ f: RuleField; label: string; type: 'text' | 'num' | 'bool' | 'enum'; values?: string[] }> = [
  { f: 'title', label: 'Title', type: 'text' },
  { f: 'artist', label: 'Artist', type: 'text' },
  { f: 'genre', label: 'Genre', type: 'text' },
  { f: 'tag', label: 'Tag', type: 'text' },
  { f: 'bpm', label: 'BPM', type: 'num' },
  { f: 'key', label: 'Key (Camelot)', type: 'text' },
  { f: 'energy', label: 'Energy', type: 'num' },
  { f: 'rating', label: 'Rating', type: 'num' },
  { f: 'durationSec', label: 'Length (s)', type: 'num' },
  { f: 'dateAddedDays', label: 'Added (days ago)', type: 'num' },
  { f: 'lastPlayedDays', label: 'Last played (days ago)', type: 'num' },
  { f: 'favorite', label: 'Favorite', type: 'bool' },
  { f: 'djReady', label: 'DJ ready', type: 'bool' },
  { f: 'isOwnProduction', label: 'My production', type: 'bool' },
  { f: 'heard', label: 'Heard', type: 'bool' },
  { f: 'format', label: 'Format', type: 'text' },
  { f: 'fileStatus', label: 'File status', type: 'enum', values: ['ok', 'missing', 'offline', 'unsupported', 'corrupt'] },
  { f: 'analysisState', label: 'Analysis', type: 'enum', values: ['pending', 'running', 'done', 'error', 'unsupported'] }
];

const OPS: Record<string, Array<{ op: RuleOp; label: string }>> = {
  text: [
    { op: 'contains', label: 'contains' },
    { op: 'not_contains', label: 'does not contain' },
    { op: 'eq', label: 'is' },
    { op: 'neq', label: 'is not' },
    { op: 'is_unknown', label: 'is unknown' },
    { op: 'is_known', label: 'is known' }
  ],
  num: [
    { op: 'between', label: 'between' },
    { op: 'gte', label: '≥' },
    { op: 'lte', label: '≤' },
    { op: 'eq', label: '=' },
    { op: 'is_unknown', label: 'is unknown' },
    { op: 'is_known', label: 'is known' }
  ],
  bool: [
    { op: 'is_true', label: 'is yes' },
    { op: 'is_false', label: 'is no' }
  ],
  enum: [
    { op: 'eq', label: 'is' },
    { op: 'neq', label: 'is not' }
  ]
};

function SmartEditor({ playlist, onClose, onSaved }: { playlist: Playlist | null; onClose: () => void; onSaved: (id: string) => void }) {
  const tracks = useStore((s) => s.tracks);
  const [name, setName] = useState(playlist?.name ?? 'New smart collection');
  const [group, setGroup] = useState<RuleGroup>(playlist?.rules ?? { match: 'all', rules: [{ field: 'bpm', op: 'between', value: 120, value2: 126 }] });
  const rules = group.rules as Rule[];
  const count = useMemo(() => filterByRules(tracks, group).length, [tracks, group]);
  const setRule = (i: number, r: Partial<Rule>) => setGroup({ ...group, rules: rules.map((x, k) => (k === i ? { ...x, ...r } : x)) });
  const save = async () => {
    if (playlist) {
      await api.renamePlaylist(playlist.id, name);
      await api.updateSmartRules(playlist.id, group);
      onSaved(playlist.id);
    } else {
      const p = await api.createPlaylist(name, 'smart', null, group);
      onSaved(p.id);
    }
    await useStore.getState().refreshMeta();
    onClose();
  };
  return (
    <Modal title="SMART COLLECTION" onClose={onClose} wide>
      <div className="space-y-3">
        <input className="field w-full text-sm" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        <div className="flex items-center gap-2 text-xs">
          Match
          <select className="field" value={group.match} onChange={(e) => setGroup({ ...group, match: e.target.value as 'all' | 'any' })}>
            <option value="all">ALL rules (AND)</option>
            <option value="any">ANY rule (OR)</option>
          </select>
          <span className="ml-auto font-mono text-sky-300">{count} tracks match</span>
        </div>
        {rules.map((r, i) => {
          const def = FIELDS.find((f) => f.f === r.field) ?? FIELDS[0];
          const ops = OPS[def.type];
          const needsValue = !['is_true', 'is_false', 'is_unknown', 'is_known'].includes(r.op);
          return (
            <div key={i} className="flex items-center gap-2">
              <select
                className="field"
                value={r.field}
                onChange={(e) => {
                  const nd = FIELDS.find((f) => f.f === e.target.value)!;
                  setRule(i, { field: nd.f, op: OPS[nd.type][0].op, value: nd.type === 'enum' ? nd.values![0] : nd.type === 'num' ? 0 : '', value2: nd.type === 'num' ? 0 : null });
                }}
              >
                {FIELDS.map((f) => (
                  <option key={f.f} value={f.f}>
                    {f.label}
                  </option>
                ))}
              </select>
              <select className="field" value={r.op} onChange={(e) => setRule(i, { op: e.target.value as RuleOp })}>
                {ops.map((o) => (
                  <option key={o.op} value={o.op}>
                    {o.label}
                  </option>
                ))}
              </select>
              {needsValue &&
                (def.type === 'enum' ? (
                  <select className="field" value={String(r.value)} onChange={(e) => setRule(i, { value: e.target.value })}>
                    {def.values!.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ) : (
                  <input className="field w-28" value={String(r.value ?? '')} onChange={(e) => setRule(i, { value: def.type === 'num' ? Number(e.target.value) : e.target.value })} />
                ))}
              {needsValue && r.op === 'between' && <input className="field w-20" value={String(r.value2 ?? '')} onChange={(e) => setRule(i, { value2: Number(e.target.value) })} />}
              <button onClick={() => setGroup({ ...group, rules: rules.filter((_, k) => k !== i) })} className="text-slate-400 hover:text-red-300" aria-label="Remove rule">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
        <div className="flex justify-between">
          <Btn onClick={() => setGroup({ ...group, rules: [...rules, { field: 'genre', op: 'contains', value: '' }] })}>
            <Plus className="w-3 h-3" /> ADD RULE
          </Btn>
          <Btn cat="creative" onClick={() => void save()}>
            SAVE
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
