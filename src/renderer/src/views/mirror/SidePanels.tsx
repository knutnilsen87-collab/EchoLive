import { useCallback, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DeckId, EngineSnapshot } from '../../audio/engine';
import { useHw } from '../../midi/hwStore';
import { unitFit } from '../XdjRxMirror';
import { DeckList } from './DeckList';
import { DECK_COLOR, deckNo } from './look';

// The room beside the on-screen XDJ-RX: one tall track list per deck, on the same side as the deck. The unit never
// gives up space for them. Where there is no room beside it, the lists stay in the unit's own display instead.

const MIN_WIDTH = 300;
const MAX_WIDTH = 620;
const GAP = 14;
const KEY = (id: DeckId) => `echolive.side.${id}`;

export interface SideState {
  box: (el: HTMLDivElement | null) => void;
  width: number;
  height: number;
  /** Width of the unit on screen. */
  unit: number;
  /** No room beside the unit. */
  narrow: boolean;
  open: Record<DeckId, boolean>;
  toggle(id: DeckId): void;
}

export function useSidePanels(): SideState {
  const [space, setSpace] = useState({ free: 0, unit: 0, height: 0 });
  const [open, setOpen] = useState<Record<DeckId, boolean>>(() => ({ A: localStorage.getItem(KEY('A')) !== 'off', B: localStorage.getItem(KEY('B')) !== 'off' }));
  const ro = useRef<ResizeObserver | null>(null);
  const box = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!el) return;
    const measure = () => {
      const unit = unitFit(el.clientWidth, el.clientHeight).width;
      setSpace({ free: (el.clientWidth - unit) / 2 - GAP, unit, height: el.clientHeight });
    };
    measure();
    ro.current = new ResizeObserver(measure);
    ro.current.observe(el);
  }, []);
  return {
    box,
    height: space.height,
    unit: space.unit,
    narrow: space.free < MIN_WIDTH,
    width: Math.min(MAX_WIDTH, space.free),
    open,
    toggle: (id) => {
      localStorage.setItem(KEY(id), open[id] ? 'off' : 'on');
      setOpen((s) => ({ ...s, [id]: !s[id] }));
    }
  };
}

interface PanelProps {
  id: DeckId;
  side: SideState;
  snap: EngineSnapshot;
  suggested: string | null;
  point: boolean;
}

export function SidePanel({ id, side, snap, suggested, point }: PanelProps) {
  const left = id === 'A';
  const place = left ? 'left-0' : 'right-0';
  const Hide = left ? ChevronLeft : ChevronRight;
  const Show = left ? ChevronRight : ChevronLeft;
  // The list to use now has an edge in the colour of its deck. The other one steps back.
  const active = useHw((s) => s.browseDeck === id) && (!snap.decks[id].playing || snap.decks[id].previewing);
  if (!side.open[id])
    return (
      <button type="button" data-testid={`side-${id}-show`} onClick={() => side.toggle(id)} aria-label={`Show the list for deck ${deckNo(id)}`} title={`Show the list for deck ${deckNo(id)}`}
        className={`absolute top-2 ${place} flex items-center gap-1 rounded-xl border border-white/10 bg-[#0b0e13]/80 px-2.5 py-2 text-[16px] font-semibold ${left ? '' : 'flex-row-reverse'}`} style={{ color: DECK_COLOR[id] }}>
        DECK {deckNo(id)}
        <Show className="h-5 w-5" />
      </button>
    );
  // Text follows the size of the panel: as large as the room allows, with 15 to 25 rows on screen.
  const font = Math.max(15, Math.min(21, side.width / 25, side.height / 50));
  return (
    <aside data-testid={`side-${id}`} aria-label={`Deck ${deckNo(id)} list`} style={{ width: side.width, fontSize: font, borderColor: active ? `${DECK_COLOR[id]}99` : 'rgba(255,255,255,.09)' }}
      className={`absolute inset-y-2 ${place} z-20 flex flex-col rounded-[18px] border bg-[#0b0e13]/80 p-[0.6em] text-slate-200`}>
      <DeckList id={id} snap={snap} suggested={suggested} point={point} rowHeight={Math.round(font * 2.2)}
        tool={
          <button type="button" data-testid={`side-${id}-hide`} onClick={() => side.toggle(id)} aria-label="Hide this list" title="Hide this list" className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.07] hover:text-white">
            <Hide className="h-6 w-6" />
          </button>
        }
      />
    </aside>
  );
}
