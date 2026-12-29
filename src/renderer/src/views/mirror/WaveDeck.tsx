import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { audibleBands } from '@core/smart/companion';
import type { CuePoint } from '@shared/types';
import { engine, type DeckId, type EngineSnapshot } from '../../audio/engine';
import { fmtTime } from '../../components/ui';
import { useWaveform } from '../../components/Waveform';
import { jumpTo, onBeat } from '../../perform/helpers';
import { deleteCue, moveCue, storeHotCue, usePads } from '../../perform/pads';
import { trackOf } from '../../perform/performStore';
import { deckNo, LED } from './look';
import { cueColor, ZoomWave } from './MirrorWave';

// The large waveform of one deck as a timeline you can take hold of. Drag it to move through the track, click it to
// set a cue point there, drag a flag to move that cue point.

const START_PX = 5;
/** A deck that plays needs a deliberate pull before anything happens. */
const START_PLAYING_PX = 24;

/** In an automatic mix EchoLive owns the decks. Moving one of them would break the transition. */
const inMix = (id: DeckId) => {
  const a = engine.snapshot().automation;
  return !!a && (a.from === id || a.to === id);
};

interface ScrubOptions {
  /** Position in the track for a pointer at x (0..1), `from` being where the deck was when the drag began. */
  target: (from: number, x0: number, x: number) => number;
  onClick: (x: number) => void;
}

/**
 * Dragging a timeline. A stopped deck follows the hand. A playing deck keeps playing while the target is shown, and
 * jumps there when the mouse is let go, so nobody hears the search. Escape puts everything back.
 */
export function useScrub(id: DeckId, { target, onClick }: ScrubOptions) {
  const [ghost, setGhost] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; from: number; moved: boolean; to: number; track: string | null } | null>(null);
  const share = (e: ReactPointerEvent<HTMLElement>, clientX: number) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (clientX - r.left) / r.width;
  };
  const stop = () => {
    drag.current = null;
    setGhost(null);
    setDragging(false);
  };
  useEffect(() => {
    if (!dragging) return;
    const onKey = (e: KeyboardEvent) => {
      const g = drag.current;
      if (e.key !== 'Escape' || !g) return;
      const d = engine.snapshot().decks[id];
      if (!d.playing && d.trackId === g.track) engine.seek(id, g.from);
      stop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dragging, id]);

  return {
    /** Where a playing deck will jump to when the mouse is let go. */
    ghost,
    dragging,
    handlers: {
      onPointerDown(e: ReactPointerEvent<HTMLElement>) {
        const d = engine.snapshot().decks[id];
        if (e.button !== 0 || !d.loaded || inMix(id)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, from: d.position, moved: false, to: d.position, track: d.trackId };
      },
      onPointerMove(e: ReactPointerEvent<HTMLElement>) {
        const g = drag.current;
        if (!g) return;
        const d = engine.snapshot().decks[id];
        if (d.trackId !== g.track || inMix(id)) return stop();
        if (!g.moved && Math.abs(e.clientX - g.x) < (d.playing ? START_PLAYING_PX : START_PX)) return;
        if (!g.moved) setDragging(true);
        g.moved = true;
        g.to = Math.max(0, Math.min(d.duration - 0.05, target(g.from, share(e, g.x), share(e, e.clientX))));
        if (d.playing) setGhost(g.to);
        else {
          setGhost(null);
          engine.seek(id, g.to);
        }
      },
      onPointerUp(e: ReactPointerEvent<HTMLElement>) {
        const g = drag.current;
        if (!g) return;
        const back = Math.abs(e.clientX - g.x) < START_PLAYING_PX; // pulled back to where it began: changed their mind
        stop();
        if (!g.moved) onClick(share(e, e.clientX));
        else if (engine.snapshot().decks[id].playing && !back && !inMix(id)) jumpTo(id, g.to);
      },
      onPointerCancel: stop
    }
  };
}

