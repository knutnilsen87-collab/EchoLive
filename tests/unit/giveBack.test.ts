import { describe, expect, it } from 'vitest';
import { giveBack, SETTLE_SEC, stepTowards } from '@core/smart/giveBack';

const on = { playing: true, heard: true };
const silent = { playing: true, heard: false };
const off = { playing: false, heard: false };

describe('controls go back after help', () => {
  it('waits while both tracks are heard', () => expect(giveBack(on, on, true, 0)).toBe('wait'));
  it('resets a stopped deck at once', () => expect(giveBack(off, on, false, 0)).toBe('now'));
  it('glides on the deck that is alone on air', () => {
    expect(giveBack(on, off, true, 0)).toBe('glide');
    expect(giveBack(on, silent, true, SETTLE_SEC)).toBe('glide');
    expect(giveBack(silent, on, true, SETTLE_SEC)).toBe('now');
  });
  it('ignores a quick flick of the crossfader', () => expect(giveBack(on, silent, true, 0.3)).toBe('wait'));
  it('keeps a bass swap made before the new track is heard', () => expect(giveBack(on, silent, false, 10)).toBe('wait'));
  it('lands exactly on the old setting', () => {
    expect(stepTowards(-1, 0, 0.65)).toBeCloseTo(-0.35);
    expect(stepTowards(-0.3, 0, 0.65)).toBe(0);
    expect(stepTowards(0.4, 0.1, Infinity)).toBe(0.1);
  });
});
