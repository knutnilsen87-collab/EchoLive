// Catalogue of EchoLive actions that a physical control can trigger.
// `group` decides priority: DJ controls are primary; Cheat Deck actions never replace them.

export type ActionGroup = 'deck' | 'mixer' | 'browse' | 'performance' | 'cheat' | 'system' | 'mirror';
export type ActionShape = 'button' | 'continuous' | 'relative';

export interface ActionDef {
  id: string;
  label: string;
  group: ActionGroup;
  shape: ActionShape;
  /** 1 = first priority, 2 = second, 3 = third (from the v0.2.0 plan). */
  priority: 1 | 2 | 3;
  deck?: 'A' | 'B';
  /** For cheat actions: the Perform pad id whose availability gates it. */
  padId?: string;
}

const perDeck = (base: Omit<ActionDef, 'id' | 'label' | 'deck'> & { key: string; name: string }): ActionDef[] =>
  (['A', 'B'] as const).map((d) => ({ id: `${base.key}_${d}`, label: `Deck ${d} ${base.name}`, group: base.group, shape: base.shape, priority: base.priority, deck: d }));

export const ACTIONS: ActionDef[] = [
  // first priority
  ...perDeck({ key: 'PLAY', name: 'Play/Pause', group: 'deck', shape: 'button', priority: 1 }),
  ...perDeck({ key: 'CUE', name: 'Cue', group: 'deck', shape: 'button', priority: 1 }),
  ...perDeck({ key: 'VOLUME', name: 'Channel volume', group: 'mixer', shape: 'continuous', priority: 1 }),
  { id: 'CROSSFADER', label: 'Crossfader', group: 'mixer', shape: 'continuous', priority: 1 },
  { id: 'BROWSE', label: 'Browse encoder', group: 'browse', shape: 'relative', priority: 1 },
  ...perDeck({ key: 'LOAD', name: 'Load selected track', group: 'browse', shape: 'button', priority: 1 }),
  // second priority
  ...perDeck({ key: 'EQ_HIGH', name: 'High EQ', group: 'mixer', shape: 'continuous', priority: 2 }),
  ...perDeck({ key: 'EQ_MID', name: 'Mid EQ', group: 'mixer', shape: 'continuous', priority: 2 }),
  ...perDeck({ key: 'EQ_LOW', name: 'Low EQ', group: 'mixer', shape: 'continuous', priority: 2 }),
  ...perDeck({ key: 'TRIM', name: 'Trim', group: 'mixer', shape: 'continuous', priority: 2 }),
  ...perDeck({ key: 'FILTER', name: 'Filter', group: 'mixer', shape: 'continuous', priority: 2 }),
  ...perDeck({ key: 'TEMPO', name: 'Tempo', group: 'deck', shape: 'continuous', priority: 2 }),
  ...perDeck({ key: 'LOOP_IN', name: 'Loop In', group: 'deck', shape: 'button', priority: 2 }),
  ...perDeck({ key: 'LOOP_OUT', name: 'Loop Out', group: 'deck', shape: 'button', priority: 2 }),
  ...perDeck({ key: 'RELOOP', name: 'Reloop/Exit', group: 'deck', shape: 'button', priority: 2 }),
  // third priority
  ...perDeck({ key: 'JOG', name: 'Jog wheel', group: 'deck', shape: 'relative', priority: 3 }),
  ...perDeck({ key: 'SYNC', name: 'Sync', group: 'deck', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'HOTCUE1', name: 'Hot Cue 1', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'HOTCUE2', name: 'Hot Cue 2', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'HOTCUE3', name: 'Hot Cue 3', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'HOTCUE4', name: 'Hot Cue 4', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'PADMODE_HOTCUE', name: 'Pad mode HOT CUE', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'PADMODE_BEATLOOP', name: 'Pad mode AUTO BEAT LOOP', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'BEATLOOP1', name: 'Auto Beat Loop 1 (pad A)', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'BEATLOOP2', name: 'Auto Beat Loop 2 (pad B)', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'BEATLOOP4', name: 'Auto Beat Loop 4 (pad C)', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'BEATLOOP8', name: 'Auto Beat Loop 8 (pad D)', group: 'performance', shape: 'button', priority: 3 }),
  ...perDeck({ key: 'HEADPHONE_CUE', name: 'Headphone cue (PFL)', group: 'mixer', shape: 'button', priority: 3 }),
  { id: 'LAYER_SHIFT', label: 'Secondary layer (hold)', group: 'system', shape: 'button', priority: 3 },
  // Mirror only: controls that exist on the XDJ-RX but have no function in EchoLive yet.
  // They light up in the on-screen mirror when touched, and do nothing else.
  ...(
    [
      ['HW_SEARCH_BACK', 'Track Search back', 'button'],
      ['HW_SEARCH_FWD', 'Track Search forward', 'button'],
      ['HW_SCAN_BACK', 'Search back', 'button'],
      ['HW_SCAN_FWD', 'Search forward', 'button'],
      ['HW_REV', 'Direction Reverse', 'button'],
      ['HW_SLIP', 'Slip', 'button'],
      ['HW_CALL_BACK', 'Cue/Loop Call back', 'button'],
      ['HW_CALL_FWD', 'Cue/Loop Call forward', 'button'],
      ['HW_DELETE', 'Cue/Loop Delete', 'button'],
      ['HW_MEMORY', 'Cue/Loop Memory', 'button'],
      ['HW_VINYL', 'Jog Mode Vinyl', 'button'],
      ['HW_VINYL_SPEED', 'Vinyl Speed Adjust', 'continuous'],
      ['HW_SYNC_MASTER', 'Beat Sync Master', 'button'],
      ['HW_TEMPO_RANGE', 'Tempo Range', 'button'],
      ['HW_MASTER_TEMPO', 'Master Tempo', 'button'],
      ['HW_LOOP_SLICE', 'Pad mode LOOP SLICE', 'button'],
      ['HW_SHIFT', 'Pad SHIFT', 'button']
    ] as const
  ).flatMap(([key, name, shape]) => perDeck({ key, name, group: 'mirror', shape, priority: 3 })),
  ...(
    [
      ['HW_BROWSE', 'Browse button', 'button'],
      ['HW_TAG_LIST', 'Tag List', 'button'],
      ['HW_INFO', 'Info', 'button'],
      ['HW_MENU', 'Menu', 'button'],
      ['HW_BACK', 'Back', 'button'],
      ['HW_TAG_TRACK', 'Tag Track / Remove', 'button'],
      ['HW_FX_NOISE', 'Sound Color FX Noise', 'button'],
      ['HW_FX_GATE', 'Sound Color FX Gate/Comp', 'button'],
      ['HW_FX_CRUSH', 'Sound Color FX Crush', 'button'],
      ['HW_FX_FILTER', 'Sound Color FX Filter', 'button'],
      ['HW_HP_MIX', 'Headphones Mixing', 'continuous'],
      ['HW_HP_LEVEL', 'Headphones Level', 'continuous'],
      ['HW_BEAT_BACK', 'Beat Effects Beat back', 'button'],
      ['HW_BEAT_FWD', 'Beat Effects Beat forward', 'button'],
      ['HW_TAP', 'Beat Effects Tap', 'button'],
      ['HW_FX_SELECT', 'Beat Effects selector', 'continuous'],
      ['HW_FX_CHANNEL', 'Beat Effects channel selector', 'continuous'],
      ['HW_FX_TIME', 'Beat Effects Time', 'relative'],
      ['HW_FX_DEPTH', 'Beat Effects Level/Depth', 'continuous'],
      ['HW_FX_ON', 'Beat Effects On/Off', 'button']
    ] as const
  ).map(([id, label, shape]): ActionDef => ({ id, label, group: 'mirror', shape, priority: 3 })),
  // Cheat Deck
  { id: 'CHEAT_TAKE_OVER', label: 'TAKE OVER', group: 'cheat', shape: 'button', priority: 1, padId: 'TAKE_OVER' },
  { id: 'CHEAT_BUY_TIME', label: 'BUY TIME', group: 'cheat', shape: 'button', priority: 2, padId: 'BUY_TIME' },
  { id: 'CHEAT_SAVE_ME', label: 'SAVE ME', group: 'cheat', shape: 'button', priority: 2, padId: 'SAVE_ME' },
  { id: 'CHEAT_PERFECT_BLEND', label: 'PERFECT BLEND', group: 'cheat', shape: 'button', priority: 2, padId: 'PERFECT_BLEND' },
  { id: 'CHEAT_NEXT_BEST', label: 'NEXT BEST', group: 'cheat', shape: 'button', priority: 2, padId: 'NEXT_BEST' },
  { id: 'CHEAT_MIX_NOW', label: 'MIX NOW', group: 'cheat', shape: 'button', priority: 2, padId: 'MIX_NOW' },
  { id: 'CHEAT_SHOWTIME', label: 'SHOWTIME', group: 'cheat', shape: 'button', priority: 3, padId: 'SHOWTIME' },
  { id: 'CHEAT_MAGIC', label: 'MAGIC', group: 'cheat', shape: 'button', priority: 2, padId: 'MAGIC' },
  { id: 'CHEAT_BASS_SWAP', label: 'BASS SWAP', group: 'cheat', shape: 'button', priority: 2, padId: 'BASS_SWAP' },
  { id: 'CHEAT_ENERGY_UP', label: 'ENERGY UP', group: 'cheat', shape: 'button', priority: 3, padId: 'MORE_ENERGY' }
];

export const ACTION_BY_ID: Map<string, ActionDef> = new Map(ACTIONS.map((a) => [a.id, a]));

export function actionLabel(id: string): string {
  return ACTION_BY_ID.get(id)?.label ?? id;
}