/** The point the small cue bar is about: a new spot, or a cue that is already there. */
type Spot = { sec: number; x: number; cue: CuePoint | 'main' | null; track: string | null };

export function WaveDeck({ id, snap, showEq, seconds }: { id: DeckId; snap: EngineSnapshot; showEq: boolean; seconds: number }) {
  const d = snap.decks[id];
  const t = trackOf(d.trackId);
  const wf = useWaveform(d.trackId, t?.analysisState);
  const hot = usePads((s) => s.cues[id]).filter((c) => c.kind === 'hot' && c.slot !== null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [moving, setMoving] = useState<{ key: string; sec: number } | null>(null);
  const flag = useRef<{ x: number; moved: boolean } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const span = seconds * d.rate; // seconds of the track across the picture
  const scrub = useScrub(id, {
    target: (from, x0, x) => from - (x - x0) * span,
    onClick: (x) => {
      const now = engine.snapshot().decks[id].position;
      const sec = onBeat(id, now + (x - 0.5) * span);
      setSpot(sec >= 0 && sec < d.duration ? { sec, x, cue: null, track: d.trackId } : null);
    }
  });
  const center = scrub.ghost ?? d.position;
  const at = (sec: number) => (sec - center) / span + 0.5;
  const open = spot && spot.track === d.trackId && d.loaded ? spot : null;

  useEffect(() => {
    if (!spot) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('[data-cue-bar]')) setSpot(null);
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', close);
    };
  }, [spot]);

  const under = (clientX: number) => {
    const r = root.current!.getBoundingClientRect();
    const s = engine.snapshot().decks[id];
    return Math.max(0, Math.min(s.duration - 0.05, s.position + ((clientX - r.left) / r.width - 0.5) * span));
  };
  const flags: Array<{ key: string; sec: number; cue: CuePoint | 'main'; text: string; color: string }> = [
    ...(d.loaded ? [{ key: 'main', sec: d.cuePoint, cue: 'main' as const, text: 'CUE', color: LED.amber }] : []),
    ...hot.map((c) => ({ key: c.id, sec: c.positionSec, cue: c, text: 'ABCDEFGH'[c.slot!] ?? '', color: cueColor(c.slot) }))
  ];
  const act = (fn: () => void) => () => {
    setSpot(null);
    fn();
  };
  const item = 'h-[34px] min-w-[34px] rounded-md px-2 text-[17px] font-semibold leading-none';

  return (
    <div ref={root} className="relative select-none overflow-hidden" data-testid={`wave-${id}`}>
      <div {...scrub.handlers} data-testid={`scrub-${id}`} className="flex touch-none" title={d.loaded ? 'Drag to move through the track. Click to set a cue point' : undefined} style={{ cursor: !d.loaded ? 'default' : scrub.dragging ? 'grabbing' : 'grab' }}>
        <ZoomWave data={d.trackId ? wf : null} position={center} duration={d.duration} bpm={t?.bpm ?? null} firstBeat={t?.firstBeatSec ?? null} loop={d.loop} bands={showEq ? audibleBands(d.eq, d.filter) : null} height={88} windowSec={span} emptyLabel={d.trackId ? 'Not analysed yet' : `Deck ${deckNo(id)} is empty`} />
      </div>
      {flags.map((f) => {
        const x = at(moving?.key === f.key ? moving.sec : f.sec);
        if (x < -0.01 || x > 1.01) return null;
        const main = f.cue === 'main';
        return (
          <div key={f.key} className="pointer-events-none absolute inset-y-0 w-0" style={{ left: `${x * 100}%` }}>
            <span className="absolute inset-y-0 -left-px w-[2px]" style={{ background: f.color }} />
            <button type="button" data-testid={`flag-${id}-${main ? 'main' : (f.cue as CuePoint).slot}`} title={`${main ? 'CUE' : `Hot cue ${f.text}`} at ${fmtTime(f.sec)}. Drag to move it, click for more`}
              className={`pointer-events-auto absolute left-0 touch-none rounded-r-md px-[6px] text-[14px] font-bold leading-[20px] text-[#0b0d10] ${main ? 'bottom-0' : 'top-0'}`} style={{ background: f.color, cursor: 'ew-resize' }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                flag.current = { x: e.clientX, moved: false };
              }}
              onPointerMove={(e) => {
                const g = flag.current;
                if (!g || (!g.moved && Math.abs(e.clientX - g.x) < START_PX)) return;
                g.moved = true;
                setMoving({ key: f.key, sec: under(e.clientX) });
              }}
              onPointerUp={(e) => {
                const g = flag.current;
                flag.current = null;
                if (!g) return;
                if (!g.moved) return setSpot({ sec: f.sec, x: at(f.sec), cue: f.cue, track: d.trackId });
                const sec = onBeat(id, under(e.clientX));
                setMoving({ key: f.key, sec });
                if (f.cue === 'main') engine.setCuePoint(id, sec);
                void (f.cue === 'main' ? Promise.resolve() : moveCue(f.cue, sec)).then(() => setMoving(null));
              }}
              onPointerCancel={() => { flag.current = null; setMoving(null); }}
            >
              {f.text}
            </button>
          </div>
        );
      })}
      {scrub.ghost !== null && (
        <span data-testid={`ghost-${id}`} className="pointer-events-none absolute bottom-1 left-1/2 z-10 ml-3 whitespace-nowrap rounded-md bg-[#0b0e13] px-2 py-[3px] text-[17px] font-semibold tabular-nums text-white">
          Let go to jump to {fmtTime(scrub.ghost)}
        </span>
      )}
      {open && (
        <>
          <span className="pointer-events-none absolute inset-y-0 z-10 w-[2px] bg-white" style={{ left: `${at(open.sec) * 100}%` }} />
          <div data-cue-bar data-testid={`cue-bar-${id}`} role="group" aria-label={`Cue point at ${fmtTime(open.sec)}`} className="absolute top-1/2 z-20 flex -translate-y-1/2 items-center gap-1.5 rounded-lg border border-white/25 bg-[#0c0f14] p-1.5 shadow-[0_0_16px_6px_rgba(0,0,0,.7)]"
            style={open.x < 0.7 ? { left: `calc(${Math.max(0, open.x) * 100}% + 10px)` } : { right: `calc(${(1 - Math.min(1, open.x)) * 100}% + 10px)` }}>
            <span className="px-1.5 text-[17px] font-medium tabular-nums text-slate-200">{fmtTime(open.sec)}</span>
            {open.cue ? (
              <>
                <button type="button" className={`${item} bg-white/[0.14] text-white hover:bg-white/[0.24]`} disabled={inMix(id)} onClick={act(() => jumpTo(id, open.sec))}>Jump here</button>
                {open.cue !== 'main' && <button type="button" className={`${item} bg-red-500/20 text-red-200 hover:bg-red-500/35`} onClick={act(() => void deleteCue(open.cue as CuePoint))}>Delete</button>}
              </>
            ) : (
              <>
                <button type="button" className={`${item} text-[#0b0d10]`} style={{ background: LED.amber }} title="Set the CUE point here" onClick={act(() => engine.setCuePoint(id, open.sec))}>CUE</button>
                {[0, 1, 2, 3].map((slot) => {
                  const taken = hot.some((c) => c.slot === slot);
                  return (
                    <button key={slot} type="button" disabled={taken} title={taken ? `${'ABCD'[slot]} is in use. Drag its flag to move it, or click the flag to delete it` : `Save hot cue ${'ABCD'[slot]} here`}
                      className={`${item} ${taken ? 'bg-white/[0.06] text-slate-500' : 'bg-[#2f74ea] text-white hover:bg-[#4c8bf5]'}`} onClick={act(() => void storeHotCue(id, slot, open.sec))}>
                      {'ABCD'[slot]}
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
