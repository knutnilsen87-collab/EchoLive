import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { engine, type EngineSnapshot } from '../audio/engine';
import { preview, type PreviewState } from '../audio/preview';

/** Engine snapshot refreshed on animation frames (~30 fps) while mounted. */
export function useEngine(fps = 30): EngineSnapshot {
  const [snap, setSnap] = useState(() => engine.snapshot());
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      if (t - last > 1000 / fps) {
        last = t;
        setSnap(engine.snapshot());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const off = engine.subscribe(() => setSnap(engine.snapshot()));
    return () => {
      cancelAnimationFrame(raf);
      off();
    };
  }, [fps]);
  return snap;
}

let previewState: PreviewState = preview.state;
const previewSubs = new Set<() => void>();
preview.subscribe((s) => {
  previewState = s;
  previewSubs.forEach((f) => f());
});

export function usePreview(): PreviewState {
  return useSyncExternalStore(
    (cb) => {
      previewSubs.add(cb);
      return () => previewSubs.delete(cb);
    },
    () => previewState
  );
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useInterval(fn: () => void, ms: number | null): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (ms === null) return;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}
