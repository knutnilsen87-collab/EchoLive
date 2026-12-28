import { create } from 'zustand';
import { defaultXdjRxProfile, sanitizeProfile, XDJ_RX_PROFILE_ID, type HardwareProfile } from '@core/midi/mapping';
import type { AudioDeviceReport, DiskSpace, HardwareSnapshot } from '@shared/types';
import { api } from '../store/store';

// Hardware state shared by Settings, the Live Readiness Center and the MIDI router.
// Practical test confirmations live only for this app run: they must be repeated after a restart.

export type SettingsSection = 'overview' | 'readiness' | 'controller' | 'mapping' | 'audio' | 'library' | 'analysis' | 'storage' | 'backup' | 'diagnostics';

export interface HwState {
  profile: HardwareProfile;
  profileLoaded: boolean;
  /** Hardware browse cursor (browse encoder). */
  browseIndex: number;
  /** Deck whose list the browse encoder scrolls when each deck has its own list (XDJ-RX mirror), otherwise null. */
  browseDeck: 'A' | 'B' | null;
  /** Cursor of the list that is not in use. */
  parked: Record<'A' | 'B', number>;
  shiftHeld: boolean;
  lastAction: { label: string; t: number; note?: string } | null;
  masterTested: boolean;
  headphonesTested: boolean;
  pnp: HardwareSnapshot | null;
  audio: AudioDeviceReport | null;
  disk: DiskSpace | null;
  outputs: MediaDeviceInfo[] | null;
  settingsSection: SettingsSection;

  loadProfile(): Promise<void>;
  saveProfile(p: HardwareProfile): Promise<void>;
  set<K extends keyof HwState>(k: K, v: HwState[K]): void;
}

export const useHw = create<HwState>((set) => ({
  profile: defaultXdjRxProfile(),
  profileLoaded: false,
  browseIndex: 0,
  browseDeck: null,
  parked: { A: 0, B: 0 },
  shiftHeld: false,
  lastAction: null,
  masterTested: false,
  headphonesTested: false,
  pnp: null,
  audio: null,
  disk: null,
  outputs: null,
  settingsSection: 'overview',

  async loadProfile() {
    const raw = await api.getHardwareProfile(XDJ_RX_PROFILE_ID);
    let profile = defaultXdjRxProfile();
    if (raw) {
      try {
        profile = sanitizeProfile(raw);
      } catch {
        /* keep default */
      }
    }
    set({ profile, profileLoaded: true });
  },
  async saveProfile(p) {
    set({ profile: p });
    const saved = sanitizeProfile(await api.saveHardwareProfile(p));
    set({ profile: saved });
  },
  set(k, v) {
    set({ [k]: v } as Partial<HwState>);
  }
}));

// ------------------------------------------------------------------ registries published by Perform

export interface CheatPad {
  state: string;
  reason?: string;
  run?: () => void;
}

let cheat: { pads: Record<string, CheatPad>; magic: { label: string; run?: () => void } } | null = null;
const browseRows: Record<'A' | 'B', string[]> = { A: [], B: [] };

/** Perform publishes its current pads every render; null when Perform is not mounted. */
export function publishCheatDeck(x: typeof cheat): void {
  cheat = x;
}
export function getCheatDeck(): typeof cheat {
  return cheat;
}

/** Each deck's track list publishes the loadable track ids it shows. */
export function publishBrowseRows(deck: 'A' | 'B', ids: string[]): void {
  browseRows[deck] = ids;
}
export function getBrowseRows(deck: 'A' | 'B'): string[] {
  return browseRows[deck];
}

let browsed = -Infinity;
/** The DJ moved the cursor on screen. Suggestions leave it alone for a while after that. */
export function noteBrowse(): void {
  browsed = performance.now();
}
export const browsedAt = () => browsed;

/** Moves the one selection to deck `d`'s list. Both LOAD buttons load that selection, as on the unit. */
export function focusList(d: 'A' | 'B', index?: number): void {
  const s = useHw.getState();
  const parked = s.browseDeck && s.browseDeck !== d ? { ...s.parked, [s.browseDeck]: s.browseIndex } : s.parked;
  useHw.setState({ browseDeck: d, parked, browseIndex: index ?? (s.browseDeck === d ? s.browseIndex : parked[d]) });
}
