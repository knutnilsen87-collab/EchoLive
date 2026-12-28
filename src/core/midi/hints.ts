// One everyday line per control: what you hear when you use it. No theory, no codes.

const HINTS: Record<string, string> = {
  PLAY: 'Starts and stops the track',
  CUE: 'Jumps back to the start point',
  LOAD: 'Puts the blue track on this deck',
  BROWSE: 'Turn to move through the track list',
  SYNC: 'Gives this track the same speed as the other one',
  TEMPO: 'Plays the track faster or slower',
  JOG: 'Turn to find a spot, or nudge the track while it plays',
  TRIM: 'Evens out the volume between two tracks',
  EQ_HIGH: 'Turn left to remove hi-hats and shine',
  EQ_MID: 'Turn left to pull back vocals and melody',
  EQ_LOW: 'Turn left to remove the bass',
  FILTER: 'Turn left for a darker sound, right for a thinner one',
  VOLUME: 'Up brings this track in, down takes it out',
  CROSSFADER: 'Slides from deck 1 to deck 2',
  HOTCUE: 'Saves a spot in the track, then jumps back to it',
  PADMODE_HOTCUE: 'The pads save and find spots in the track',
  PADMODE_BEATLOOP: 'The pads repeat 1, 2, 4 or 8 beats',
  LOOP_IN: 'Marks where a repeat starts',
  LOOP_OUT: 'Marks where the repeat ends and starts it',
  RELOOP: 'Leaves the repeat, or goes back into it',
  HEADPHONE_CUE: 'Lets you hear this track in your headphones first',
  HW_HP_LEVEL: 'Headphone volume',
  HW_BROWSE: 'Moves the selector knob to the other track list'
};

/** Short everyday explanation, or null for controls without a function in EchoLive. */
export function hintFor(action: string): string | null {
  const key = action.replace(/_[AB]$/, '');
  return HINTS[key] ?? HINTS[key.replace(/\d$/, '')] ?? null;
}
