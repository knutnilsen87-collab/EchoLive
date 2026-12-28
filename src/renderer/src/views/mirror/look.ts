import type { CSSProperties } from 'react';
import type { Led } from '@core/midi/xdjrx';
import type { DeckId } from '../../audio/engine';

// Shared look of the on-screen XDJ-RX: brushed charcoal metal, chrome edges, lit keys.

export const LED: Record<Led, string> = { amber: '#FFB02E', green: '#4DF36B', blue: '#3D9BFF', white: '#EAF4FF', red: '#FF3B47', none: '#AEB6C0' };
export const PRINT = '#EEF1F5';
export const DECK_COLOR: Record<DeckId, string> = { A: '#38BDF8', B: '#A78BFA' };
/** The unit says 1 and 2 where the engine says A and B. */
export const deckNo = (d: DeckId) => (d === 'A' ? 1 : 2);

/** Colour mixed towards near-black. pct is how much of the colour is left. */
export const dim = (color: string, pct: number, base = '#0e1013') => `color-mix(in srgb, ${color} ${pct}%, ${base})`;

let metal: string | null = null;

/**
 * Horizontal brush marks as a small tiling bitmap. A bitmap, not an SVG noise filter: the decks repaint
 * many times a second and a filter would be calculated again on each repaint.
 */
export function brushedMetal(): string {
  if (metal) return metal;
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return (metal = 'none');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y++) {
    for (let k = 0; k < 5; k++) {
      const len = 60 + rnd() * 300;
      const x = rnd() * w;
      g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${(0.008 + rnd() * 0.026).toFixed(3)})`;
      g.fillRect(x, y, len, 1);
      g.fillRect(x - w, y, len, 1); // wrap, so the tile has no seam
    }
  }
  return (metal = `url(${c.toDataURL('image/png')})`);
}

/** Turned metal: light reflected in opposite sectors, as on a spun aluminium disc. */
export const spunMetal = (dark: string, mid: string, light: string, from = 0) =>
  `conic-gradient(from ${from}deg, ${mid}, ${light} 28deg, ${mid} 62deg, ${dark} 105deg, ${mid} 150deg, ${light} 205deg, ${mid} 242deg, ${dark} 300deg, ${mid})`;

export const recess: CSSProperties = { background: 'linear-gradient(180deg, #0a0b0d, #1b1d21)', boxShadow: 'inset 0 2px 5px rgba(0,0,0,.9), 0 1px 0 rgba(255,255,255,.14)', border: '1px solid #050607' };
