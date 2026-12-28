// Perform: the loudness warning and the timing of the build-up loop.
import { describe, expect, it } from 'vitest';
import { buildUpLength, loudnessGap } from '../../src/core/smart/coach';

it('warns about loudness only when TRIM has not evened it out', () => {
  expect(loudnessGap({ rmsDb: -9, trim: 0 }, { rmsDb: -20, trim: 4 })).toBe('quieter');
  expect(loudnessGap({ rmsDb: -14, trim: 0 }, { rmsDb: -8, trim: 0 })).toBe('louder');
  expect(loudnessGap({ rmsDb: -14, trim: 0 }, { rmsDb: -8, trim: -6 })).toBeNull();
  expect(loudnessGap({ rmsDb: null, trim: 0 }, { rmsDb: -8, trim: 0 })).toBeNull();
});

describe('build-up loop', () => {
  it('gets shorter and lets go on a bar line after four bars', () => {
    expect([0, 7.9, 8, 12, 14, 15.9].map((b) => buildUpLength(b))).toEqual([4, 4, 2, 1, 0.5, 0.5]);
    expect(buildUpLength(16.05)).toBeNull();
    expect(buildUpLength(17)).toBe(0.5); // late: wait for the next bar line
    expect(buildUpLength(20.1)).toBeNull();
  });
  it('ends early on a bar line too', () => {
    expect(buildUpLength(2, true)).toBe(4);
    expect(buildUpLength(6, true)).toBe(4);
    expect(buildUpLength(8.1, true)).toBeNull();
  });
});
