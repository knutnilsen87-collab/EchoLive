import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Headphones,
  Sparkles,
  ArrowRight,
  Search,
  FileCode,
  X,
  Disc,
  Save,
  Hand,
  Mic,
  Grid,
  Check,
  AlertTriangle,
  Sliders,
  Layers,
  Folder,
  Brain,
  Settings,
  Cpu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  CheckCircle2,
  Activity,
  Wand2,
  Copy,
  ShieldCheck,
  ListMusic,
  Clock,
  Zap,
  Music
} from 'lucide-react';

// ============================================================================
// 1. ECHO GROOVE 12-TRACK CATALOG, TRACK DNA & VERSION TREES
// ============================================================================

const CAMELOT_FREQ = {
  '5A': 58.27,
  '6A': 65.41,
  '7A': 73.42,
  '8A': 55.0,
  '9A': 61.74,
  '10A': 69.3
};

const INITIAL_LIBRARY = [
  {
    id: 'trk-midnight-groove',
    title: 'Midnight Groove',
    artist: 'Echo Groove',
    bpm: 124.0,
    key: '8A',
    durationSec: 384,
    genre: 'Dark Deep House',
    moods: ['Dark', 'Hypnotic', 'Late Night'],
    energy: 7.8,
    groove: 9.4,
    danceability: 8.7,
    vocalIntensity: 4.2,
    bassIntensity: 8.9,
    melodicIntensity: 6.4,
    darkness: 8.6,
    emotionalIntensity: 7.1,
    introBars: 32,
    outroBars: 32,
    role: 'Opener / Main',
    djStatus: 'Ready',
    version: 'Master v4',
    isEchoGroove: true,
    unreleased: false,
    crate: 'DJ Ready',
    hasVocals: true,
    color: '#0EA5E9',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Midnight_Groove_Master_v4.wav',
    seed: 101,
    versions: ['v1 Rough', 'v2 Club', 'Master v3', 'Master v4 (Current)', 'Extended Mix', 'Instrumental', 'Stems (Reason 14)'],
    hotCues: [
      { label: 'INTRO', pos: 0.04, color: '#10B981' },
      { label: 'GROOVE', pos: 0.24, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.56, color: '#F97316' },
      { label: 'OUTRO', pos: 0.84, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-dangerous-swagger',
    title: 'Dangerous Swagger',
    artist: 'Echo Groove',
    bpm: 124.0,
    key: '8A',
    durationSec: 376,
    genre: 'Tech House',
    moods: ['Swagger', 'Dark', 'Sexy'],
    energy: 8.4,
    groove: 9.2,
    danceability: 9.1,
    vocalIntensity: 5.8,
    bassIntensity: 9.3,
    melodicIntensity: 5.5,
    darkness: 7.9,
    emotionalIntensity: 6.2,
    introBars: 32,
    outroBars: 32,
    role: 'Main Set',
    djStatus: 'Ready',
    version: 'Master v2',
    isEchoGroove: true,
    unreleased: false,
    crate: 'Peak Time',
    hasVocals: true,
    color: '#D8B56A',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Dangerous_Swagger_Master_v2.wav',
    seed: 204,
    versions: ['v1 Demo', 'Master v2 (Current)', 'Club Edit', 'Acapella'],
    hotCues: [
      { label: 'INTRO', pos: 0.05, color: '#10B981' },
      { label: 'GROOVE', pos: 0.26, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.52, color: '#F97316' },
      { label: 'OUTRO', pos: 0.82, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-feel-good',
    title: 'Feel Good',
    artist: 'Echo Groove',
    bpm: 123.0,
    key: '7A',
    durationSec: 392,
    genre: 'Soulful House',
    moods: ['Soulful', 'Sexy', 'Uplifting'],
    energy: 7.4,
    groove: 9.6,
    danceability: 9.0,
    vocalIntensity: 7.6,
    bassIntensity: 8.2,
    melodicIntensity: 8.1,
    darkness: 4.5,
    emotionalIntensity: 9.0,
    introBars: 32,
    outroBars: 32,
    role: 'Crowd Favorite',
    djStatus: 'Ready',
    version: 'Final Master 2',
    isEchoGroove: true,
    unreleased: false,
    crate: 'Crowd Favorites',
    hasVocals: true,
    color: '#10B981',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Feel_Good_Final_Master_2.wav',
    seed: 311,
    versions: ['Version 1', 'Version 2', 'Version 3', 'Master 1', 'Final Master 2 (Current)', 'Extended Mix', 'Club Edit', 'Instrumental', 'Acapella', 'Stems'],
    hotCues: [
      { label: 'INTRO', pos: 0.04, color: '#10B981' },
      { label: 'VOCAL', pos: 0.28, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.54, color: '#F97316' },
      { label: 'OUTRO', pos: 0.85, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-blue-fire-dub',
    title: 'Blue Fire (Dub)',
    artist: 'Echo Groove',
    bpm: 125.0,
    key: '9A',
    durationSec: 396,
    genre: 'Deep Tech',
    moods: ['Hypnotic', 'Dark', 'Mysterious'],
    energy: 8.6,
    groove: 8.8,
    danceability: 8.5,
    vocalIntensity: 2.1,
    bassIntensity: 9.4,
    melodicIntensity: 6.0,
    darkness: 9.1,
    emotionalIntensity: 6.5,
    introBars: 32,
    outroBars: 32,
    role: 'Secret Weapon',
    djStatus: 'Ready',
    version: 'Dub Master v1',
    isEchoGroove: true,
    unreleased: true,
    crate: 'Unreleased',
    hasVocals: false,
    color: '#A855F7',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Blue_Fire_Dub_Master.wav',
    seed: 309,
    versions: ['Dub Master v1 (Current)', 'Instrumental'],
    hotCues: [
      { label: 'INTRO', pos: 0.03, color: '#10B981' },
      { label: 'GROOVE', pos: 0.22, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.58, color: '#F97316' },
      { label: 'OUTRO', pos: 0.86, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-sound-of-echo',
    title: 'Sound of the Echo',
    artist: 'Echo Groove',
    bpm: 125.0,
    key: '9A',
    durationSec: 418,
    genre: 'Melodic Deep House',
    moods: ['Euphoric', 'Soulful', 'Late Night'],
    energy: 8.9,
    groove: 8.9,
    danceability: 8.8,
    vocalIntensity: 6.8,
    bassIntensity: 8.5,
    melodicIntensity: 9.2,
    darkness: 6.4,
    emotionalIntensity: 9.5,
    introBars: 32,
    outroBars: 48,
    role: 'Best Closer',
    djStatus: 'Ready',
    version: 'Master v3',
    isEchoGroove: true,
    unreleased: false,
    crate: 'Best Closers',
    hasVocals: true,
    color: '#EC4899',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Sound_of_the_Echo_Master_v3.wav',
    seed: 422,
    versions: ['v1 Sketch', 'Master v3 (Current)', 'Cinematic Outro Edit'],
    hotCues: [
      { label: 'INTRO', pos: 0.04, color: '#10B981' },
      { label: 'BUILD', pos: 0.30, color: '#0EA5E9' },
      { label: 'CLIMAX', pos: 0.60, color: '#F97316' },
      { label: 'OUTRO', pos: 0.86, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-night-swim',
    title: 'Night Swim',
    artist: 'Echo Groove',
    bpm: 122.0,
    key: '7A',
    durationSec: 368,
    genre: 'Deep House',
    moods: ['Cool', 'Late Night', 'Elegant'],
    energy: 6.2,
    groove: 8.5,
    danceability: 8.1,
    vocalIntensity: 3.4,
    bassIntensity: 7.9,
    melodicIntensity: 7.4,
    darkness: 7.8,
    emotionalIntensity: 7.2,
    introBars: 32,
    outroBars: 32,
    role: 'Warm-up',
    djStatus: 'Ready',
    version: 'Master v2',
    isEchoGroove: true,
    unreleased: false,
    crate: 'Best Openers',
    hasVocals: false,
    color: '#38BDF8',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Night_Swim_Master_v2.wav',
    seed: 510,
    versions: ['Master v2 (Current)', 'Extended Mix'],
    hotCues: [
      { label: 'INTRO', pos: 0.04, color: '#10B981' },
      { label: 'GROOVE', pos: 0.25, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.55, color: '#F97316' },
      { label: 'OUTRO', pos: 0.84, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-out-of-control',
    title: 'Out of Control',
    artist: 'Echo Groove',
    bpm: 126.0,
    key: '10A',
    durationSec: 374,
    genre: 'Tech House',
    moods: ['Dirty', 'Swagger', 'Dark'],
    energy: 9.4,
    groove: 9.1,
    danceability: 9.4,
    vocalIntensity: 6.1,
    bassIntensity: 9.6,
    melodicIntensity: 4.8,
    darkness: 8.4,
    emotionalIntensity: 5.9,
    introBars: 16,
    outroBars: 32,
    role: 'Peak Time',
    djStatus: 'Ready',
    version: 'Club Master v1',
    isEchoGroove: true,
    unreleased: true,
    crate: 'Peak Time',
    hasVocals: true,
    color: '#F97316',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Out_of_Control_Club_Master.wav',
    seed: 615,
    versions: ['Club Master v1 (Current)', 'Radio Edit'],
    hotCues: [
      { label: 'INTRO', pos: 0.04, color: '#10B981' },
      { label: 'GROOVE', pos: 0.22, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.50, color: '#F97316' },
      { label: 'OUTRO', pos: 0.84, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-full-moon',
    title: 'Full Moon',
    artist: 'Echo Groove',
    bpm: 124.0,
    key: '8A',
    durationSec: 402,
    genre: 'Dark Deep House',
    moods: ['Mysterious', 'Hypnotic', 'Dark'],
    energy: 7.9,
    groove: 8.9,
    danceability: 8.6,
    vocalIntensity: 3.0,
    bassIntensity: 8.8,
    melodicIntensity: 7.1,
    darkness: 9.2,
    emotionalIntensity: 7.5,
    introBars: 32,
    outroBars: 32,
    role: 'Main Set',
    djStatus: 'Ready',
    version: 'Master v2',
    isEchoGroove: true,
    unreleased: false,
    crate: 'DJ Ready',
    hasVocals: false,
    color: '#818CF8',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Full_Moon_Master_v2.wav',
    seed: 702,
    versions: ['Master v2 (Current)', 'Dub'],
    hotCues: [
      { label: 'INTRO', pos: 0.05, color: '#10B981' },
      { label: 'GROOVE', pos: 0.26, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.54, color: '#F97316' },
      { label: 'OUTRO', pos: 0.85, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-subliminal-groove',
    title: 'Subliminal Groove',
    artist: 'Echo Groove',
    bpm: 123.0,
    key: '6A',
    durationSec: 378,
    genre: 'Deep Tech',
    moods: ['Hypnotic', 'Cool', 'Sexy'],
    energy: 7.2,
    groove: 9.5,
    danceability: 8.9,
    vocalIntensity: 2.8,
    bassIntensity: 8.7,
    melodicIntensity: 5.2,
    darkness: 7.6,
    emotionalIntensity: 6.1,
    introBars: 32,
    outroBars: 32,
    role: 'Groove Bridge',
    djStatus: 'Ready',
    version: 'Master v1',
    isEchoGroove: true,
    unreleased: false,
    crate: 'DJ Ready',
    hasVocals: false,
    color: '#14B8A6',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Subliminal_Groove_Master.wav',
    seed: 808,
    versions: ['Master v1 (Current)'],
    hotCues: [
      { label: 'INTRO', pos: 0.04, color: '#10B981' },
      { label: 'GROOVE', pos: 0.24, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.56, color: '#F97316' },
      { label: 'OUTRO', pos: 0.84, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-velvet-horizon',
    title: 'Velvet Horizon',
    artist: 'Echo Groove',
    bpm: 122.0,
    key: '7A',
    durationSec: 364,
    genre: 'Soulful House',
    moods: ['Soulful', 'Bluesy', 'Elegant'],
    energy: 6.4,
    groove: 8.8,
    danceability: 8.3,
    vocalIntensity: 7.2,
    bassIntensity: 7.6,
    melodicIntensity: 8.4,
    darkness: 4.8,
    emotionalIntensity: 8.8,
    introBars: 32,
    outroBars: 32,
    role: 'Best Opener',
    djStatus: 'Ready',
    version: 'Master v2',
    isEchoGroove: true,
    unreleased: false,
    crate: 'Best Openers',
    hasVocals: true,
    color: '#34D399',
    filePath: 'F:\\EchoGroove\\EchoAI\\REASONDONE\\Velvet_Horizon_Master_v2.wav',
    seed: 909,
    versions: ['Master v2 (Current)', 'Instrumental'],
    hotCues: [
      { label: 'INTRO', pos: 0.05, color: '#10B981' },
      { label: 'GROOVE', pos: 0.25, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.54, color: '#F97316' },
      { label: 'OUTRO', pos: 0.85, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-soul-circus',
    title: 'Soul Circus',
    artist: 'Kerri & Echo Edit',
    bpm: 125.0,
    key: '9A',
    durationSec: 358,
    genre: 'Soulful House',
    moods: ['Soulful', 'Uplifting', 'Swagger'],
    energy: 8.3,
    groove: 9.3,
    danceability: 9.2,
    vocalIntensity: 7.9,
    bassIntensity: 8.4,
    melodicIntensity: 7.9,
    darkness: 5.1,
    emotionalIntensity: 8.7,
    introBars: 16,
    outroBars: 32,
    role: 'Main Set',
    djStatus: 'Ready',
    version: 'Club Edit',
    isEchoGroove: false,
    unreleased: false,
    crate: 'Crowd Favorites',
    hasVocals: true,
    color: '#F472B6',
    filePath: 'F:\\Musikk\\Downloads\\Soul_Circus_Club_Edit.wav',
    seed: 955,
    versions: ['Club Edit (Current)'],
    hotCues: [
      { label: 'INTRO', pos: 0.04, color: '#10B981' },
      { label: 'GROOVE', pos: 0.28, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.55, color: '#F97316' },
      { label: 'OUTRO', pos: 0.84, color: '#A855F7' }
    ]
  },
  {
    id: 'trk-neon-velour',
    title: 'Neon Velour',
    artist: 'Oslo Deep Collective',
    bpm: 124.0,
    key: '8A',
    durationSec: 380,
    genre: 'Deep House',
    moods: ['Sexy', 'Late Night', 'Cool'],
    energy: 7.5,
    groove: 8.7,
    danceability: 8.5,
    vocalIntensity: 4.5,
    bassIntensity: 8.3,
    melodicIntensity: 7.6,
    darkness: 7.4,
    emotionalIntensity: 7.8,
    introBars: 32,
    outroBars: 32,
    role: 'Emergency Track',
    djStatus: 'Ready',
    version: 'Extended Mix',
    isEchoGroove: false,
    unreleased: false,
    crate: 'Emergency Tracks',
    hasVocals: true,
    color: '#60A5FA',
    filePath: 'F:\\Musikk\\Downloads\\Neon_Velour_Extended.wav',
    seed: 991,
    versions: ['Extended Mix (Current)'],
    hotCues: [
      { label: 'INTRO', pos: 0.05, color: '#10B981' },
      { label: 'GROOVE', pos: 0.25, color: '#0EA5E9' },
      { label: 'DROP', pos: 0.53, color: '#F97316' },
      { label: 'OUTRO', pos: 0.83, color: '#A855F7' }
    ]
  }
];

const INITIAL_SET_ITEMS = [
  { uid: 'set-1', trackId: 'trk-midnight-groove', locked: true, role: 'OPENER', status: 'ON AIR' },
  { uid: 'set-2', trackId: 'trk-dangerous-swagger', locked: false, role: null, status: 'CUED NEXT' },
  { uid: 'set-3', trackId: 'trk-feel-good', locked: true, role: 'ANCHOR', status: 'QUEUED' },
  { uid: 'set-4', trackId: 'trk-blue-fire-dub', locked: false, role: null, status: 'QUEUED' },
  { uid: 'set-5', trackId: 'trk-out-of-control', locked: false, role: 'PEAK', status: 'QUEUED' },
  { uid: 'set-6', trackId: 'trk-sound-of-echo', locked: true, role: 'CLOSER', status: 'QUEUED' }
];

const VENUES = ['Nightclub', 'Rooftop', 'Festival', 'Underground', 'Afterparty', 'Warm-up', 'Peak Time'];

// ============================================================================
// 2. ALL 36 PERFORMANCE INTELLIGENCE MATRIX
// ============================================================================

const ALL_36_FUNCTIONS = [
  { num: '01', id: 'SAVE_ME', name: 'SAVE ME', cat: 'SAFETY', midi: 'PAD 1A', desc: 'Instant rescue: loops safe groove, cues compatible track & prepares safe exit.' },
  { num: '02', id: 'BUY_TIME', name: 'BUY TIME', cat: 'SAFETY', midi: 'PAD 1B', desc: 'Intelligent groove extension (+16 / +32 bars) with clean phrase exit.' },
  { num: '03', id: 'FIX_MIX', name: 'FIX MIX', cat: 'SAFETY', midi: 'PAD 1C', desc: 'Resolves beat phase drift, competing basslines, and vocal clashes.' },
  { num: '04', id: 'CLEAN_EXIT', name: 'CLEAN EXIT', cat: 'SAFETY', midi: 'PAD 1D', desc: 'Smooth exit, echo out, filter out, or quick cut out of current track.' },
  { num: '05', id: 'TAKE_OVER', name: 'TAKE OVER', cat: 'SAFETY', midi: 'SHIFT+CUE', desc: 'Halts all AI automation immediately with zero-jump soft-takeover.' },
  { num: '06', id: 'PERFECT_BLEND', name: 'PERFECT BLEND', cat: 'MIXING', midi: 'PAD 2A', desc: 'Calculates optimal harmonic, phrase, vocal & bass blend strategy.' },
  { num: '07', id: 'BASS_SWAP', name: 'BASS SWAP', cat: 'MIXING', midi: 'PAD 2B', desc: 'Exchanges low-end between Deck 1 & Deck 2 on the exact downbeat.' },
  { num: '08', id: 'DROP_SWAP', name: 'DROP SWAP', cat: 'MIXING', midi: 'PAD 2C', desc: 'Plays buildup from Deck 1 and slams directly into Deck 2 drop.' },
  { num: '09', id: 'LONG_MIX', name: 'LONG MIX', cat: 'MIXING', midi: 'PAD 2D', desc: 'Hypnotic 32/64/128-bar seamless deep & soulful house blend.' },
  { num: '10', id: 'MIX_NOW', name: 'MIX NOW', cat: 'MIXING', midi: 'BEAT SYNC', desc: 'Executes next transition at the earliest musically safe phrase.' },
  { num: '11', id: 'NEXT_BEST', name: 'NEXT BEST', cat: 'MIXING', midi: 'BROWSE', desc: 'Surfaces 3 headphone-cueable next tracks: SAFE, LIFT, and WILD.' },
  { num: '12', id: 'MAGIC_LOOP', name: 'MAGIC LOOP', cat: 'CREATIVE', midi: 'LOOP 4', desc: 'Turns a tight groove slice into an evolving filtered & delayed loop.' },
  { num: '13', id: 'VOCAL_STEAL', name: 'VOCAL STEAL', cat: 'CREATIVE', midi: 'STEM 1', desc: 'Carries outgoing vocal stem (Reason 14 clean stem) over Deck 2.' },
  { num: '14', id: 'LIVE_MASHUP', name: 'LIVE MASHUP', cat: 'CREATIVE', midi: 'STEM 2', desc: 'Combines Deck 1 vocals/melody with Deck 2 drums & sub bass.' },
  { num: '15', id: 'GROOVE_LOCK', name: 'GROOVE LOCK', cat: 'CREATIVE', midi: 'SLIP', desc: 'Preserves signature hi-hat or percussion groove across track change.' },
  { num: '16', id: 'STUTTER', name: 'STUTTER', cat: 'CREATIVE', midi: 'ROLL', desc: 'Rhythmic vocal-chop stutter engine (Soft / Groove / Build / Glitch).' },
  { num: '17', id: 'FAKE_DROP', name: 'FAKE DROP', cat: 'CREATIVE', midi: 'FX 1', desc: 'Holds tension past the expected drop until you hit RELEASE.' },
  { num: '18', id: 'REWIND', name: 'REWIND', cat: 'CREATIVE', midi: 'BACK', desc: 'Rhythmically pulls back to replay a high-impact hook or drop.' },
  { num: '19', id: 'MORE_ENERGY', name: 'MORE ENERGY', cat: 'ENERGY', midi: 'DIR 1', desc: 'Increases drive, percussion density & punch without forcing BPM.' },
  { num: '20', id: 'GO_DEEPER', name: 'GO DEEPER', cat: 'ENERGY', midi: 'DIR 2', desc: 'Shifts upcoming selections toward darker, hypnotic deep house.' },
  { num: '21', id: 'MORE_GROOVE', name: 'MORE GROOVE', cat: 'ENERGY', midi: 'DIR 3', desc: 'Prioritizes swing, pocket, and dancefloor rhythmic character.' },
  { num: '22', id: 'BRING_SOUL', name: 'BRING THE SOUL', cat: 'ENERGY', midi: 'DIR 4', desc: 'Selects soulful vocals, warm Rhodes chords & emotional basslines.' },
  { num: '23', id: 'KEEP_HERE', name: 'KEEP THEM HERE', cat: 'ENERGY', midi: 'DIR 5', desc: 'Locks current energy, mood & groove pocket without unnecessary shifts.' },
  { num: '24', id: 'RESET_FLOOR', name: 'RESET THE FLOOR', cat: 'ENERGY', midi: 'DIR 6', desc: 'Builds a 2-3 track musical bridge to pivot floor direction smoothly.' },
  { num: '25', id: 'PEAK_TIME', name: 'PEAK TIME', cat: 'ENERGY', midi: 'DIR 7', desc: 'Recalculates set curve to hit peak energy in 5m, 10m, 15m, or ASAP.' },
  { num: '26', id: 'SHOWTIME', name: 'SHOWTIME', cat: 'SHOW', midi: 'SHOW 1', desc: 'Hands-free performance window (30s–5m) to engage the crowd.' },
  { num: '27', id: 'MIC_MOMENT', name: 'MIC MOMENT', cat: 'SHOW', midi: 'MIC', desc: 'Ducks master -8 dB, notches vocal mids & holds instrumental groove.' },
  { num: '28', id: 'HANDS_UP', name: 'HANDS UP', cat: 'SHOW', midi: 'SHOW 2', desc: 'Cuts bass & sweeps tension until you trigger the crowd RELEASE.' },
  { num: '29', id: 'CROWD_RESPONSE', name: 'CROWD RESPONSE', cat: 'SHOW', midi: 'SHOW 3', desc: 'Call-and-response vocal cutout with quantized beat return.' },
  { num: '30', id: 'SIGNATURE', name: 'SIGNATURE', cat: 'SHOW', midi: 'SHOW 4', desc: 'Fires custom Echo Groove artist tag, synth motif & signature drop.' },
  { num: '31', id: 'GRAND_FINALE', name: 'GRAND FINALE', cat: 'SHOW', midi: 'SHOW 5', desc: 'Plans emotional, explosive, soulful, or cinematic closing sequence.' },
  { num: '32', id: 'AUTO_DJ', name: 'AUTO DJ', cat: 'AUTOPILOT', midi: 'AUTO 1', desc: 'Executes approved setlist and transitions with instant takeover.' },
  { num: '33', id: 'CO_PILOT', name: 'CO-PILOT', cat: 'AUTOPILOT', midi: 'AUTO 2', desc: 'You pick the music; ECHO SET AI handles precision live mixing.' },
  { num: '34', id: 'GHOST_DJ', name: 'GHOST DJ', cat: 'AUTOPILOT', midi: 'AUTO 3', desc: 'Silent background monitor pulsing peripheral halos on mix risks.' },
  { num: '35', id: 'HOLD_VIBE', name: 'HOLD THE VIBE', cat: 'AUTOPILOT', midi: 'AUTO 4', desc: 'Maintains current sonic identity across upcoming selections.' },
  { num: '36', id: 'FINISH_ON_TIME', name: 'FINISH ON TIME', cat: 'AUTOPILOT', midi: 'AUTO 5', desc: 'Dynamically adjusts cue lengths & overlaps to hit exact curfew.' }
];

const CATEGORY_CLASS = {
  SAFETY: 'glass-cat-safety',
  MIXING: 'glass-cat-mixing',
  CREATIVE: 'glass-cat-creative',
  ENERGY: 'glass-cat-energy',
  SHOW: 'glass-cat-show',
  AUTOPILOT: 'glass-cat-autopilot'
};

const CATEGORY_HEX = {
  SAFETY: '#10B981',
  MIXING: '#0EA5E9',
  CREATIVE: '#A855F7',
  ENERGY: '#F97316',
  SHOW: '#EC4899',
  AUTOPILOT: '#D8B56A'
};

const REASON_WATCH_STEPS = [
  '1. Detected new WAV in F:\\EchoGroove\\EchoAI\\REASONDONE',
  '2. Verified Reason 14 export file lock released (24-bit / 48kHz)',
  '3. Computed SHA-256 hash — unique production confirmed',
  '4. Version check: Linked as Master v1 (New Project: Midnight Velvet)',
  '5. Extracted metadata, BPM (124.0) & Camelot Key (8A)',
  '6. Analyzed 3-band RGB waveform, beatgrid & 32-bar phrase structure',
  '7. Computed Track DNA (Groove 9.3, Bass 8.8, Darkness 8.5)',
  '8. Matched 6 harmonic neighbors (Midnight Groove, Dangerous Swagger)',
  '9. Pre-calculated 32-bar Long Blend & Bar 17 Bass Swap points',
  '10. Filed into Smart Collections: Dark Deep House, Late Night, DJ Ready',
  '11. Published to Inbox → New From Reason & ready for AutoSet'
];

// ============================================================================
// 3. REAL DUAL-DECK WEB AUDIO API ENGINE
// ============================================================================

class PioneerDualDeckAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.micDuckGain = null;
    this.micNotch = null;
    this.tensionFilter = null;
    this.delayNode = null;
    this.delayFeedback = null;
    this.delayWet = null;
    this.decks = { 1: null, 2: null };
    this.timerId = null;
    this.isRunning = false;
    this.step = 0;
    this.masterBpm = 124.0;
    this.crossfader = 0;
    this.masterVolume = 0.85;
    this.masterMuted = false;
    this.levels = { 1: 0, 2: 0, masterL: 0, masterR: 0 };
    this.stutterMode = null;
    this.magicLoopActive = false;
    this.tensionActive = false;
    this.micMomentActive = false;
    this.buyTimeActive = false;
    this.clashSimulated = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    this.ctx = new AudioCtx();

    this.tensionFilter = this.ctx.createBiquadFilter();
    this.tensionFilter.type = 'highpass';
    this.tensionFilter.frequency.value = 20;
    this.tensionFilter.Q.value = 1.0;

    this.micNotch = this.ctx.createBiquadFilter();
    this.micNotch.type = 'peaking';
    this.micNotch.frequency.value = 1200;
    this.micNotch.Q.value = 1.3;
    this.micNotch.gain.value = 0;

    this.micDuckGain = this.ctx.createGain();
    this.micDuckGain.gain.value = 1.0;

    this.delayNode = this.ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.36;
    this.delayFeedback = this.ctx.createGain();
    this.delayFeedback.gain.value = 0.38;
    this.delayWet = this.ctx.createGain();
    this.delayWet.gain.value = 0.0;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.masterMuted ? 0 : this.masterVolume;

    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 6;

    this.tensionFilter.connect(this.micNotch);
    this.micNotch.connect(this.micDuckGain);
    this.micDuckGain.connect(this.masterGain);

    this.tensionFilter.connect(this.delayNode);
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayWet);
    this.delayWet.connect(this.masterGain);

    this.masterGain.connect(limiter);
    limiter.connect(this.ctx.destination);

    [1, 2].forEach((id) => {
      const trim = this.ctx.createGain();
      trim.gain.value = 1.0;
      const low = this.ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 250;
      low.gain.value = 0;
      const mid = this.ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1000;
      mid.Q.value = 1.1;
      mid.gain.value = 0;
      const high = this.ctx.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 3500;
      high.gain.value = 0;
      const colorFx = this.ctx.createBiquadFilter();
      colorFx.type = 'lowpass';
      colorFx.frequency.value = 20000;
      colorFx.Q.value = 1.0;
      const fader = this.ctx.createGain();
      fader.gain.value = id === 1 ? 0.92 : 0.0;
      const xfade = this.ctx.createGain();
      xfade.gain.value = 1.0;

      trim.connect(low);
      low.connect(mid);
      mid.connect(high);
      high.connect(colorFx);
      colorFx.connect(fader);
      fader.connect(xfade);
      xfade.connect(this.tensionFilter);

      this.decks[id] = {
        trim, low, mid, high, colorFx, fader, xfade,
        playing: false,
        track: INITIAL_LIBRARY[id === 1 ? 0 : 1],
        faderVal: id === 1 ? 0.92 : 0.0,
        cue: id === 2
      };
    });
    return true;
  }

  setDeckTrack(deckId, track) {
    if (this.decks[deckId]) this.decks[deckId].track = track;
  }

  setDeckPlaying(deckId, playing) {
    this.init();
    if (!this.decks[deckId]) return;
    this.decks[deckId].playing = playing;
    if (playing && !this.isRunning) this.startLoop();
    else if (!this.decks[1].playing && !this.decks[2].playing) this.stopLoop();
  }

  updateChannel(deckId, { trim, hi, mid, low, colorFx, fader, cue }) {
    if (!this.ctx || !this.decks[deckId]) return;
    const d = this.decks[deckId];
    const now = this.ctx.currentTime;
    d.faderVal = fader;
    d.cue = cue;

    const mapEq = (v) => (v < 0 ? v * 26 : v * 6);
    d.trim.gain.setTargetAtTime(0.5 + (trim + 1) * 0.5, now, 0.02);
    d.low.gain.setTargetAtTime(mapEq(low), now, 0.02);
    d.mid.gain.setTargetAtTime(mapEq(mid), now, 0.02);
    d.high.gain.setTargetAtTime(mapEq(hi), now, 0.02);

    if (colorFx < -0.05) {
      d.colorFx.type = 'lowpass';
      d.colorFx.frequency.setTargetAtTime(Math.max(180, 18000 * Math.pow(1 + colorFx, 2.6)), now, 0.025);
      d.colorFx.Q.setTargetAtTime(2.4, now, 0.025);
    } else if (colorFx > 0.05) {
      d.colorFx.type = 'highpass';
      d.colorFx.frequency.setTargetAtTime(30 + Math.pow(colorFx, 2.2) * 5200, now, 0.025);
      d.colorFx.Q.setTargetAtTime(2.4, now, 0.025);
    } else {
      d.colorFx.type = 'lowpass';
      d.colorFx.frequency.setTargetAtTime(20000, now, 0.025);
      d.colorFx.Q.setTargetAtTime(0.7, now, 0.025);
    }
    const cueAudition = cue && fader < 0.12 ? 0.12 : 0;
    d.fader.gain.setTargetAtTime(Math.min(1, fader + cueAudition), now, 0.02);
  }

  setCrossfader(val) {
    this.crossfader = val;
    if (!this.ctx || !this.decks[1] || !this.decks[2]) return;
    const now = this.ctx.currentTime;
    const g1 = val <= 0 ? 1.0 : Math.cos((val * Math.PI) / 2);
    const g2 = val >= 0 ? 1.0 : Math.cos((Math.abs(val) * Math.PI) / 2);
    this.decks[1].xfade.gain.setTargetAtTime(g1, now, 0.02);
    this.decks[2].xfade.gain.setTargetAtTime(g2, now, 0.02);
  }

  setMaster(vol, muted) {
    this.masterVolume = vol;
    this.masterMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : vol, this.ctx.currentTime, 0.02);
    }
  }

  setBpm(bpm) {
    this.masterBpm = Math.max(116, Math.min(132, bpm));
    if (this.delayNode && this.ctx) {
      this.delayNode.delayTime.setTargetAtTime((60 / this.masterBpm) * 0.75, this.ctx.currentTime, 0.05);
    }
  }

  setMicMoment(active) {
    this.micMomentActive = active;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.micDuckGain.gain.setTargetAtTime(active ? 0.42 : 1.0, now, 0.12);
    this.micNotch.gain.setTargetAtTime(active ? -9 : 0, now, 0.12);
  }

  setTensionMode(active) {
    this.tensionActive = active;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (active) {
      this.tensionFilter.type = 'highpass';
      this.tensionFilter.frequency.setTargetAtTime(520, now, 0.3);
      this.tensionFilter.Q.setTargetAtTime(4.0, now, 0.2);
      this.delayWet.gain.setTargetAtTime(0.32, now, 0.15);
    } else {
      this.tensionFilter.type = 'highpass';
      this.tensionFilter.frequency.setTargetAtTime(20, now, 0.04);
      this.tensionFilter.Q.setTargetAtTime(1.0, now, 0.05);
      this.delayWet.gain.setTargetAtTime(this.magicLoopActive ? 0.28 : 0.0, now, 0.08);
    }
  }

  setMagicLoop(active) {
    this.magicLoopActive = active;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (active) {
      this.tensionFilter.type = 'bandpass';
      this.tensionFilter.frequency.setTargetAtTime(920, now, 0.15);
      this.tensionFilter.Q.setTargetAtTime(2.5, now, 0.15);
      this.delayWet.gain.setTargetAtTime(0.34, now, 0.12);
    } else {
      this.tensionFilter.type = 'highpass';
      this.tensionFilter.frequency.setTargetAtTime(20, now, 0.08);
      this.tensionFilter.Q.setTargetAtTime(1.0, now, 0.08);
      this.delayWet.gain.setTargetAtTime(0.0, now, 0.1);
    }
  }

  triggerSignatureTag() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [220, 261.63, 329.63, 392.0, 493.88].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.12 + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.04);
      osc.stop(now + 1.1);
    });
  }

  triggerCuePreview(track) {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const root = CAMELOT_FREQ[track.key] || 55.0;
    [2, 2.378, 3, 3.56].forEach((r, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(root * r, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.7);
    });
  }

  startLoop() {
    if (this.isRunning) return;
    this.isRunning = true;
    const tick = () => {
      if (!this.isRunning) return;
      this.triggerStep(this.step);
      this.step = (this.step + 1) % 16;
      const sixteenthMs = (60 / this.masterBpm / 4) * 1000;
      this.timerId = setTimeout(tick, sixteenthMs);
    };
    tick();
  }

  stopLoop() {
    this.isRunning = false;
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  triggerStep(step) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.magicLoopActive) {
      this.tensionFilter.frequency.setTargetAtTime(680 + Math.sin(step * 0.42) * 400, now, 0.06);
    }

    [1, 2].forEach((id) => {
      const d = this.decks[id];
      if (!d || !d.playing) {
        this.levels[id] *= 0.72;
        return;
      }
      const trk = d.track || INITIAL_LIBRARY[0];
      const rootFreq = CAMELOT_FREQ[trk.key] || 65.41;
      const dest = d.trim;
      const phaseOffset = id === 2 && this.clashSimulated ? 0.045 : 0;
      const t = now + phaseOffset;

      const kickHit = this.tensionActive ? step % 2 === 0 : step % 4 === 0;
      if (kickHit) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(this.tensionActive ? 150 : 132, t);
        osc.frequency.exponentialRampToValueAtTime(44, t + 0.075);
        gain.gain.setValueAtTime(this.tensionActive ? 0.34 : 0.58, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.24);
      }

      const bassPat = this.buyTimeActive ? [0, 4, 8, 12] : id === 1 ? [0, 3, 6, 10, 14] : [0, 2, 7, 10, 12];
      if (bassPat.includes(step) && !this.tensionActive) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = trk.genre.includes('Tech') ? 'sawtooth' : 'triangle';
        const mult = step === 10 || step === 14 ? 1.1892 : step === 6 ? 1.3348 : 1.0;
        osc.frequency.setValueAtTime(rootFreq * mult, t);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(trk.genre.includes('Tech') ? 320 : 240, t);
        gain.gain.setValueAtTime(0.28, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.2);
      }

      if (step % 4 === 2 || step % 2 === 1) {
        const isOffbeat = step % 4 === 2;
        const bufSize = Math.floor(this.ctx.sampleRate * (isOffbeat ? 0.065 : 0.022));
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.35));
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = isOffbeat ? 6800 : 9200;
        const gain = this.ctx.createGain();
        gain.gain.value = isOffbeat ? 0.14 : 0.04;
        noise.connect(hp);
        hp.connect(gain);
        gain.connect(dest);
        noise.start(t);
      }

      const shouldStutter =
        this.stutterMode &&
        ((this.stutterMode === 'SOFT' && step % 4 === 0) ||
          (this.stutterMode === 'GROOVE' && [0, 3, 6, 8, 11, 14].includes(step)) ||
          (this.stutterMode === 'BUILD' && step % 2 === 0) ||
          this.stutterMode === 'GLITCH');

      if (shouldStutter || (id === 1 && (step === 0 || step === 10)) || (id === 2 && (step === 4 || step === 14))) {
        const ratios = shouldStutter ? [4, 4.756, 6] : [2, 2.378, 3, 3.56, 4.49];
        const dur = shouldStutter ? 0.08 : 0.44;
        ratios.forEach((r, idx) => {
          const osc = this.ctx.createOscillator();
          const filt = this.ctx.createBiquadFilter();
          const gain = this.ctx.createGain();
          osc.type = shouldStutter ? 'sawtooth' : idx % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(rootFreq * r, t);
          filt.type = 'lowpass';
          filt.frequency.setValueAtTime(shouldStutter ? 1900 : 1080, t);
          gain.gain.setValueAtTime(shouldStutter ? 0.06 : 0.036, t);
          gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
          osc.connect(filt);
          filt.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        });
      }

      const hit = step % 4 === 0 ? 0.94 : step % 4 === 2 ? 0.68 : 0.46;
      this.levels[id] = Math.min(1, hit * (0.18 + d.faderVal * 0.85));
    });

    const out1 = this.decks[1]?.playing ? this.levels[1] * (this.decks[1].faderVal || 0) : 0;
    const out2 = this.decks[2]?.playing ? this.levels[2] * (this.decks[2].faderVal || 0) : 0;
    const m = Math.min(1, (out1 + out2) * (this.masterMuted ? 0 : this.masterVolume));
    this.levels.masterL = m * (0.94 + Math.random() * 0.06);
    this.levels.masterR = m * (0.92 + Math.random() * 0.08);
  }
}

const audioEngine = new PioneerDualDeckAudioEngine();

// ============================================================================
// 4. HELPERS & XDJ-RX PARALLEL 3-BAND RGB WAVEFORM SCREEN
// ============================================================================

function formatDuration(sec) {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function seededRandom(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function getCamelotRelation(k1, k2) {
  const n1 = parseInt(k1, 10);
  const n2 = parseInt(k2, 10);
  const diff = (n2 - n1 + 12) % 12;
  if (diff === 0) return { label: 'HARMONIC LOCK', ok: true };
  if (diff === 1) return { label: '+1 ENERGY LIFT', ok: true };
  if (diff === 11) return { label: '-1 DEEP SHIFT', ok: true };
  return { label: 'CREATIVE JUMP', ok: false };
}

const XdjRxParallelScreen = ({ track1, track2, pos1, pos2, loop1, loop2, assistState, assistProgress, clashSimulated }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const W = rect.width;
    const H = rect.height;
    ctx.fillStyle = '#04070C';
    ctx.fillRect(0, 0, W, H);

    const playheadX = W * 0.28;
    const beatPx = 28;
    const shift = (pos1 * 480) % (beatPx * 4);

    for (let x = -shift; x < W; x += beatPx) {
      const idx = Math.round((x + shift) / beatPx);
      ctx.strokeStyle = idx % 4 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.03)';
      ctx.lineWidth = idx % 4 === 0 ? 1 : 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    // Transition Overlap Bridge
    const bridgeW = W * 0.34;
    const bridgeGrad = ctx.createLinearGradient(playheadX, 0, playheadX + bridgeW, 0);
    bridgeGrad.addColorStop(0, 'rgba(14, 165, 233, 0.09)');
    bridgeGrad.addColorStop(0.5, 'rgba(216, 181, 106, 0.16)');
    bridgeGrad.addColorStop(1, 'rgba(168, 85, 247, 0.10)');
    ctx.fillStyle = bridgeGrad;
    ctx.fillRect(playheadX, 0, bridgeW, H);

    // Bass Swap Marker
    const swapX = playheadX + bridgeW * 0.52;
    ctx.strokeStyle = 'rgba(216, 181, 106, 0.85)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(swapX, 0);
    ctx.lineTo(swapX, H);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#D8B56A';
    ctx.fillRect(swapX - 36, H * 0.5 - 8, 72, 16);
    ctx.fillStyle = '#050505';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BASS SWAP', swapX, H * 0.5 + 3);
    ctx.textAlign = 'left';

    if (loop1 > 0) {
      ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
      ctx.fillRect(playheadX, 0, beatPx * loop1, H * 0.49);
      ctx.strokeStyle = '#10B981';
      ctx.strokeRect(playheadX, 1, beatPx * loop1, H * 0.49 - 2);
    }
    if (loop2 > 0) {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.18)';
      ctx.fillRect(playheadX, H * 0.51, beatPx * loop2, H * 0.49);
      ctx.strokeStyle = '#F97316';
      ctx.strokeRect(playheadX, H * 0.51, beatPx * loop2, H * 0.49 - 2);
    }

    const drawDeckWave = (track, pos, yCenter, amp, isDeck2) => {
      if (!track) return;
      const step = 3;
      const sampleShift = Math.floor(pos * 180) + (isDeck2 && clashSimulated ? 5 : 0);
      for (let x = 0; x < W; x += step) {
        const sIdx = Math.floor(x / step) + sampleShift;
        const r = seededRandom(track.seed + sIdx * 0.31);
        const beat = Math.abs(Math.sin(sIdx * 0.32)) * 0.35 + 0.65;
        const hLow = (r * 0.62 + 0.32) * amp * beat;
        const hMid = hLow * 0.64;
        const hHi = hLow * 0.32;

        ctx.fillStyle = isDeck2
          ? clashSimulated ? 'rgba(244,63,94,0.38)' : 'rgba(168,85,247,0.38)'
          : 'rgba(14,165,233,0.36)';
        ctx.fillRect(x, yCenter - hLow, 2, hLow * 2);

        ctx.fillStyle = isDeck2
          ? clashSimulated ? 'rgba(244,63,94,0.88)' : 'rgba(236,72,153,0.82)'
          : 'rgba(56,189,248,0.86)';
        ctx.fillRect(x, yCenter - hMid, 2, hMid * 2);

        ctx.fillStyle = isDeck2 ? 'rgba(216,181,106,0.9)' : 'rgba(251,191,36,0.82)';
        ctx.fillRect(x, yCenter - hHi, 2, hHi * 2);
      }
    };

    drawDeckWave(track1, pos1, H * 0.25, H * 0.19, false);
    drawDeckWave(track2, pos2, H * 0.75, H * 0.19, true);

    const phrases = ['INTRO 32', 'GROOVE', 'VOCAL', 'BREAK', 'DROP', 'OUTRO 32'];
    ctx.font = '600 8px "JetBrains Mono", monospace';
    phrases.forEach((ph, i) => {
      const px = playheadX + i * 114 - ((pos1 * 220) % 114);
      if (px > 12 && px < W - 46) {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillText(ph, px, 11);
      }
    });

    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.5);
    ctx.lineTo(W, H * 0.5);
    ctx.stroke();

    if (assistState === 'EXECUTING') {
      ctx.fillStyle = 'rgba(216, 181, 106, 0.14)';
      ctx.fillRect(playheadX, 0, bridgeW * assistProgress, H);
    }

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, H);
    ctx.stroke();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(playheadX - 5, 0);
    ctx.lineTo(playheadX + 5, 0);
    ctx.lineTo(playheadX, 7);
    ctx.closePath();
    ctx.fill();
  }, [track1, track2, pos1, pos2, loop1, loop2, assistState, assistProgress, clashSimulated]);

  return <canvas ref={canvasRef} className="w-full h-full block rounded-lg" />;
};

// ============================================================================
// 5. HARDWARE COMPONENTS: ROTARY KNOB, JOG WHEEL, VU METER, CHEAT PAD
// ============================================================================

const RotaryKnob = ({ label, value, accent = '#0EA5E9', onChange, bipolar = false }) => {
  const dragging = useRef(false);
  const startY = useRef(0);
  const startVal = useRef(0);

  const onMouseDown = (e) => {
    dragging.current = true;
    startY.current = e.clientY;
    startVal.current = value;
    const onMove = (ev) => {
      if (!dragging.current) return;
      const dy = startY.current - ev.clientY;
      onChange(Math.max(-1, Math.min(1, startVal.current + dy / 55)));
    };
    const onUp = () => {
      dragging.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      <div
        onMouseDown={onMouseDown}
        onDoubleClick={() => onChange(0)}
        title={`${label}: drag vertically or double-click to reset`}
        className="relative w-8 h-8 rounded-full bg-gradient-to-b from-[#171E2B] to-[#080B12] border border-white/15 cursor-ns-resize flex items-center justify-center shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_3px_8px_rgba(0,0,0,0.7)]"
      >
        <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
          <circle
            cx="18" cy="18" r="15" fill="none"
            stroke={bipolar && value < -0.05 ? '#0EA5E9' : bipolar && value > 0.05 ? '#EC4899' : accent}
            strokeWidth="2" strokeDasharray={94} strokeDashoffset={94 - Math.abs(value) * 42} strokeLinecap="round"
          />
        </svg>
        <div
          className="absolute w-0.5 h-3 bg-white origin-bottom rounded-full shadow-[0_0_5px_#fff]"
          style={{ bottom: '50%', transform: `rotate(${value * 135}deg)` }}
        />
      </div>
      <span className="text-[8px] font-mono tracking-wider text-slate-400">{label}</span>
    </div>
  );
};

const JogWheel = ({ deckId, bpm, playing, rotation, loopBars, onNudge }) => {
  const ringColor = playing ? (deckId === 1 ? '#0EA5E9' : '#A855F7') : '#D8B56A';
  return (
    <div className="relative flex items-center justify-center my-0.5">
      <div
        className="relative w-32 h-32 xl:w-36 xl:h-36 rounded-full flex items-center justify-center shadow-[0_14px_30px_rgba(0,0,0,0.85)]"
        style={{
          background: 'radial-gradient(circle at 35% 30%, #242C3D 0%, #0D121C 60%, #05070B 100%)',
          border: `2px solid ${ringColor}`,
          boxShadow: `0 0 22px ${ringColor}40, inset 0 2px 4px rgba(255,255,255,0.2)`
        }}
      >
        <div
          className="absolute inset-2 rounded-full border border-white/10"
          style={{
            transform: `rotate(${rotation}deg)`,
            background: 'repeating-radial-gradient(circle, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 2px, transparent 5px)'
          }}
        >
          <div
            className="absolute top-1 left-1/2 -translate-x-1/2 w-1.5 h-3.5 rounded-full"
            style={{ backgroundColor: ringColor, boxShadow: `0 0 10px ${ringColor}` }}
          />
        </div>
        <div className="relative z-10 w-18 h-18 rounded-full bg-[#04060A] border border-white/15 flex flex-col items-center justify-center text-center shadow-inner px-2 py-2">
          <span className="text-[8px] font-mono text-slate-400">DECK {deckId}</span>
          <span className="font-mono text-sm font-bold text-white leading-tight">{bpm.toFixed(1)}</span>
          <span className="text-[8px] font-mono" style={{ color: ringColor }}>
            {loopBars > 0 ? `LOOP ${loopBars}B` : playing ? 'VINYL ON' : 'CUED'}
          </span>
        </div>
        <button
          onClick={() => onNudge(-0.02)}
          className="glass-btn-3d glass-btn-sm absolute -left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-[10px] font-mono text-slate-200 flex items-center justify-center"
        >-</button>
        <button
          onClick={() => onNudge(0.02)}
          className="glass-btn-3d glass-btn-sm absolute -right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-[10px] font-mono text-slate-200 flex items-center justify-center"
        >+</button>
      </div>
    </div>
  );
};

const LedVuMeter = ({ level, heightClass = 'h-16' }) => {
  const segs = 10;
  const active = Math.round(level * segs);
  return (
    <div className={`flex flex-col-reverse gap-0.5 ${heightClass} justify-between py-0.5`}>
      {Array.from({ length: segs }).map((_, i) => {
        const lit = i < active;
        const color = i >= 8 ? '#EF4444' : i >= 6 ? '#F59E0B' : '#10B981';
        return (
          <span
            key={i}
            className="w-1.5 flex-1 rounded-xs transition-opacity duration-75"
            style={{ backgroundColor: lit ? color : 'rgba(255,255,255,0.08)', boxShadow: lit ? `0 0 6px ${color}` : 'none' }}
          />
        );
      })}
    </div>
  );
};

const CheatPadButton = ({ title, subtitle, category, state = 'AVAILABLE', progress = 0, activeMeta = '', unavailableReason = '', onClick, onDoubleClick, compact = false }) => {
  const accent = CATEGORY_HEX[category] || '#D8B56A';
  const catCls = CATEGORY_CLASS[category] || 'glass-cat-autopilot';
  const filledSegments = Math.round(progress * 10);

  return (
    <button
      onClick={state === 'UNAVAILABLE' ? undefined : onClick}
      onDoubleClick={state === 'UNAVAILABLE' ? undefined : onDoubleClick}
      disabled={state === 'UNAVAILABLE'}
      className={`glass-btn-3d ${catCls} relative text-left rounded-xl flex flex-col justify-between transition-all ${
        compact ? 'p-2 min-h-[66px]' : 'p-3.5 min-h-[96px]'
      } ${state === 'SUGGESTED' ? 'state-suggested' : ''} ${state === 'ARMED' ? 'state-armed' : ''} ${
        state === 'ACTIVE' ? 'state-active is-pressed' : ''
      } ${state === 'UNAVAILABLE' ? 'opacity-40 grayscale cursor-not-allowed' : ''}`}
    >
      <div className="flex items-center justify-between w-full gap-1 z-10">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accent, boxShadow: `0 0 8px ${accent}` }} />
        {state === 'SUGGESTED' && (
          <span className="text-[7px] font-mono px-1.5 py-0.5 rounded-full border border-white/30 bg-white/10 text-white">SUGGESTED</span>
        )}
        {(state === 'ARMED' || state === 'ACTIVE') && (
          <svg className="w-3.5 h-3.5 -rotate-90" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2.5" />
            <circle cx="12" cy="12" r="9" fill="none" stroke={accent} strokeWidth="2.5" strokeDasharray={56.5} strokeDashoffset={56.5 * (1 - Math.max(0.12, progress))} strokeLinecap="round" />
          </svg>
        )}
      </div>
      <div className="z-10 mt-1">
        <div className={`font-display tracking-wider text-white leading-tight ${compact ? 'text-[10px]' : 'text-sm'}`}>{title}</div>
        {state === 'UNAVAILABLE' ? (
          <div className="text-[8px] font-mono text-slate-400 mt-0.5">{unavailableReason || 'Unavailable'}</div>
        ) : state === 'ACTIVE' ? (
          <div className="mt-1 space-y-1">
            <div className="text-[8px] font-mono text-white/90 truncate">{activeMeta || subtitle}</div>
            <div className="flex items-center gap-0.5">
              {Array.from({ length: 10 }).map((_, i) => (
                <span key={i} className="h-1 flex-1 rounded-full" style={{ backgroundColor: i < filledSegments ? accent : 'rgba(255,255,255,0.14)' }} />
              ))}
            </div>
          </div>
        ) : (
          <div className="text-[8px] text-slate-300/80 mt-0.5 truncate">{subtitle}</div>
        )}
      </div>
    </button>
  );
};

// ============================================================================
// 6. MAIN APPLICATION: ECHOLIVE (START PAGE = ALWAYS 2-DECK PIONEER XDJ-RX)
// ============================================================================

export default function App() {
  // CRITICAL: Start page is ALWAYS 'decks' (2-Deck Pioneer XDJ-RX)
  const [activeNav, setActiveNav] = useState('decks'); // 'decks' | 'library' | 'autoset' | 'prepare' | 'intelligence'
  const [artistMode, setArtistMode] = useState(false);
  const [sidePanelOpen, setSidePanelOpen] = useState(true);
  const [sideTab, setSideTab] = useState('LIB'); // 'LIB' | 'SET' | 'VAULT' | 'LOG'
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  // Library & Set State
  const [library, setLibrary] = useState(INITIAL_LIBRARY);
  const [setItems, setSetItems] = useState(INITIAL_SET_ITEMS);
  const [selectedDnaId, setSelectedDnaId] = useState(INITIAL_LIBRARY[0].id);
  const [selectedFolder, setSelectedFolder] = useState('All Tracks');
  const [showDuplicates, setShowDuplicates] = useState(false);

  // Side Panel Filters
  const [sideSearch, setSideSearch] = useState('');
  const [harmonicMatchOnly, setHarmonicMatchOnly] = useState(false);
  const [loadLock, setLoadLock] = useState(true);
  const [sideCrate, setSideCrate] = useState('ALL');
  const [activityLog, setActivityLog] = useState([
    { time: '22:01', msg: 'Pioneer XDJ-RX audio & MIDI bridge online (48kHz)' },
    { time: '22:02', msg: 'Loaded Midnight Groove → Deck 1 (8A · 124 BPM)' },
    { time: '22:02', msg: 'Cued Dangerous Swagger → Deck 2 (Harmonic Lock)' }
  ]);

  // 2-Deck XDJ-RX State
  const [deck1Track, setDeck1Track] = useState(INITIAL_LIBRARY[0]);
  const [deck2Track, setDeck2Track] = useState(INITIAL_LIBRARY[1]);
  const [deck1Playing, setDeck1Playing] = useState(false);
  const [deck2Playing, setDeck2Playing] = useState(false);
  const [deck1Pos, setDeck1Pos] = useState(0.18);
  const [deck2Pos, setDeck2Pos] = useState(0.05);
  const [deck1Rot, setDeck1Rot] = useState(0);
  const [deck2Rot, setDeck2Rot] = useState(0);
  const [deck1Bpm, setDeck1Bpm] = useState(124.0);
  const [deck2Bpm, setDeck2Bpm] = useState(124.0);
  const [deck1Loop, setDeck1Loop] = useState(0);
  const [deck2Loop, setDeck2Loop] = useState(0);
  const [deck1PadMode, setDeck1PadMode] = useState('HOT CUE');
  const [deck2PadMode, setDeck2PadMode] = useState('HOT CUE');
  const [masterDeck, setMasterDeck] = useState(1);

  // 2-Channel Mixer State
  const [ch1, setCh1] = useState({ trim: 0, hi: 0, mid: 0, low: 0, colorFx: 0, hwFader: 0.92, swFader: 0.92, cue: false });
  const [ch2, setCh2] = useState({ trim: 0, hi: 0, mid: 0, low: -0.85, colorFx: 0, hwFader: 0.0, swFader: 0.0, cue: true });
  const [crossfader, setCrossfader] = useState(0);
  const [masterVol, setMasterVol] = useState(0.85);
  const [masterMuted, setMasterMuted] = useState(false);
  const [takeover1, setTakeover1] = useState(false);
  const [takeover2, setTakeover2] = useState(false);
  const [meters, setMeters] = useState({ d1: 0, d2: 0, mL: 0, mR: 0 });
  const [beatPhase, setBeatPhase] = useState(0);

  // Assistance & Silent Onboarding
  const [assistLevel, setAssistLevel] = useState('ASSIST');
  const [assistState, setAssistState] = useState('IDLE');
  const [assistProgress, setAssistProgress] = useState(0);
  const [onboardingStep, setOnboardingStep] = useState(1);
  const [statusBanner, setStatusBanner] = useState('ECHO GROOVE PROFILE ACTIVE · XDJ-RX READY');

  // Cheat Deck State
  const [cheatLayer, setCheatLayer] = useState('STANDARD');
  const [buyTimeBars, setBuyTimeBars] = useState(0);
  const [buyTimeMax, setBuyTimeMax] = useState(16);
  const [stutterVariant, setStutterVariant] = useState(null);
  const [magicLoopOn, setMagicLoopOn] = useState(false);
  const [tensionOn, setTensionOn] = useState(false);
  const [micMomentOn, setMicMomentOn] = useState(false);
  const [clashSimulated, setClashSimulated] = useState(false);
  const [activeDirection, setActiveDirection] = useState('HOLD_VIBE');
  const [remainingSetSec, setRemainingSetSec] = useState(1920);
  const [deck1RemainSec, setDeck1RemainSec] = useState(46);
  const [showtimeSec, setShowtimeSec] = useState(0);
  const [showtimeTotal, setShowtimeTotal] = useState(60);
  const [venue, setVenue] = useState('Nightclub');
  const [crowdScore, setCrowdScore] = useState(91);
  const [lastCrowdSignal, setLastCrowdSignal] = useState(null);
  const [lockedMagic, setLockedMagic] = useState(null);

  // AutoSet, Prepare & Intelligence State
  const [autoSetEchoPct, setAutoSetEchoPct] = useState(75);
  const [autoSetPrompt, setAutoSetPrompt] = useState('90 min dark & sexy deep house 122-126 BPM, mostly Echo Groove, Feel Good halfway, close with Sound of the Echo');
  const [autoSetProposalIdx, setAutoSetProposalIdx] = useState(0);
  const [preflightChecks, setPreflightChecks] = useState([
    { id: 1, label: 'All audio files reachable', ok: true },
    { id: 2, label: 'All tracks decoded cleanly', ok: true },
    { id: 3, label: 'Beatgrids verified', ok: true },
    { id: 4, label: 'Hot & Memory cues available', ok: true },
    { id: 5, label: 'Transitions auditioned & approved', ok: false, action: 'Approve All' },
    { id: 6, label: 'No missing master versions', ok: true },
    { id: 7, label: 'Backup Set A/B/C generated', ok: true },
    { id: 8, label: 'Pioneer XDJ-RX USB/MIDI linked', ok: true },
    { id: 9, label: 'Master output verified', ok: true },
    { id: 10, label: 'Headphone cue bus isolated', ok: true },
    { id: 11, label: 'Audio engine stability test', ok: false, action: 'Run Test' },
    { id: 12, label: 'Offline cache synchronized', ok: true },
    { id: 13, label: 'Free storage > 25 GB', ok: true },
    { id: 14, label: 'Session recording folder ready', ok: true }
  ]);
  const [watchStepIdx, setWatchStepIdx] = useState(-1);
  const [selectedMapNode, setSelectedMapNode] = useState('trk-midnight-groove');

  // Modals & Drawers
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [showtimePickerOpen, setShowtimePickerOpen] = useState(false);
  const [nextBestOpen, setNextBestOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  const pushLog = useCallback((msg) => {
    const now = new Date();
    const t = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setActivityLog((prev) => [{ time: t, msg }, ...prev.slice(0, 18)]);
  }, []);

  const unlockAudio = useCallback(() => {
    const ok = audioEngine.init();
    if (ok) setAudioUnlocked(true);
  }, []);

  // Global Ctrl+K / Cmd+K Listener
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((o) => !o);
      }
      if (e.key === 'Escape') {
        setSearchModalOpen(false);
        setMatrixOpen(false);
        setShowtimePickerOpen(false);
        setNextBestOpen(false);
        setSettingsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync Web Audio Engine
  useEffect(() => { audioEngine.setMaster(masterVol, masterMuted); }, [masterVol, masterMuted]);
  useEffect(() => { audioEngine.setCrossfader(crossfader); }, [crossfader]);
  useEffect(() => { audioEngine.setBpm(masterDeck === 1 ? deck1Bpm : deck2Bpm); }, [masterDeck, deck1Bpm, deck2Bpm]);
  useEffect(() => { audioEngine.updateChannel(1, { ...ch1, fader: ch1.swFader }); }, [ch1]);
  useEffect(() => { audioEngine.updateChannel(2, { ...ch2, fader: ch2.swFader }); }, [ch2]);

  // 60FPS Animation Loop
  useEffect(() => {
    let rafId;
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setMeters({ d1: audioEngine.levels[1], d2: audioEngine.levels[2], mL: audioEngine.levels.masterL, mR: audioEngine.levels.masterR });
      setBeatPhase(Math.floor(audioEngine.step / 4));

      if (deck1Playing) {
        setDeck1Pos((p) => (p + dt * 0.008) % 1);
        setDeck1Rot((r) => (r + dt * 110) % 360);
      }
      if (deck2Playing) {
        setDeck2Pos((p) => (p + dt * 0.008) % 1);
        setDeck2Rot((r) => (r + dt * 110) % 360);
      }
      if (assistState === 'EXECUTING') {
        setAssistProgress((p) => {
          const next = p + dt / 8.0;
          if (next >= 1) {
            setAssistState('IDLE');
            setCh1((c) => ({ ...c, swFader: 0.0, low: -0.85 }));
            setCh2((c) => ({ ...c, swFader: 0.92, low: 0 }));
            setStatusBanner(`TRANSITION COMPLETE · ${deck2Track.title.toUpperCase()} ON AIR`);
            return 1;
          }
          const swapped = next >= 0.5;
          setCh1((c) => ({ ...c, swFader: 0.92 * (1 - next), low: swapped ? -0.85 : 0 }));
          setCh2((c) => ({ ...c, swFader: 0.92 * next, low: swapped ? 0 : -0.85 }));
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [deck1Playing, deck2Playing, assistState, deck2Track]);

  // 1-Second Timers
  useEffect(() => {
    const id = setInterval(() => {
      if (deck1Playing || deck2Playing) {
        setRemainingSetSec((s) => Math.max(0, s - 1));
        if (buyTimeBars === 0 && deck1Playing) setDeck1RemainSec((s) => (s <= 1 ? 64 : s - 1));
      }
      if (buyTimeBars > 0) {
        setBuyTimeBars((b) => {
          if (b <= 1) {
            audioEngine.buyTimeActive = false;
            setDeck1Loop(0);
            return 0;
          }
          return b - 1;
        });
      }
      if (showtimeSec > 0) setShowtimeSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [deck1Playing, deck2Playing, buyTimeBars, showtimeSec]);

  // Watch Folder 11-step Reason 14 Simulation
  const runReasonWatchSim = () => {
    setWatchStepIdx(0);
    pushLog('Watch Folder: New WAV detected in F:\\EchoGroove\\EchoAI\\REASONDONE');
    let step = 0;
    const interval = setInterval(() => {
      step += 1;
      if (step >= REASON_WATCH_STEPS.length) {
        clearInterval(interval);
        const newTrk = {
          ...INITIAL_LIBRARY[0],
          id: `trk-reason-${Date.now()}`,
          title: 'Midnight Velvet (Reason 14)',
          bpm: 124.0,
          key: '8A',
          version: 'Master v1',
          crate: 'New From Reason',
          unreleased: true,
          seed: 777
        };
        setLibrary((prev) => [newTrk, ...prev]);
        setStatusBanner('REASON 14 EXPORT INGESTED · MIDNIGHT VELVET READY FOR DECKS');
        pushLog('Auto-Ingest complete: Midnight Velvet (124 BPM · 8A) added');
      } else {
        setWatchStepIdx(step);
      }
    }, 320);
  };

  // Load Track into Deck 1 or Deck 2
  const loadTrackToDeck = (deckId, track) => {
    if (loadLock && ((deckId === 1 && deck1Playing) || (deckId === 2 && deck2Playing))) {
      setStatusBanner(`LOAD LOCK PROTECTED DECK ${deckId} · PAUSE OR DISABLE LOCK`);
      return;
    }
    if (deckId === 1) {
      setDeck1Track(track);
      setDeck1Bpm(track.bpm);
      setDeck1Pos(0.05);
      audioEngine.setDeckTrack(1, track);
    } else {
      setDeck2Track(track);
      setDeck2Bpm(track.bpm);
      setDeck2Pos(0.05);
      audioEngine.setDeckTrack(2, track);
      if (onboardingStep === 2) setOnboardingStep(3);
    }
    pushLog(`Loaded ${track.title} → Deck ${deckId} (${track.key} · ${track.bpm} BPM)`);
    setStatusBanner(`LOADED ${track.title.toUpperCase()} → DECK ${deckId}`);
  };

  const toggleDeckPlay = (deckId) => {
    unlockAudio();
    if (deckId === 1) {
      const next = !deck1Playing;
      audioEngine.setDeckTrack(1, deck1Track);
      audioEngine.setDeckPlaying(1, next);
      setDeck1Playing(next);
      if (next && onboardingStep === 1) setOnboardingStep(2);
    } else {
      const next = !deck2Playing;
      audioEngine.setDeckTrack(2, deck2Track);
      audioEngine.setDeckPlaying(2, next);
      setDeck2Playing(next);
    }
  };

  const handlePhysicalFader = (deckId, nextHw) => {
    const ch = deckId === 1 ? ch1 : ch2;
    const setCh = deckId === 1 ? setCh1 : setCh2;
    const isTk = deckId === 1 ? takeover1 : takeover2;
    const setTk = deckId === 1 ? setTakeover1 : setTakeover2;

    if (assistState === 'EXECUTING') {
      setAssistState('ABORTED');
      setAssistLevel('MANUAL');
      setOnboardingStep(4);
      setStatusBanner(`CH ${deckId} TOUCHED · ASSIST ABORTED · ZERO-JUMP SOFT-TAKEOVER`);
      pushLog(`Soft-Takeover engaged on CH ${deckId} — automation halted`);
      if (Math.abs(nextHw - ch.swFader) > 0.05) {
        setTk(true);
        setCh((c) => ({ ...c, hwFader: nextHw }));
        return;
      }
    }
    if (isTk || Math.abs(nextHw - ch.swFader) > 0.08) {
      if (Math.abs(nextHw - ch.swFader) <= 0.06) {
        setTk(false);
        setCh((c) => ({ ...c, hwFader: nextHw, swFader: nextHw }));
        setStatusBanner(`CH ${deckId} SOFT-TAKEOVER CAUGHT · MANUAL CONTROL`);
      } else {
        setTk(true);
        setCh((c) => ({ ...c, hwFader: nextHw }));
      }
    } else {
      setCh((c) => ({ ...c, hwFader: nextHw, swFader: nextHw }));
    }
  };

  const handleTakeOver = () => {
    setAssistState('ABORTED');
    setAssistLevel('MANUAL');
    setShowtimeSec(0);
    setBuyTimeBars(0);
    setDeck1Loop(0);
    setMagicLoopOn(false);
    setTensionOn(false);
    setStutterVariant(null);
    setMicMomentOn(false);
    audioEngine.buyTimeActive = false;
    audioEngine.stutterMode = null;
    audioEngine.setMagicLoop(false);
    audioEngine.setTensionMode(false);
    audioEngine.setMicMoment(false);
    if (Math.abs(ch1.hwFader - ch1.swFader) > 0.06) setTakeover1(true);
    if (Math.abs(ch2.hwFader - ch2.swFader) > 0.06) setTakeover2(true);
    setOnboardingStep(4);
    setStatusBanner('TAKE OVER ACTIVE · ALL AUTOMATION HALTED · LEVELS PRESERVED');
    pushLog('TAKE OVER triggered — full manual control');
  };

  const triggerCheat = (id) => {
    unlockAudio();
    setLockedMagic(null);
    if (!deck1Playing) {
      audioEngine.setDeckTrack(1, deck1Track);
      audioEngine.setDeckPlaying(1, true);
      setDeck1Playing(true);
    }
    if (onboardingStep < 3) setOnboardingStep(3);
    pushLog(`Cheat Deck: ${id.replace('_', ' ')}`);

    switch (id) {
      case 'SAVE_ME':
        setBuyTimeMax(16);
        setBuyTimeBars(16);
        setDeck1Loop(4);
        audioEngine.buyTimeActive = true;
        setClashSimulated(false);
        audioEngine.clashSimulated = false;
        setStatusBanner('SAVE ME · 16-BAR SAFE GROOVE LOCKED · DECK 2 READY');
        break;
      case 'BUY_TIME':
        if (buyTimeBars > 0) {
          setBuyTimeBars(0);
          setDeck1Loop(0);
          audioEngine.buyTimeActive = false;
          setStatusBanner('BUY TIME EXITED CLEANLY ON PHRASE');
        } else {
          setBuyTimeMax(16);
          setBuyTimeBars(16);
          setDeck1Loop(4);
          audioEngine.buyTimeActive = true;
          setStatusBanner('BUY TIME · EXTENDING GROOVE +16 BARS (TAP TO EXIT)');
        }
        break;
      case 'FIX_MIX':
        setClashSimulated(false);
        audioEngine.clashSimulated = false;
        setCh2((c) => ({ ...c, low: -0.85 }));
        setStatusBanner('FIX MIX · PHASE LOCKED & COMPETING BASS RESOLVED');
        break;
      case 'PERFECT_BLEND':
      case 'MIX_NOW':
      case 'DROP_SWAP':
      case 'CLEAN_EXIT':
      case 'LONG_MIX':
        audioEngine.setDeckTrack(2, deck2Track);
        audioEngine.setDeckPlaying(2, true);
        setDeck2Playing(true);
        setAssistLevel('ASSIST');
        setAssistState('EXECUTING');
        setAssistProgress(0);
        setStatusBanner(`${id.replace('_', ' ')} EXECUTING · DECK 1 → DECK 2`);
        break;
      case 'BASS_SWAP': {
        const nextLow1 = ch1.low < -0.5 ? 0 : -0.85;
        setCh1((c) => ({ ...c, low: nextLow1 }));
        setCh2((c) => ({ ...c, low: nextLow1 < -0.5 ? 0 : -0.85, swFader: Math.max(0.75, c.swFader) }));
        audioEngine.setDeckPlaying(2, true);
        setDeck2Playing(true);
        setStatusBanner('BASS SWAP EXECUTED ON DOWNBEAT');
        break;
      }
      case 'NEXT_BEST':
        setNextBestOpen(true);
        break;
      case 'MAGIC_LOOP': {
        const next = !magicLoopOn;
        setMagicLoopOn(next);
        audioEngine.setMagicLoop(next);
        setStatusBanner(next ? 'MAGIC LOOP · EVOLVING FILTER & STEREO DELAY' : 'MAGIC LOOP RELEASED');
        break;
      }
      case 'STUTTER': {
        const seq = [null, 'SOFT', 'GROOVE', 'BUILD', 'GLITCH'];
        const nextVar = seq[(seq.indexOf(stutterVariant) + 1) % seq.length];
        setStutterVariant(nextVar);
        audioEngine.stutterMode = nextVar;
        setStatusBanner(nextVar ? `STUTTER FX · ${nextVar} ACTIVE` : 'STUTTER RELEASED');
        break;
      }
      case 'FAKE_DROP':
      case 'HANDS_UP':
        setTensionOn(true);
        audioEngine.setTensionMode(true);
        setStatusBanner('TENSION BUILD ACTIVE · PRESS RELEASE TO DROP');
        break;
      case 'RELEASE':
        setTensionOn(false);
        audioEngine.setTensionMode(false);
        setStatusBanner('DROP RELEASED · FULL BASS & KICK BACK IN');
        break;
      case 'MIC_MOMENT': {
        const next = !micMomentOn;
        setMicMomentOn(next);
        audioEngine.setMicMoment(next);
        setStatusBanner(next ? 'MIC MOMENT · MASTER DUCKED -8 dB & VOCAL MIDS CARVED' : 'MIC MOMENT ENDED');
        break;
      }
      case 'SIGNATURE':
        audioEngine.triggerSignatureTag();
        setStatusBanner('ECHO GROOVE SIGNATURE TAG FIRED');
        break;
      case 'SHOWTIME':
        setShowtimePickerOpen(true);
        break;
      case 'TAKE_OVER':
        handleTakeOver();
        break;
      default:
        setActiveDirection(id);
        setStatusBanner(`INTELLIGENCE SHIFT · ${id.replace('_', ' ')}`);
    }
  };

  // Contextual ✦ MAGIC AI Computation
  const computedMagic = useMemo(() => {
    if (tensionOn) return { id: 'RELEASE', label: 'RELEASE DROP', detail: 'Slam full bass & kick on Beat 1', cat: 'SHOW' };
    if (clashSimulated) return { id: 'FIX_MIX', label: 'FIX MIX', detail: 'Lock beat phase & carve competing bass', cat: 'SAFETY' };
    if (micMomentOn) return { id: 'MIC_MOMENT', label: 'END MIC MOMENT', detail: 'Restore full master & vocal mids', cat: 'SHOW' };
    if (deck1RemainSec <= 20 && buyTimeBars === 0) return { id: 'BUY_TIME', label: 'EXTEND GROOVE', detail: '+16 bars · 31s · Deck 2 ready', cat: 'SAFETY' };
    if (lastCrowdSignal === 'LOSING') return { id: 'CLEAN_EXIT', label: 'CLEAN EXIT', detail: 'Filter out & pivot to higher groove', cat: 'SAFETY' };
    if (lastCrowdSignal === 'LOVE') return { id: 'KEEP_HERE', label: 'KEEP THEM HERE', detail: `Lock ${deck1Track.key} deep pocket & vibe`, cat: 'ENERGY' };
    return { id: 'PERFECT_BLEND', label: 'PERFECT BLEND', detail: `32-bar harmonic swap → ${deck2Track.title}`, cat: 'MIXING' };
  }, [tensionOn, clashSimulated, micMomentOn, deck1RemainSec, buyTimeBars, lastCrowdSignal, deck1Track, deck2Track]);

  const activeMagic = lockedMagic || computedMagic;
  const camelot = getCamelotRelation(deck1Track.key, deck2Track.key);
  const masterKey = masterDeck === 1 ? deck1Track.key : deck2Track.key;

  const filteredSideLibrary = useMemo(() => {
    return library.filter((t) => {
      const q = sideSearch.toLowerCase();
      const matchSearch = !q || t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q) || t.key.toLowerCase().includes(q) || t.genre.toLowerCase().includes(q);
      const matchHarmonic = !harmonicMatchOnly || getCamelotRelation(masterKey, t.key).ok;
      const matchCrate = sideCrate === 'ALL' || t.crate === sideCrate || (sideCrate === 'ECHO' && t.isEchoGroove);
      return matchSearch && matchHarmonic && matchCrate;
    });
  }, [library, sideSearch, harmonicMatchOnly, masterKey, sideCrate]);

  const resolvedSet = useMemo(
    () => setItems.map((item) => ({ ...item, track: library.find((t) => t.id === item.trackId) || library[0] })),
    [setItems, library]
  );

  const selectedDnaTrack = useMemo(() => library.find((t) => t.id === selectedDnaId) || library[0], [library, selectedDnaId]);

  const returnToDecks = () => {
    setArtistMode(false);
    setActiveNav('decks');
  };

  // ============================================================================
  // 7. SYMMETRICAL DECK RENDERER (DECK 1 & DECK 2)
  // ============================================================================

  const renderHardwareDeck = (deckId) => {
    const isD1 = deckId === 1;
    const track = isD1 ? deck1Track : deck2Track;
    const playing = isD1 ? deck1Playing : deck2Playing;
    const rot = isD1 ? deck1Rot : deck2Rot;
    const bpm = isD1 ? deck1Bpm : deck2Bpm;
    const setBpm = isD1 ? setDeck1Bpm : setDeck2Bpm;
    const loop = isD1 ? deck1Loop : deck2Loop;
    const setLoop = isD1 ? setDeck1Loop : setDeck2Loop;
    const padMode = isD1 ? deck1PadMode : deck2PadMode;
    const setPadMode = isD1 ? setDeck1PadMode : setDeck2PadMode;
    const pos = isD1 ? deck1Pos : deck2Pos;
    const setPos = isD1 ? setDeck1Pos : setDeck2Pos;

    return (
      <div className="glass-panel rounded-2xl p-2.5 flex flex-col justify-between gap-2 min-w-0">
        <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] pb-1.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: track.color, boxShadow: `0 0 8px ${track.color}` }} />
              <span className="text-[9px] font-mono text-slate-400">DECK {deckId}</span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#0EA5E9]">{track.key}</span>
              <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-[#D8B56A]/15 text-[#D8B56A]">{track.version}</span>
              <span className="text-[9px] font-mono text-slate-400 ml-auto">{formatDuration(track.durationSec * (1 - pos))}</span>
            </div>
            <div className="font-display text-sm tracking-wide text-white truncate mt-0.5">{track.title}</div>
            <div className="text-[10px] text-slate-400 truncate">{track.artist} · {track.genre}</div>
          </div>
          <div className="flex flex-col gap-1 shrink-0">
            <button
              onClick={() => setMasterDeck(deckId)}
              className={`glass-btn-3d glass-btn-sm px-2 py-0.5 rounded-md text-[8px] font-mono ${masterDeck === deckId ? 'glass-cat-energy is-pressed text-white' : 'text-slate-400'}`}
            >MASTER</button>
            <button
              onClick={() => setBpm(masterDeck === 1 ? deck1Bpm : deck2Bpm)}
              className="glass-btn-3d glass-btn-sm glass-cat-mixing px-2 py-0.5 rounded-md text-[8px] font-mono"
            >SYNC</button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex-1 flex justify-center">
            <JogWheel deckId={deckId} bpm={bpm} playing={playing} rotation={rot} loopBars={loop} onNudge={(delta) => setPos((p) => Math.max(0, Math.min(0.98, p + delta)))} />
          </div>
          <div className="flex flex-col items-center gap-1 bg-black/40 p-1.5 rounded-xl border border-white/10">
            <span className="text-[8px] font-mono text-[#0EA5E9]">±6%</span>
            <div className="h-20 w-5 flex items-center justify-center">
              <input type="range" min="118" max="130" step="0.1" value={bpm} onChange={(e) => setBpm(parseFloat(e.target.value))} className="w-18 -rotate-90 accent-[#0EA5E9] cursor-pointer" />
            </div>
            <span className="text-[8px] font-mono text-slate-300">{bpm.toFixed(1)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                unlockAudio();
                setPos(track.hotCues[0].pos);
                audioEngine.setDeckPlaying(deckId, false);
                if (isD1) setDeck1Playing(false);
                else setDeck2Playing(false);
              }}
              className="glass-btn-3d glass-cat-energy w-10 h-10 rounded-full flex items-center justify-center font-display text-[10px] tracking-wider text-amber-200 border-amber-400/70"
            >CUE</button>
            <button
              onClick={() => toggleDeckPlay(deckId)}
              className={`glass-btn-3d glass-cat-safety w-11 h-11 rounded-full flex items-center justify-center border-emerald-400/80 ${
                playing ? 'is-pressed state-active' : isD1 && onboardingStep === 1 ? 'state-suggested' : ''
              }`}
            >
              {playing ? <Pause className="w-4 h-4 text-white" /> : <Play className="w-4 h-4 text-white ml-0.5" />}
            </button>
          </div>

          <div className="flex-1 flex flex-col gap-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-0.5">
                {['HOT CUE', 'BEAT LOOP', 'SLIP', 'STEMS'].map((pm) => (
                  <button key={pm} onClick={() => setPadMode(pm)} className={`text-[7px] font-mono px-1 py-0.5 rounded ${padMode === pm ? 'bg-white/15 text-white' : 'text-slate-500'}`}>
                    {pm}
                  </button>
                ))}
              </div>
              {!isD1 && (
                <button onClick={() => setNextBestOpen(true)} className="text-[7px] font-mono text-[#0EA5E9] hover:underline">NEXT BEST</button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {track.hotCues.map((hc, i) => {
                const loopVals = [1, 2, 4, 8];
                const stemNames = ['VOX', 'DRUM', 'BASS', 'INST'];
                const label = padMode === 'BEAT LOOP' ? `${loopVals[i]}B` : padMode === 'STEMS' ? stemNames[i] : padMode === 'SLIP' ? `S${i + 1}` : hc.label;
                return (
                  <button
                    key={hc.label}
                    onClick={() => {
                      unlockAudio();
                      if (padMode === 'BEAT LOOP') setLoop(loop === loopVals[i] ? 0 : loopVals[i]);
                      else {
                        setPos(hc.pos);
                        if (!playing) toggleDeckPlay(deckId);
                      }
                    }}
                    className="glass-btn-3d glass-btn-sm py-1.5 rounded-lg text-[8px] font-mono text-white text-center truncate px-0.5"
                    style={{ borderTopColor: hc.color }}
                  >{label}</button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // 8. CHEAT DECK RENDERER
  // ============================================================================

  const renderCheatDeck = (compact = false) => {
    const standardPads = [
      { id: 'SAVE_ME', title: '01 SAVE ME', subtitle: 'Instant rescue', cat: 'SAFETY', state: clashSimulated ? 'SUGGESTED' : 'AVAILABLE' },
      { id: 'BUY_TIME', title: '02 BUY TIME', subtitle: '+16B · 2x +32B', cat: 'SAFETY', state: buyTimeBars > 0 ? 'ACTIVE' : deck1RemainSec <= 24 ? 'SUGGESTED' : 'AVAILABLE', progress: buyTimeBars / buyTimeMax, activeMeta: `${buyTimeBars}B left` },
      { id: 'MIX_NOW', title: '10 MIX NOW', subtitle: 'Smart transition', cat: 'MIXING', state: assistState === 'EXECUTING' ? 'ACTIVE' : onboardingStep === 2 ? 'SUGGESTED' : 'AVAILABLE', progress: assistProgress, activeMeta: `${Math.round(assistProgress * 100)}%` },
      { id: 'FIX_MIX', title: '03 FIX MIX', subtitle: 'Phase & bass fix', cat: 'SAFETY', state: clashSimulated ? 'SUGGESTED' : 'AVAILABLE' },
      { id: 'NEXT_BEST', title: '11 NEXT BEST', subtitle: 'Safe · Lift · Wild', cat: 'MIXING', state: lastCrowdSignal === 'LOSING' ? 'SUGGESTED' : 'AVAILABLE' },
      { id: 'BASS_SWAP', title: '07 BASS SWAP', subtitle: 'Downbeat swap', cat: 'MIXING', state: 'AVAILABLE' },
      { id: 'MORE_ENERGY', title: '19 ENERGY ↑', subtitle: 'Lift the floor', cat: 'ENERGY', state: activeDirection === 'MORE_ENERGY' ? 'ACTIVE' : 'AVAILABLE', progress: 0.75 },
      { id: 'SHOWTIME', title: '26 SHOWTIME', subtitle: 'Hands-free mode', cat: 'SHOW', state: showtimeSec > 0 ? 'ACTIVE' : 'AVAILABLE', progress: showtimeSec / Math.max(1, showtimeTotal), activeMeta: `${showtimeSec}s left` }
    ];

    const creativePads = [
      { id: 'MAGIC_LOOP', title: '12 MAGIC LOOP', subtitle: 'Evolving filter', cat: 'CREATIVE', state: magicLoopOn ? 'ACTIVE' : 'AVAILABLE', progress: 0.85, activeMeta: 'Sweeping' },
      { id: 'VOCAL_STEAL', title: '13 VOCAL STEAL', subtitle: 'Reason 14 stem', cat: 'CREATIVE', state: deck1Track.hasVocals ? 'AVAILABLE' : 'UNAVAILABLE', unavailableReason: 'No vocals' },
      { id: 'DROP_SWAP', title: '08 DROP SWAP', subtitle: 'Deck 2 drop in', cat: 'MIXING', state: 'AVAILABLE' },
      { id: 'STUTTER', title: '16 STUTTER', subtitle: stutterVariant || 'Soft / Glitch', cat: 'CREATIVE', state: stutterVariant ? 'ACTIVE' : 'AVAILABLE', progress: 0.7, activeMeta: stutterVariant || '' },
      { id: 'FAKE_DROP', title: '17 FAKE DROP', subtitle: 'Hold tension', cat: 'CREATIVE', state: tensionOn ? 'ACTIVE' : 'AVAILABLE', progress: 0.9, activeMeta: 'Holding' },
      { id: 'GROOVE_LOCK', title: '15 GROOVE LOCK', subtitle: 'Keep percussion', cat: 'CREATIVE', state: 'AVAILABLE' },
      { id: 'LIVE_MASHUP', title: '14 MASHUP', subtitle: 'Combine A + B', cat: 'CREATIVE', state: 'AVAILABLE' },
      { id: 'RELEASE', title: '28 RELEASE', subtitle: 'Drop bass back', cat: 'SHOW', state: tensionOn ? 'ARMED' : 'AVAILABLE', progress: tensionOn ? 0.85 : 0 }
    ];

    const directionPads = [
      { id: 'GO_DEEPER', title: '20 DEEPER', subtitle: 'Hypnotic deep', cat: 'ENERGY', state: activeDirection === 'GO_DEEPER' ? 'ACTIVE' : 'AVAILABLE', progress: 0.8 },
      { id: 'MORE_GROOVE', title: '21 GROOVIER', subtitle: 'More swing', cat: 'ENERGY', state: activeDirection === 'MORE_GROOVE' ? 'ACTIVE' : 'AVAILABLE', progress: 0.8 },
      { id: 'BRING_SOUL', title: '22 SOULFUL', subtitle: 'Warm Rhodes', cat: 'ENERGY', state: activeDirection === 'BRING_SOUL' ? 'ACTIVE' : 'AVAILABLE', progress: 0.8 },
      { id: 'KEEP_HERE', title: '23 HOLD VIBE', subtitle: 'Lock pocket', cat: 'ENERGY', state: activeDirection === 'KEEP_HERE' ? 'ACTIVE' : 'AVAILABLE', progress: 0.8 },
      { id: 'RESET_FLOOR', title: '24 RESET', subtitle: 'New direction', cat: 'ENERGY', state: activeDirection === 'RESET_FLOOR' ? 'ACTIVE' : 'AVAILABLE', progress: 0.8 },
      { id: 'PEAK_TIME', title: '25 PEAK TIME', subtitle: 'Build climax', cat: 'ENERGY', state: activeDirection === 'PEAK_TIME' ? 'ACTIVE' : 'AVAILABLE', progress: 0.8 },
      { id: 'CLEAN_EXIT', title: '04 CLEAN EXIT', subtitle: 'Filter out', cat: 'SAFETY', state: 'AVAILABLE' },
      { id: 'GRAND_FINALE', title: '31 FINALE', subtitle: 'Close on time', cat: 'SHOW', state: activeDirection === 'GRAND_FINALE' ? 'ACTIVE' : 'AVAILABLE', progress: 0.8 }
    ];

    const pads = cheatLayer === 'STANDARD' ? standardPads : cheatLayer === 'CREATIVE' ? creativePads : directionPads;

    return (
      <div className="grid grid-cols-12 gap-2 items-stretch">
        {/* Left: ✦ MAGIC One-Button AI */}
        <button
          onMouseDown={() => setLockedMagic(computedMagic)}
          onClick={() => triggerCheat(activeMagic.id)}
          className={`col-span-12 xl:col-span-3 glass-btn-3d ${CATEGORY_CLASS[activeMagic.cat]} state-suggested rounded-xl p-3 flex flex-col justify-between text-left`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[9px] font-mono text-[#D8B56A] tracking-widest flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> ✦ MAGIC AI
            </span>
            <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-black/35 text-white">AUTO CONTEXT</span>
          </div>
          <div>
            <div className="font-display text-base tracking-wider text-white">{activeMagic.label}</div>
            <div className="text-[10px] font-mono text-slate-200/85 truncate">{activeMagic.detail}</div>
          </div>
        </button>

        {/* Center: Layer Tabs + 8 Cheat Pads */}
        <div className="col-span-12 xl:col-span-7 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-black/45 p-0.5 rounded-lg border border-white/10">
              {['STANDARD', 'CREATIVE', 'DIRECTION'].map((layer) => (
                <button
                  key={layer}
                  onClick={() => setCheatLayer(layer)}
                  className={`glass-btn-3d glass-btn-sm px-2.5 py-0.5 rounded-md text-[9px] font-display tracking-widest ${cheatLayer === layer ? 'glass-cat-autopilot is-pressed text-white' : 'text-slate-300'}`}
                >{layer}</button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => triggerCheat('MIC_MOMENT')} className={`glass-btn-3d glass-btn-sm glass-cat-show px-2 py-0.5 rounded-md text-[9px] font-mono flex items-center gap-1 ${micMomentOn ? 'is-pressed state-active' : ''}`}>
                <Mic className="w-3 h-3" /> MIC
              </button>
              <button onClick={() => triggerCheat('SIGNATURE')} className="glass-btn-3d glass-btn-sm glass-cat-show px-2 py-0.5 rounded-md text-[9px] font-mono">TAG</button>
              <button
                onClick={() => {
                  const next = !clashSimulated;
                  setClashSimulated(next);
                  audioEngine.clashSimulated = next;
                }}
                className={`glass-btn-3d glass-btn-sm px-2 py-0.5 rounded-md text-[9px] font-mono ${clashSimulated ? 'glass-cat-show is-pressed' : 'text-slate-300'}`}
              >{clashSimulated ? 'CLASH ON' : 'SIM CLASH'}</button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {pads.map((pad) => (
              <CheatPadButton
                key={pad.id}
                title={pad.title}
                subtitle={pad.subtitle}
                category={pad.cat}
                state={pad.state}
                progress={pad.progress || 0}
                activeMeta={pad.activeMeta}
                unavailableReason={pad.unavailableReason}
                compact={compact}
                onClick={() => triggerCheat(pad.id)}
                onDoubleClick={() => {
                  if (pad.id === 'BUY_TIME') {
                    unlockAudio();
                    setBuyTimeMax(32);
                    setBuyTimeBars(32);
                    setDeck1Loop(8);
                    audioEngine.buyTimeActive = true;
                    setStatusBanner('BUY TIME · DOUBLE-TAP +32 BARS');
                  }
                }}
              />
            ))}
          </div>
        </div>

        {/* Right: Permanent TAKE OVER + CROWD INTELLIGENCE */}
        <div className="col-span-12 xl:col-span-2 flex flex-col gap-1.5 justify-between">
          <button
            onClick={handleTakeOver}
            className="glass-btn-3d glass-cat-autopilot flex-1 rounded-xl p-2.5 flex flex-col items-center justify-center text-center"
          >
            <div className="flex items-center gap-1.5 font-display text-sm tracking-widest text-white">
              <Hand className="w-4 h-4 text-[#D8B56A]" /> TAKE OVER
            </div>
            <span className="text-[8px] font-mono text-slate-300 mt-0.5">ZERO-JUMP OVERRIDE</span>
          </button>

          <div className="glass-panel rounded-xl p-1.5 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[8px] font-mono text-slate-400">CROWD {crowdScore}%</span>
              <select value={venue} onChange={(e) => setVenue(e.target.value)} className="bg-black/50 border border-white/10 rounded px-1 py-0.5 text-[8px] font-mono text-slate-200 outline-none">
                {VENUES.map((v) => <option key={v} value={v} className="bg-[#090D14]">{v}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                onClick={() => { setLastCrowdSignal('LOVE'); setCrowdScore((s) => Math.min(100, s + 3)); pushLog(`Crowd (${venue}): 🔥 THEY LOVE IT`); }}
                className={`glass-btn-3d glass-btn-sm glass-cat-energy py-1 rounded-lg text-[8px] font-mono ${lastCrowdSignal === 'LOVE' ? 'is-pressed' : ''}`}
              >🔥 LOVE</button>
              <button
                onClick={() => { setLastCrowdSignal('KEEP'); pushLog(`Crowd (${venue}): ➜ KEEP GOING`); }}
                className={`glass-btn-3d glass-btn-sm glass-cat-safety py-1 rounded-lg text-[8px] font-mono ${lastCrowdSignal === 'KEEP' ? 'is-pressed' : ''}`}
              >➜ KEEP</button>
              <button
                onClick={() => { setLastCrowdSignal('LOSING'); setCrowdScore((s) => Math.max(40, s - 6)); pushLog(`Crowd (${venue}): ↓ LOSING THEM`); }}
                className={`glass-btn-3d glass-btn-sm glass-cat-show py-1 rounded-lg text-[8px] font-mono ${lastCrowdSignal === 'LOSING' ? 'is-pressed' : ''}`}
              >↓ LOSE</button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // 9. RENDER APPLICATION SHELL
  // ============================================================================

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#050505] text-slate-100 flex font-sans select-none relative">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Changa:wght@600&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap');
        .font-display { font-family: 'Changa', sans-serif; font-weight: 600; }
        .font-sans { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
        .font-mono { font-family: 'JetBrains Mono', monospace; }

        .studio-grid-bg {
          background-image:
            linear-gradient(to right, rgba(255,255,255,0.022) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.022) 1px, transparent 1px);
          background-size: 32px 32px;
        }
        .glass-panel {
          background: linear-gradient(165deg, rgba(16, 22, 33, 0.62) 0%, rgba(7, 10, 16, 0.78) 100%);
          backdrop-filter: blur(18px) saturate(165%);
          -webkit-backdrop-filter: blur(18px) saturate(165%);
          border: 1px solid rgba(255, 255, 255, 0.09);
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 10px 28px rgba(0, 0, 0, 0.6);
        }
        .glass-btn-3d {
          position: relative;
          overflow: hidden;
          backdrop-filter: blur(16px) saturate(180%);
          -webkit-backdrop-filter: blur(16px) saturate(180%);
          background: linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 52%, rgba(255,255,255,0.015) 100%);
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-top-color: rgba(255, 255, 255, 0.45);
          border-left-color: rgba(255, 255, 255, 0.25);
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.42), inset 0 -2px 5px rgba(0,0,0,0.55), 0 4px 0 rgba(4,6,12,0.92), 0 8px 16px rgba(0,0,0,0.6);
          transition: transform 0.12s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.12s ease;
        }
        .glass-btn-3d::before {
          content: '';
          position: absolute;
          top: 0; left: -30%; width: 160%; height: 48%;
          background: linear-gradient(115deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.05) 45%, transparent 100%);
          pointer-events: none;
        }
        .glass-btn-3d:hover:not(:disabled) { transform: translateY(-1.5px); border-top-color: rgba(255,255,255,0.72); }
        .glass-btn-3d:active:not(:disabled), .glass-btn-3d.is-pressed {
          transform: translateY(2px);
          box-shadow: inset 0 2px 5px rgba(0,0,0,0.65), inset 0 -1px 1px rgba(255,255,255,0.22), 0 1px 0 rgba(4,6,12,0.92), 0 3px 8px rgba(0,0,0,0.55);
        }
        .glass-btn-sm {
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.4), inset 0 -2px 4px rgba(0,0,0,0.5), 0 3px 0 rgba(4,6,12,0.88), 0 5px 10px rgba(0,0,0,0.55);
        }
        .glass-cat-safety { background: linear-gradient(180deg, rgba(16,185,129,0.25) 0%, rgba(16,185,129,0.08) 55%, rgba(6,78,59,0.06) 100%); border-color: rgba(16,185,129,0.42); border-top-color: rgba(110,231,183,0.75); }
        .glass-cat-mixing { background: linear-gradient(180deg, rgba(14,165,233,0.25) 0%, rgba(14,165,233,0.08) 55%, rgba(7,89,133,0.06) 100%); border-color: rgba(14,165,233,0.42); border-top-color: rgba(125,211,252,0.75); }
        .glass-cat-creative { background: linear-gradient(180deg, rgba(168,85,247,0.25) 0%, rgba(168,85,247,0.08) 55%, rgba(88,28,135,0.06) 100%); border-color: rgba(168,85,247,0.42); border-top-color: rgba(216,180,254,0.75); }
        .glass-cat-energy { background: linear-gradient(180deg, rgba(249,115,22,0.25) 0%, rgba(249,115,22,0.08) 55%, rgba(124,45,18,0.06) 100%); border-color: rgba(249,115,22,0.42); border-top-color: rgba(253,186,116,0.75); }
        .glass-cat-show { background: linear-gradient(180deg, rgba(236,72,153,0.26) 0%, rgba(236,72,153,0.09) 55%, rgba(131,24,67,0.06) 100%); border-color: rgba(236,72,153,0.44); border-top-color: rgba(249,168,212,0.76); }
        .glass-cat-autopilot { background: linear-gradient(180deg, rgba(248,250,252,0.22) 0%, rgba(216,181,106,0.12) 55%, rgba(30,41,59,0.08) 100%); border-color: rgba(216,181,106,0.48); border-top-color: rgba(255,248,225,0.84); }
        @keyframes breatheHalo {
          0%, 100% { box-shadow: 0 0 0 1px rgba(255,255,255,0.35), 0 0 14px rgba(216,181,106,0.25), 0 4px 0 rgba(4,6,12,0.9); }
          50% { box-shadow: 0 0 0 2px rgba(255,255,255,0.75), 0 0 26px rgba(216,181,106,0.58), 0 4px 0 rgba(4,6,12,0.9); }
        }
        .state-suggested { animation: breatheHalo 2.2s ease-in-out infinite; }
        .state-armed { border-color: rgba(255,255,255,0.9) !important; box-shadow: 0 0 22px rgba(236,72,153,0.5), 0 4px 0 rgba(4,6,12,0.9) !important; }
        .state-active { filter: brightness(1.16); border-color: rgba(255,255,255,0.8) !important; }
        ::-webkit-scrollbar { width: 5px; height: 5px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.16); border-radius: 99px; }
      `}</style>

      {/* Ambient Studio Noir Radial Lights */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden studio-grid-bg">
        <div className="absolute -top-24 -left-24 w-[460px] h-[460px] rounded-full opacity-25 blur-[115px]" style={{ background: 'radial-gradient(circle, #0EA5E9 0%, transparent 70%)' }} />
        <div className="absolute top-1/3 left-1/3 w-[500px] h-[500px] rounded-full opacity-20 blur-[130px]" style={{ background: 'radial-gradient(circle, #A855F7 0%, transparent 70%)' }} />
        <div className="absolute bottom-0 right-1/4 w-[440px] h-[440px] rounded-full opacity-20 blur-[120px]" style={{ background: 'radial-gradient(circle, #D8B56A 0%, transparent 70%)' }} />
      </div>

      {/* ==================================================================== */}
      {/* LEFT SLIM ICON NAVIGATION RAIL (56px, DECKS ALWAYS AT TOP)           */}
      {/* ==================================================================== */}
      <nav className="relative z-30 w-14 shrink-0 bg-[#070A0F]/90 border-r border-white/[0.09] backdrop-blur-2xl flex flex-col items-center justify-between py-3">
        <div className="flex flex-col items-center gap-2.5">
          <button
            onClick={returnToDecks}
            title="ECHOLIVE — Return to 2-Deck Pioneer XDJ-RX"
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D8B56A] to-[#0EA5E9] flex items-center justify-center shadow-[0_0_16px_rgba(216,181,106,0.4)] hover:scale-105 transition-transform"
          >
            <Disc className="w-5 h-5 text-[#050505]" />
          </button>

          <div className="w-6 h-px bg-white/10 my-1" />

          {[
            { id: 'decks', label: 'DECKS', icon: Disc, cls: 'glass-cat-mixing' },
            { id: 'library', label: 'LIBRARY', icon: Music, cls: 'glass-cat-creative' },
            { id: 'autoset', label: 'AUTOSET', icon: Sparkles, cls: 'glass-cat-autopilot' },
            { id: 'prepare', label: 'PREPARE', icon: Sliders, cls: 'glass-cat-energy' },
            { id: 'intelligence', label: 'INTEL', icon: Brain, cls: 'glass-cat-show' }
          ].map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id && !artistMode;
            return (
              <button
                key={item.id}
                onClick={() => { setArtistMode(false); setActiveNav(item.id); }}
                title={item.label}
                className={`glass-btn-3d glass-btn-sm w-10 h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 ${active ? `${item.cls} is-pressed text-white` : 'text-slate-400 hover:text-white'}`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[7px] font-mono tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => setSettingsModalOpen(true)}
            title="Pioneer XDJ-RX Hardware & Paths"
            className="glass-btn-3d glass-btn-sm glass-cat-safety w-9 h-9 rounded-xl flex items-center justify-center text-emerald-300"
          >
            <Cpu className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSettingsModalOpen(true)}
            title="System Settings & Local Storage"
            className="glass-btn-3d glass-btn-sm w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-white"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* ==================================================================== */}
      {/* MAIN CONTENT AREA (TOP BAR + COLLAPSIBLE SIDE PANEL + WORKSPACE)     */}
      {/* ==================================================================== */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* TOP BAR */}
        <header className="h-12 shrink-0 px-3 flex items-center justify-between gap-2 border-b border-white/[0.09] bg-[#070A0F]/75 backdrop-blur-2xl">
          <div className="flex items-center gap-2.5">
            {activeNav === 'decks' && !artistMode && (
              <button
                onClick={() => setSidePanelOpen((o) => !o)}
                title="Toggle Library & Vault Side Panel"
                className="glass-btn-3d glass-btn-sm px-2 py-1 rounded-lg text-slate-200 flex items-center gap-1"
              >
                {sidePanelOpen ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
              </button>
            )}
            <button onClick={returnToDecks} className="font-display text-base tracking-widest text-white hover:text-[#D8B56A] transition-colors">
              ECHOLIVE
            </button>
            <button
              onClick={() => setSearchModalOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-1 rounded-xl bg-black/50 border border-white/10 hover:border-white/25 text-[11px] text-slate-400 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[#0EA5E9]" />
              <span>Smart Search feel, BPM, key...</span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-slate-300">Ctrl+K</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Help Level Switch */}
            <div className="hidden sm:flex items-center gap-0.5 bg-black/45 p-0.5 rounded-lg border border-white/10">
              {['MANUAL', 'GUIDE', 'ASSIST'].map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setAssistLevel(lvl)}
                  className={`px-2 py-0.5 rounded text-[9px] font-mono ${assistLevel === lvl ? 'bg-[#D8B56A]/25 text-[#D8B56A] border border-[#D8B56A]/40' : 'text-slate-400'}`}
                >{lvl}</button>
              ))}
            </div>

            <button
              onClick={() => {
                setArtistMode((a) => !a);
                setActiveNav('decks');
              }}
              className={`glass-btn-3d glass-btn-sm glass-cat-show px-2.5 py-1 rounded-lg text-[9px] font-display tracking-wider ${artistMode ? 'is-pressed state-active' : ''}`}
            >{artistMode ? 'EXIT ARTIST' : 'ARTIST MODE'}</button>

            <button onClick={() => setMatrixOpen(true)} className="glass-btn-3d glass-btn-sm glass-cat-autopilot px-2.5 py-1 rounded-lg text-[9px] font-mono flex items-center gap-1">
              <Grid className="w-3 h-3 text-[#D8B56A]" /> ALL 36
            </button>

            <button
              onClick={unlockAudio}
              className={`glass-btn-3d glass-btn-sm px-2.5 py-1 rounded-lg text-[9px] font-mono ${audioUnlocked ? 'glass-cat-safety' : 'glass-cat-energy state-suggested'}`}
            >{audioUnlocked ? 'AUDIO LIVE' : 'ENABLE AUDIO'}</button>

            {/* Silent Onboarding Pill */}
            <div className="hidden 2xl:flex items-center gap-1.5 text-[9px] font-mono text-slate-400 bg-white/[0.03] px-2.5 py-1 rounded-full border border-white/10">
              <span className={onboardingStep === 1 ? 'text-emerald-400 font-semibold' : ''}>1. Play D1</span>
              <span>→</span>
              <span className={onboardingStep === 2 ? 'text-[#0EA5E9] font-semibold' : ''}>2. Cue D2</span>
              <span>→</span>
              <span className={onboardingStep === 3 ? 'text-[#D8B56A] font-semibold' : ''}>3. Assist/Magic</span>
              <span>→</span>
              <span className={onboardingStep === 4 ? 'text-pink-400 font-semibold' : ''}>4. Takeover</span>
            </div>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* ================================================================ */}
          {/* COLLAPSIBLE SIDE PANEL (ONLY IN DECKS VIEW, AUTO-HIDDEN IN ARTIST) */}
          {/* ================================================================ */}
          {activeNav === 'decks' && !artistMode && sidePanelOpen && (
            <aside className="w-[310px] shrink-0 border-r border-white/[0.09] bg-[#070B12]/80 backdrop-blur-2xl flex flex-col min-h-0">
              <div className="grid grid-cols-4 gap-1 p-2 border-b border-white/[0.08]">
                {['LIB', 'SET', 'VAULT', 'LOG'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setSideTab(tab)}
                    className={`glass-btn-3d glass-btn-sm py-1 rounded-lg text-[9px] font-display tracking-widest ${sideTab === tab ? 'glass-cat-mixing is-pressed text-white' : 'text-slate-400'}`}
                  >{tab}</button>
                ))}
              </div>

              {/* TAB 1: LIB */}
              {sideTab === 'LIB' && (
                <div className="flex-1 min-h-0 flex flex-col p-2 gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={sideSearch}
                      onChange={(e) => setSideSearch(e.target.value)}
                      placeholder="Filter 122–126 BPM catalog..."
                      className="w-full pl-8 pr-2 py-1.5 rounded-lg bg-black/50 border border-white/10 text-[11px] text-white outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      onClick={() => setHarmonicMatchOnly((h) => !h)}
                      className={`glass-btn-3d glass-btn-sm flex-1 py-1 rounded-lg text-[9px] font-mono ${harmonicMatchOnly ? 'glass-cat-safety is-pressed' : 'text-slate-300'}`}
                    >HARMONIC ({masterKey})</button>
                    <button
                      onClick={() => setLoadLock((l) => !l)}
                      className={`glass-btn-3d glass-btn-sm px-2 py-1 rounded-lg text-[9px] font-mono flex items-center gap-1 ${loadLock ? 'glass-cat-energy is-pressed' : 'text-slate-400'}`}
                    >
                      {loadLock ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />} LOCK
                    </button>
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    {['ALL', 'ECHO', 'DJ Ready', 'Peak Time', 'Unreleased'].map((c) => (
                      <button key={c} onClick={() => setSideCrate(c)} className={`px-2 py-0.5 rounded-full text-[8px] font-mono shrink-0 border ${sideCrate === c ? 'bg-[#0EA5E9]/20 border-[#0EA5E9]/50 text-white' : 'border-white/10 text-slate-400'}`}>
                        {c}
                      </button>
                    ))}
                  </div>
                  <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                    {filteredSideLibrary.map((trk) => (
                      <div key={trk.id} className="p-2 rounded-xl bg-white/[0.03] border border-white/[0.07] hover:border-white/20 transition-colors">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold text-white truncate">{trk.title}</span>
                          <span className="text-[9px] font-mono text-[#0EA5E9] shrink-0">{trk.key}</span>
                        </div>
                        <div className="text-[9px] font-mono text-slate-400 flex items-center justify-between mt-0.5">
                          <span className="truncate">{trk.artist}</span>
                          <span>{trk.bpm} BPM</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1 mt-1.5">
                          <button onClick={() => loadTrackToDeck(1, trk)} className="glass-btn-3d glass-btn-sm glass-cat-mixing py-0.5 rounded text-[8px] font-mono">D1</button>
                          <button onClick={() => loadTrackToDeck(2, trk)} className="glass-btn-3d glass-btn-sm glass-cat-creative py-0.5 rounded text-[8px] font-mono">D2</button>
                          <button onClick={() => audioEngine.triggerCuePreview(trk)} className="glass-btn-3d glass-btn-sm py-0.5 rounded text-[8px] font-mono flex items-center justify-center"><Headphones className="w-2.5 h-2.5" /></button>
                          <button
                            onClick={() => {
                              setSetItems((prev) => [...prev, { uid: `set-${Date.now()}`, trackId: trk.id, locked: false, role: null, status: 'QUEUED' }]);
                              pushLog(`Added ${trk.title} to active setlist`);
                            }}
                            className="glass-btn-3d glass-btn-sm glass-cat-autopilot py-0.5 rounded text-[8px] font-mono"
                          >+SET</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 2: SET */}
              {sideTab === 'SET' && (
                <div className="flex-1 min-h-0 flex flex-col p-2 gap-2">
                  <button
                    onClick={() => {
                      const nextItem = resolvedSet.find((i) => i.track.id !== deck1Track.id && i.track.id !== deck2Track.id) || resolvedSet[2];
                      if (nextItem) loadTrackToDeck(2, nextItem.track);
                    }}
                    className="glass-btn-3d glass-btn-sm glass-cat-mixing w-full py-2 rounded-xl text-[10px] font-display tracking-wider"
                  >LOAD NEXT → DECK 2</button>
                  <div className="flex-1 overflow-y-auto space-y-1.5">
                    {resolvedSet.map((item, idx) => (
                      <div key={item.uid} className="p-2 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-mono text-slate-500">0{idx + 1}</span>
                            {item.locked && <Lock className="w-2.5 h-2.5 text-[#D8B56A]" />}
                            <span className="text-[11px] font-medium text-white truncate">{item.track.title}</span>
                          </div>
                          <div className="text-[9px] font-mono text-slate-400 mt-0.5">{item.track.bpm} BPM · {item.track.key}</div>
                        </div>
                        <span className={`text-[8px] font-mono px-1.5 py-0.5 rounded ${
                          item.track.id === deck1Track.id ? 'bg-emerald-500/20 text-emerald-300' : item.track.id === deck2Track.id ? 'bg-[#D8B56A]/20 text-[#D8B56A]' : 'bg-white/5 text-slate-400'
                        }`}>
                          {item.track.id === deck1Track.id ? 'ON AIR' : item.track.id === deck2Track.id ? 'CUED' : 'NEXT'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 3: VAULT */}
              {sideTab === 'VAULT' && (
                <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                  <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                    <div className="text-[10px] font-display tracking-wider text-[#D8B56A]">WATCH FOLDER · REASON 14</div>
                    <div className="text-[9px] font-mono text-slate-400 break-all">F:\EchoGroove\EchoAI\REASONDONE</div>
                    <button onClick={runReasonWatchSim} className="glass-btn-3d glass-btn-sm glass-cat-safety w-full py-1.5 rounded-lg text-[9px] font-mono">
                      SIMULATE REASON EXPORT (11 STEPS)
                    </button>
                    {watchStepIdx >= 0 && (
                      <div className="text-[9px] font-mono text-emerald-300 bg-black/45 p-2 rounded-lg border border-emerald-500/30">
                        {REASON_WATCH_STEPS[Math.min(watchStepIdx, REASON_WATCH_STEPS.length - 1)]}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="text-[10px] font-display tracking-wider text-[#0EA5E9]">REKORDBOX XML BRIDGE</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button onClick={() => { pushLog('Imported Rekordbox XML cues & playlists'); setStatusBanner('REKORDBOX XML IMPORTED'); }} className="glass-btn-3d glass-btn-sm py-1.5 rounded-lg text-[9px] font-mono">IMPORT XML</button>
                      <button onClick={() => { pushLog('Exported EchoLive Set to Rekordbox.xml'); setStatusBanner('EXPORTED REKORDBOX.XML ✓'); }} className="glass-btn-3d glass-btn-sm glass-cat-autopilot py-1.5 rounded-lg text-[9px] font-mono">EXPORT XML</button>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="text-[10px] font-display tracking-wider text-purple-300">GROOVEHOUSE VAULT STEMS</div>
                    <div className="text-[9px] text-slate-400">42 clean vocal & drum stems synced from Reason 14 projects.</div>
                  </div>
                </div>
              )}

              {/* TAB 4: LOG */}
              {sideTab === 'LOG' && (
                <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                  {activityLog.map((entry, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] text-[10px]">
                      <span className="font-mono text-[#0EA5E9] mr-1.5">{entry.time}</span>
                      <span className="text-slate-300">{entry.msg}</span>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          )}

          {/* ================================================================ */}
          {/* WORKSPACE 1 (DEFAULT START PAGE): 2-DECK PIONEER XDJ-RX CONSOLE  */}
          {/* ================================================================ */}
          {activeNav === 'decks' && !artistMode && (
            <main className="flex-1 min-w-0 flex flex-col gap-2 p-2.5 overflow-y-auto">
              {/* Parallel 3-Band RGB Waveforms */}
              <section className="glass-panel rounded-2xl p-2 shrink-0 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-mono">
                  <div className="flex items-center gap-2">
                    <span className="text-[#38BDF8] font-semibold">D1 · {deck1Track.title.toUpperCase()}</span>
                    <span className="text-slate-500">→</span>
                    <span className="text-[#EC4899] font-semibold">D2 · {deck2Track.title.toUpperCase()}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      {[0, 1, 2, 3].map((b) => (
                        <span key={b} className={`w-3 h-2 rounded-xs ${b === beatPhase ? (clashSimulated ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]' : 'bg-[#0EA5E9] shadow-[0_0_8px_#0ea5e9]') : 'bg-white/10'}`} />
                      ))}
                    </div>
                    <span className="text-white font-bold">{(masterDeck === 1 ? deck1Bpm : deck2Bpm).toFixed(1)} BPM</span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] border ${camelot.ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-amber-500/15 border-amber-500/40 text-amber-300'}`}>
                      {deck1Track.key} → {deck2Track.key} · {camelot.label}
                    </span>
                    <span className="text-slate-300">SET {formatDuration(remainingSetSec)}</span>
                  </div>
                </div>
                <div className="h-[112px] w-full rounded-xl overflow-hidden border border-white/10">
                  <XdjRxParallelScreen track1={deck1Track} track2={deck2Track} pos1={deck1Pos} pos2={deck2Pos} loop1={deck1Loop} loop2={deck2Loop} assistState={assistState} assistProgress={assistProgress} clashSimulated={clashSimulated} />
                </div>
              </section>

              {/* 2-Deck + 2-Channel Mixer */}
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-2 shrink-0">
                <div className="xl:col-span-4">{renderHardwareDeck(1)}</div>

                <div className="xl:col-span-4 glass-panel rounded-2xl p-2.5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-1">
                    <span className="font-display text-xs tracking-widest text-white">XDJ-RX 2-CH MIXER</span>
                    <span className="text-[9px] font-mono text-[#D8B56A] truncate max-w-[180px]">{statusBanner}</span>
                  </div>

                  <div className="grid grid-cols-11 gap-1 items-center">
                    <div className="col-span-4 flex flex-col items-center gap-1">
                      <span className="text-[8px] font-mono text-[#38BDF8]">CH 1</span>
                      <div className="grid grid-cols-2 gap-1">
                        <RotaryKnob label="TRIM" value={ch1.trim} onChange={(v) => setCh1((c) => ({ ...c, trim: v }))} />
                        <RotaryKnob label="HI" value={ch1.hi} onChange={(v) => setCh1((c) => ({ ...c, hi: v }))} />
                        <RotaryKnob label="MID" value={ch1.mid} onChange={(v) => setCh1((c) => ({ ...c, mid: v }))} />
                        <RotaryKnob label="LOW" value={ch1.low} onChange={(v) => setCh1((c) => ({ ...c, low: v }))} />
                      </div>
                      <RotaryKnob label="FILTER" value={ch1.colorFx} bipolar onChange={(v) => setCh1((c) => ({ ...c, colorFx: v }))} />
                      <button onClick={() => setCh1((c) => ({ ...c, cue: !c.cue }))} className={`glass-btn-3d glass-btn-sm px-2.5 py-0.5 rounded text-[8px] font-mono ${ch1.cue ? 'glass-cat-energy is-pressed' : 'text-slate-400'}`}>CUE 1</button>
                    </div>

                    <div className="col-span-3 flex flex-col items-center gap-1">
                      <div className="flex items-center gap-1">
                        <LedVuMeter level={meters.d1} heightClass="h-14" />
                        <LedVuMeter level={meters.mL} heightClass="h-14" />
                        <LedVuMeter level={meters.mR} heightClass="h-14" />
                        <LedVuMeter level={meters.d2} heightClass="h-14" />
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        {[{ id: 1, ch: ch1, tk: takeover1 }, { id: 2, ch: ch2, tk: takeover2 }].map((f) => (
                          <div key={f.id} className="flex flex-col items-center">
                            <div className={`relative h-20 w-6 bg-black/65 rounded-lg border flex items-center justify-center ${f.tk ? 'border-amber-400' : 'border-white/10'}`}>
                              <div className="absolute bottom-1 left-1 right-1 rounded bg-[#D8B56A]/25 border-t-2 border-[#D8B56A] pointer-events-none" style={{ height: `${Math.max(4, f.ch.swFader * 86)}%` }} />
                              <input type="range" min="0" max="1" step="0.01" value={f.ch.hwFader} onChange={(e) => handlePhysicalFader(f.id, parseFloat(e.target.value))} className="w-16 -rotate-90 accent-white cursor-pointer z-10" />
                            </div>
                            <span className="text-[7px] font-mono text-slate-400 mt-0.5">{f.tk ? <span className="text-amber-400">CATCH</span> : `CH${f.id}`}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="col-span-4 flex flex-col items-center gap-1">
                      <span className="text-[8px] font-mono text-[#EC4899]">CH 2</span>
                      <div className="grid grid-cols-2 gap-1">
                        <RotaryKnob label="TRIM" value={ch2.trim} accent="#EC4899" onChange={(v) => setCh2((c) => ({ ...c, trim: v }))} />
                        <RotaryKnob label="HI" value={ch2.hi} accent="#EC4899" onChange={(v) => setCh2((c) => ({ ...c, hi: v }))} />
                        <RotaryKnob label="MID" value={ch2.mid} accent="#EC4899" onChange={(v) => setCh2((c) => ({ ...c, mid: v }))} />
                        <RotaryKnob label="LOW" value={ch2.low} accent="#EC4899" onChange={(v) => setCh2((c) => ({ ...c, low: v }))} />
                      </div>
                      <RotaryKnob label="FILTER" value={ch2.colorFx} bipolar onChange={(v) => setCh2((c) => ({ ...c, colorFx: v }))} />
                      <button onClick={() => setCh2((c) => ({ ...c, cue: !c.cue }))} className={`glass-btn-3d glass-btn-sm px-2.5 py-0.5 rounded text-[8px] font-mono ${ch2.cue ? 'glass-cat-energy is-pressed' : 'text-slate-400'}`}>CUE 2</button>
                    </div>
                  </div>

                  <div className="border-t border-white/[0.08] pt-1.5 flex items-center justify-between gap-2">
                    <button
                      onClick={() => {
                        setCh2((c) => ({ ...c, swFader: 0.65, hwFader: 0.1 }));
                        setTakeover2(true);
                        setAssistState('ABORTED');
                        setOnboardingStep(4);
                        setStatusBanner('SIM XDJ TOUCH · ZERO-JUMP SOFT-TAKEOVER ON CH 2');
                      }}
                      className={`glass-btn-3d glass-btn-sm glass-cat-energy px-2 py-1 rounded-lg text-[8px] font-mono flex items-center gap-1 ${onboardingStep === 3 ? 'state-suggested' : ''}`}
                    ><Hand className="w-3 h-3" /> SIM XDJ TOUCH</button>
                    <div className="flex items-center gap-1">
                      <span className="text-[8px] font-mono text-slate-400">1</span>
                      <input type="range" min="-1" max="1" step="0.02" value={crossfader} onChange={(e) => setCrossfader(parseFloat(e.target.value))} className="w-20 accent-[#D8B56A] cursor-pointer h-1.5" />
                      <span className="text-[8px] font-mono text-slate-400">2</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setMasterMuted(!masterMuted)} className="text-slate-300">
                        {masterMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-[#0EA5E9]" />}
                      </button>
                      <input type="range" min="0" max="1" step="0.01" value={masterVol} onChange={(e) => setMasterVol(parseFloat(e.target.value))} className="w-12 accent-[#0EA5E9] cursor-pointer h-1" />
                    </div>
                  </div>
                </div>

                <div className="xl:col-span-4">{renderHardwareDeck(2)}</div>
              </section>

              {/* Integrated CHEAT DECK */}
              <section className="glass-panel rounded-2xl p-2.5 shrink-0">{renderCheatDeck(true)}</section>
            </main>
          )}

          {/* ================================================================ */}
          {/* ARTIST MODE OVERLAY (STAGE PERFORMANCE VIEW)                     */}
          {/* ================================================================ */}
          {artistMode && (
            <main className="flex-1 min-w-0 flex flex-col gap-3 p-4 overflow-y-auto">
              <div className="grid grid-cols-12 gap-3 shrink-0">
                <div className="col-span-12 md:col-span-5 glass-panel rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono text-[#38BDF8]">DECK 1 · NOW PLAYING</span>
                    <div className="font-display text-2xl text-white mt-0.5">{deck1Track.title}</div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5">{deck1Bpm.toFixed(1)} BPM · {deck1Track.key} · LEFT {formatDuration(deck1RemainSec)}</div>
                  </div>
                  <button onClick={() => toggleDeckPlay(1)} className={`glass-btn-3d w-14 h-14 rounded-2xl flex items-center justify-center ${deck1Playing ? 'glass-cat-safety is-pressed' : 'glass-cat-autopilot'}`}>
                    {deck1Playing ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
                  </button>
                </div>
                <div className="col-span-12 md:col-span-4 glass-panel rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono text-[#D8B56A]">DECK 2 · UP NEXT</span>
                    <div className="font-display text-xl text-white mt-0.5">{deck2Track.title}</div>
                    <div className="text-xs font-mono text-emerald-300 mt-0.5">{deck2Track.key} · {camelot.label}</div>
                  </div>
                  <button onClick={() => setNextBestOpen(true)} className="glass-btn-3d glass-btn-sm glass-cat-mixing px-3 py-2 rounded-xl text-[10px] font-mono">NEXT BEST</button>
                </div>
                <div className="col-span-12 md:col-span-3 glass-panel rounded-2xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>SET REMAINING</span>
                    <span className="text-white font-bold">{formatDuration(remainingSetSec)}</span>
                  </div>
                  <div className="font-display text-lg text-[#D8B56A]">ENERGY TRAJECTORY ↑</div>
                  <div className="text-[10px] font-mono text-slate-400">{venue.toUpperCase()} · CROWD {crowdScore}%</div>
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-4 shrink-0">{renderCheatDeck(false)}</div>
            </main>
          )}

          {/* ================================================================ */}
          {/* WORKSPACE 2: LIBRARY (VIRTUAL FOLDERS + TRACK DNA + DUPLICATES)  */}
          {/* ================================================================ */}
          {activeNav === 'library' && !artistMode && (
            <main className="flex-1 min-w-0 grid grid-cols-12 gap-3 p-3 overflow-hidden">
              {/* Left Virtual Tree */}
              <aside className="col-span-12 lg:col-span-3 glass-panel rounded-2xl p-3 flex flex-col gap-2 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xs tracking-widest text-white">VIRTUAL LIBRARY</h2>
                  <button onClick={() => setShowDuplicates((d) => !d)} className={`glass-btn-3d glass-btn-sm px-2 py-0.5 rounded text-[9px] font-mono ${showDuplicates ? 'glass-cat-energy is-pressed' : 'text-slate-300'}`}>
                    HEALTH
                  </button>
                </div>
                {[
                  { group: 'INBOX', items: ['New From Reason', 'Needs Review'] },
                  { group: 'MY LIBRARY', items: ['All Tracks', 'My Productions', 'Unreleased'] },
                  { group: 'SMART COLLECTIONS', items: ['Dark Deep House', 'Soulful House', 'Tech House', '122–126 BPM'] },
                  { group: 'DJ READY', items: ['DJ Ready', 'Best Openers', 'Peak Time', 'Best Closers'] }
                ].map((sec) => (
                  <div key={sec.group} className="space-y-1">
                    <div className="text-[9px] font-mono text-slate-500 px-1">{sec.group}</div>
                    {sec.items.map((folder) => (
                      <button
                        key={folder}
                        onClick={() => { setShowDuplicates(false); setSelectedFolder(folder); }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 ${selectedFolder === folder && !showDuplicates ? 'bg-[#0EA5E9]/20 text-white border border-[#0EA5E9]/40' : 'text-slate-300 hover:bg-white/[0.04]'}`}
                      >
                        <Folder className="w-3.5 h-3.5 text-[#D8B56A]" /> {folder}
                      </button>
                    ))}
                  </div>
                ))}
              </aside>

              {/* Center Track Table OR Duplicate Health */}
              <section className="col-span-12 lg:col-span-5 glass-panel rounded-2xl p-3 flex flex-col min-h-0">
                {showDuplicates ? (
                  <div className="space-y-3 overflow-y-auto">
                    <h2 className="font-display text-sm tracking-widest text-white">LIBRARY HEALTH & DUPLICATE DETECTOR</h2>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: 'TOTAL INDEXED', val: '4,821 tracks', c: 'text-white' },
                        { label: 'POSSIBLE DUPLICATES', val: '247 candidates', c: 'text-amber-300' },
                        { label: 'NEWER MASTERS', val: '124 detected', c: 'text-[#0EA5E9]' },
                        { label: 'RECOVERABLE', val: '16.4 GB', c: 'text-emerald-300' }
                      ].map((m) => (
                        <div key={m.label} className="p-2.5 rounded-xl bg-black/40 border border-white/10">
                          <div className="text-[9px] font-mono text-slate-400">{m.label}</div>
                          <div className={`font-display text-base ${m.c}`}>{m.val}</div>
                        </div>
                      ))}
                    </div>
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                      Zero-copy guarantee: EchoLive never deletes original WAV files automatically. Compare audio fingerprints safely before archiving.
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="font-display text-xs tracking-widest text-white">{selectedFolder.toUpperCase()}</h2>
                      <span className="text-[10px] font-mono text-slate-400">{library.length} tracks · Zero-Copy Index</span>
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1.5">
                      {library.map((trk) => (
                        <div
                          key={trk.id}
                          onClick={() => setSelectedDnaId(trk.id)}
                          className={`p-2.5 rounded-xl border cursor-pointer flex items-center justify-between gap-2 ${selectedDnaId === trk.id ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50' : 'bg-white/[0.03] border-white/[0.07] hover:border-white/20'}`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{trk.title}</div>
                            <div className="text-[10px] font-mono text-slate-400">{trk.artist} · {trk.bpm} BPM · <span className="text-[#0EA5E9]">{trk.key}</span> · {trk.version}</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={(e) => { e.stopPropagation(); loadTrackToDeck(1, trk); returnToDecks(); }} className="glass-btn-3d glass-btn-sm glass-cat-mixing px-2 py-1 rounded text-[9px] font-mono">D1</button>
                            <button onClick={(e) => { e.stopPropagation(); loadTrackToDeck(2, trk); returnToDecks(); }} className="glass-btn-3d glass-btn-sm glass-cat-creative px-2 py-1 rounded text-[9px] font-mono">D2</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>

              {/* Right TRACK DNA Inspector */}
              <aside className="col-span-12 lg:col-span-4 glass-panel rounded-2xl p-3.5 flex flex-col gap-3 overflow-y-auto">
                <div>
                  <span className="text-[9px] font-mono text-[#D8B56A]">TRACK DNA · {selectedDnaTrack.version}</span>
                  <h3 className="font-display text-lg text-white leading-tight">{selectedDnaTrack.title}</h3>
                  <div className="text-xs text-slate-400">{selectedDnaTrack.artist} · {selectedDnaTrack.genre} · {selectedDnaTrack.bpm} BPM · {selectedDnaTrack.key}</div>
                </div>

                {/* 6 Core DNA Meters */}
                <div className="space-y-1.5">
                  {[
                    { label: 'Groove', val: selectedDnaTrack.groove, color: '#A855F7' },
                    { label: 'Bass', val: selectedDnaTrack.bassIntensity, color: '#0EA5E9' },
                    { label: 'Energy', val: selectedDnaTrack.energy, color: '#F97316' },
                    { label: 'Darkness', val: selectedDnaTrack.darkness, color: '#6366F1' },
                    { label: 'Vocals', val: selectedDnaTrack.vocalIntensity, color: '#EC4899' },
                    { label: 'Melody', val: selectedDnaTrack.melodicIntensity, color: '#10B981' }
                  ].map((m) => (
                    <div key={m.label} className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="w-16 text-slate-400">{m.label}</span>
                      <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${m.val * 10}%`, backgroundColor: m.color }} />
                      </div>
                      <span className="w-8 text-right text-white">{m.val.toFixed(1)}</span>
                    </div>
                  ))}
                </div>

                {/* Version Tree */}
                <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-1">
                  <div className="text-[9px] font-mono text-slate-400">VERSION TREE (REASON 14 / VAULT)</div>
                  <div className="flex flex-wrap gap-1">
                    {selectedDnaTrack.versions.map((v) => (
                      <span key={v} className={`text-[9px] font-mono px-2 py-0.5 rounded-full border ${v.includes('Current') ? 'bg-[#D8B56A]/20 border-[#D8B56A]/50 text-[#D8B56A]' : 'border-white/10 text-slate-400'}`}>{v}</span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 mt-auto">
                  <button onClick={() => { setActiveNav('autoset'); setStatusBanner(`BUILDING SET AROUND ${selectedDnaTrack.title.toUpperCase()}`); }} className="glass-btn-3d glass-btn-sm glass-cat-autopilot py-2 rounded-xl text-[9px] font-display tracking-wider">BUILD SET AROUND</button>
                  <button onClick={() => { loadTrackToDeck(1, selectedDnaTrack); returnToDecks(); }} className="glass-btn-3d glass-btn-sm glass-cat-mixing py-2 rounded-xl text-[9px] font-display tracking-wider">LOAD TO DECK 1</button>
                </div>
              </aside>
            </main>
          )}

          {/* ================================================================ */}
          {/* WORKSPACE 3: AUTOSET (5 PROPOSALS + CUSTOM + PROMPT + LOCK)      */}
          {/* ================================================================ */}
          {activeNav === 'autoset' && !artistMode && (
            <main className="flex-1 min-w-0 grid grid-cols-12 gap-3 p-3 overflow-y-auto">
              <section className="col-span-12 lg:col-span-5 glass-panel rounded-2xl p-4 flex flex-col gap-3">
                <h2 className="font-display text-sm tracking-widest text-white">AUTOSET GENERATOR</h2>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-slate-400">PROMPT TO SET (NATURAL LANGUAGE)</label>
                  <textarea value={autoSetPrompt} onChange={(e) => setAutoSetPrompt(e.target.value)} rows={3} className="w-full p-2.5 rounded-xl bg-black/50 border border-white/10 text-xs text-white outline-none" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-mono">
                    <span className="text-slate-400">ECHO GROOVE PRODUCTIONS</span>
                    <span className="text-[#D8B56A]">{autoSetEchoPct}%</span>
                  </div>
                  <input type="range" min="0" max="100" step="5" value={autoSetEchoPct} onChange={(e) => setAutoSetEchoPct(Number(e.target.value))} className="w-full accent-[#D8B56A]" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {['The Safe Choice', 'The Journey', 'The Unexpected', 'The Peak', 'The Signature'].map((prop, idx) => (
                    <button
                      key={prop}
                      onClick={() => setAutoSetProposalIdx(idx)}
                      className={`glass-btn-3d glass-btn-sm p-2.5 rounded-xl text-left ${autoSetProposalIdx === idx ? 'glass-cat-autopilot is-pressed' : ''}`}
                    >
                      <div className="font-display text-xs text-white">{prop}</div>
                      <div className="text-[9px] font-mono text-slate-400">60–90m · Harmonic Lock</div>
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setSetItems((prev) => prev.map((item) => (item.locked ? item : { ...item, trackId: library[Math.floor(Math.random() * library.length)].id })));
                    setStatusBanner('REGENERATED UNLOCKED TRACKS · LOCKED ANCHORS PRESERVED');
                  }}
                  className="glass-btn-3d glass-cat-mixing py-2.5 rounded-xl font-display text-xs tracking-widest mt-auto"
                >✦ REGENERATE UNLOCKED</button>
              </section>

              <section className="col-span-12 lg:col-span-7 glass-panel rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm tracking-widest text-white">LOCK & REGENERATE SETLIST</h2>
                  <div className="flex gap-2">
                    <button onClick={() => setActiveNav('prepare')} className="glass-btn-3d glass-btn-sm glass-cat-energy px-3 py-1.5 rounded-xl text-[10px] font-mono">OPEN IN PREPARE</button>
                    <button onClick={() => { loadTrackToDeck(1, resolvedSet[0].track); loadTrackToDeck(2, resolvedSet[1].track); returnToDecks(); }} className="glass-btn-3d glass-btn-sm glass-cat-safety px-3 py-1.5 rounded-xl text-[10px] font-display tracking-wider">SEND TO DECKS</button>
                  </div>
                </div>
                <div className="space-y-2">
                  {resolvedSet.map((item, idx) => (
                    <div key={item.uid} className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-slate-500">0{idx + 1}</span>
                        <button onClick={() => setSetItems((prev) => prev.map((s) => (s.uid === item.uid ? { ...s, locked: !s.locked } : s)))} className={item.locked ? 'text-[#D8B56A]' : 'text-slate-500'}>
                          {item.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <div>
                          <div className="text-xs font-semibold text-white">{item.track.title}</div>
                          <div className="text-[10px] font-mono text-slate-400">{item.track.bpm} BPM · {item.track.key} · Energy {item.track.energy}/10</div>
                        </div>
                      </div>
                      {item.role && <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-[#D8B56A]/15 text-[#D8B56A]">{item.role}</span>}
                    </div>
                  ))}
                </div>
              </section>
            </main>
          )}

          {/* ================================================================ */}
          {/* WORKSPACE 4: PREPARE (BACKUP A/B/C + SHOW READY 14-POINT CHECK)  */}
          {/* ================================================================ */}
          {activeNav === 'prepare' && !artistMode && (
            <main className="flex-1 min-w-0 grid grid-cols-12 gap-3 p-3 overflow-y-auto">
              <section className="col-span-12 lg:col-span-7 glass-panel rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-sm tracking-widest text-white">ECHO GROOVE — ROOFTOP SESSION OSLO</h2>
                    <div className="text-[10px] font-mono text-slate-400">22:00–00:00 · 120 MIN · PIONEER XDJ-RX · BACKUP SET A/B/C ARMED</div>
                  </div>
                  <button onClick={returnToDecks} className="glass-btn-3d glass-btn-sm glass-cat-safety px-3.5 py-1.5 rounded-xl text-[10px] font-display tracking-wider">LAUNCH TO DECKS</button>
                </div>
                <div className="space-y-2">
                  {resolvedSet.map((item, idx) => (
                    <div key={item.uid} className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white">0{idx + 1} · {item.track.title} ({item.track.bpm} BPM · {item.track.key})</span>
                        <button onClick={() => audioEngine.triggerCuePreview(item.track)} className="glass-btn-3d glass-btn-sm glass-cat-mixing px-2.5 py-0.5 rounded text-[9px] font-mono">AUDITION</button>
                      </div>
                      <div className="flex items-center gap-1.5 text-[9px] font-mono text-slate-400">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300">ALT A: Same Vibe</span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300">ALT B: More Energy</span>
                        <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300">ALT C: New Direction</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="col-span-12 lg:col-span-5 glass-panel rounded-2xl p-4 flex flex-col gap-2.5">
                <h2 className="font-display text-sm tracking-widest text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> SHOW READY PREFLIGHT (14 CHECKS)
                </h2>
                <div className="space-y-1.5 flex-1 overflow-y-auto">
                  {preflightChecks.map((chk) => (
                    <div key={chk.id} className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/[0.08] flex items-center justify-between text-[11px]">
                      <span className="text-slate-200">{chk.label}</span>
                      {chk.ok ? (
                        <span className="text-emerald-400 font-mono text-[10px]">● PASS</span>
                      ) : (
                        <button
                          onClick={() => setPreflightChecks((prev) => prev.map((c) => (c.id === chk.id ? { ...c, ok: true } : c)))}
                          className="glass-btn-3d glass-btn-sm glass-cat-energy px-2 py-0.5 rounded text-[9px] font-mono"
                        >{chk.action}</button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </main>
          )}

          {/* ================================================================ */}
          {/* WORKSPACE 5: INTELLIGENCE (SVG CONNECTIONS MAP + SESSION REPORT) */}
          {/* ================================================================ */}
          {activeNav === 'intelligence' && !artistMode && (
            <main className="flex-1 min-w-0 grid grid-cols-12 gap-3 p-3 overflow-y-auto">
              <section className="col-span-12 lg:col-span-7 glass-panel rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm tracking-widest text-white">MUSICAL CONNECTIONS MAP</h2>
                  <span className="text-[10px] font-mono text-[#D8B56A]">Click any node to inspect approved transitions</span>
                </div>
                <svg viewBox="0 0 600 260" className="w-full h-64 bg-black/45 rounded-xl border border-white/10">
                  <line x1="110" y1="130" x2="290" y2="65" stroke="#0EA5E9" strokeWidth="2.5" strokeDasharray="4 3" />
                  <line x1="110" y1="130" x2="290" y2="195" stroke="#10B981" strokeWidth="2.5" />
                  <line x1="290" y1="65" x2="490" y2="130" stroke="#F97316" strokeWidth="2.5" />
                  <line x1="290" y1="195" x2="490" y2="130" stroke="#EC4899" strokeWidth="2.5" />
                  {[
                    { id: 'trk-midnight-groove', label: 'Midnight Groove', x: 110, y: 130, c: '#0EA5E9' },
                    { id: 'trk-dangerous-swagger', label: 'Dangerous Swagger', x: 290, y: 65, c: '#D8B56A' },
                    { id: 'trk-feel-good', label: 'Feel Good', x: 290, y: 195, c: '#10B981' },
                    { id: 'trk-sound-of-echo', label: 'Sound of the Echo', x: 490, y: 130, c: '#EC4899' }
                  ].map((n) => (
                    <g key={n.id} onClick={() => setSelectedMapNode(n.id)} className="cursor-pointer">
                      <circle cx={n.x} cy={n.y} r={selectedMapNode === n.id ? 26 : 20} fill="#090D14" stroke={n.c} strokeWidth="3" />
                      <text x={n.x} y={n.y + 38} textAnchor="middle" fill="#E2E8F0" fontSize="11" fontFamily="JetBrains Mono">{n.label}</text>
                    </g>
                  ))}
                </svg>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-slate-300 flex items-center justify-between">
                  <span>Ecosystem Pipeline: <strong className="text-white">Reason 14 → ECHO MIX AI → Groovehouse Vault → EchoLive</strong></span>
                  <button onClick={runReasonWatchSim} className="glass-btn-3d glass-btn-sm glass-cat-safety px-3 py-1 rounded-lg text-[10px] font-mono">TEST WATCH FOLDER</button>
                </div>
              </section>

              <section className="col-span-12 lg:col-span-5 glass-panel rounded-2xl p-4 flex flex-col gap-3">
                <h2 className="font-display text-sm tracking-widest text-white">LAST SESSION PERFORMANCE REPORT</h2>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { k: 'PLAYTIME', v: '02:04:18' },
                    { k: 'TRACKS PLAYED', v: '29' },
                    { k: 'ASSISTED / MANUAL', v: '17 / 11' },
                    { k: 'BUY TIME / SHOWTIME', v: '4 / 2' },
                    { k: 'PEAK ENERGY', v: '9.4 / 10' },
                    { k: 'AUDIO DROPOUTS', v: '0' }
                  ].map((s) => (
                    <div key={s.k} className="p-2.5 rounded-xl bg-black/45 border border-white/10">
                      <div className="text-[9px] font-mono text-slate-400">{s.k}</div>
                      <div className="font-display text-base text-white">{s.v}</div>
                    </div>
                  ))}
                </div>
              </section>
            </main>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* GLOBAL MODALS: Ctrl+K SMART SEARCH, ALL 36 MATRIX, SHOWTIME, NEXT    */}
      {/* ==================================================================== */}
      {searchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-start justify-center pt-16 p-4">
          <div className="glass-panel rounded-3xl p-5 max-w-2xl w-full space-y-3">
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <Search className="w-4 h-4 text-[#0EA5E9]" />
              <input
                autoFocus
                type="text"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search 124 BPM, 8A, or 'Dark deep house with punchy bass'..."
                className="flex-1 bg-transparent text-sm text-white outline-none"
              />
              <button onClick={() => setSearchModalOpen(false)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['124 BPM', '8A', 'Dark Deep House', 'Soulful', 'Unreleased'].map((chip) => (
                <button key={chip} onClick={() => setGlobalSearchQuery(chip)} className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/15 text-[10px] font-mono text-slate-200">{chip}</button>
              ))}
            </div>
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {library
                .filter((t) => !globalSearchQuery || `${t.title} ${t.artist} ${t.bpm} ${t.key} ${t.genre} ${t.moods.join(' ')} ${t.unreleased ? 'unreleased' : ''}`.toLowerCase().includes(globalSearchQuery.toLowerCase()))
                .map((trk) => (
                  <div key={trk.id} className="p-2.5 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-white">{trk.title}</div>
                      <div className="text-[10px] font-mono text-slate-400">{trk.artist} · {trk.bpm} BPM · {trk.key} · {trk.genre}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button onClick={() => audioEngine.triggerCuePreview(trk)} className="glass-btn-3d glass-btn-sm px-2 py-1 rounded text-[9px] font-mono">CUE</button>
                      <button onClick={() => { loadTrackToDeck(1, trk); setSearchModalOpen(false); returnToDecks(); }} className="glass-btn-3d glass-btn-sm glass-cat-mixing px-2 py-1 rounded text-[9px] font-mono">D1</button>
                      <button onClick={() => { loadTrackToDeck(2, trk); setSearchModalOpen(false); returnToDecks(); }} className="glass-btn-3d glass-btn-sm glass-cat-creative px-2 py-1 rounded text-[9px] font-mono">D2</button>
                      <button onClick={() => { setSelectedDnaId(trk.id); setActiveNav('library'); setSearchModalOpen(false); }} className="glass-btn-3d glass-btn-sm glass-cat-autopilot px-2 py-1 rounded text-[9px] font-mono">DNA</button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {matrixOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex justify-end">
          <div className="w-full max-w-4xl h-full bg-[#070B12]/95 border-l border-white/10 p-5 flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <h3 className="font-display text-lg tracking-widest text-white">ALL 36 PERFORMANCE INTELLIGENCE MATRIX</h3>
                <p className="text-xs text-slate-400">Click any function to fire live on the 2-Deck Pioneer XDJ-RX engine</p>
              </div>
              <button onClick={() => setMatrixOpen(false)} className="glass-btn-3d glass-btn-sm p-2 rounded-xl"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pr-1">
              {ALL_36_FUNCTIONS.map((fn) => (
                <button key={fn.num} onClick={() => { triggerCheat(fn.id); setMatrixOpen(false); }} className={`glass-btn-3d ${CATEGORY_CLASS[fn.cat]} text-left p-3 rounded-xl flex flex-col justify-between gap-1`}>
                  <div className="flex items-center justify-between text-[9px] font-mono opacity-85">
                    <span>{fn.num} · {fn.cat}</span>
                    <span className="px-1.5 py-0.5 rounded bg-black/35">{fn.midi}</span>
                  </div>
                  <div className="font-display text-sm tracking-wider text-white">{fn.name}</div>
                  <div className="text-[10px] text-slate-300/85 leading-snug">{fn.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showtimePickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-3xl p-6 max-w-md w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg tracking-wider text-white">SHOWTIME HANDS FREE</h3>
              <button onClick={() => setShowtimePickerOpen(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {[{ label: '30 SEC', sec: 30 }, { label: '1 MIN', sec: 60 }, { label: '3 MIN', sec: 180 }, { label: '5 MIN', sec: 300 }].map((opt) => (
                <button key={opt.label} onClick={() => { unlockAudio(); setShowtimeTotal(opt.sec); setShowtimeSec(opt.sec); setShowtimePickerOpen(false); }} className="glass-btn-3d glass-cat-show py-3 rounded-xl font-display text-sm tracking-wider">
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {nextBestOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-3xl p-6 max-w-2xl w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg tracking-wider text-white">NEXT BEST FOR DECK 2</h3>
              <button onClick={() => setNextBestOpen(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { badge: 'SAFE', cls: 'glass-cat-safety', track: library[2], note: 'Preserve deep soulful groove' },
                { badge: 'LIFT', cls: 'glass-cat-energy', track: library[3], note: 'Raise energy +1' },
                { badge: 'WILD', cls: 'glass-cat-creative', track: library[6], note: 'Peak surprise twist' }
              ].map((rec) => (
                <div key={rec.badge} className="glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white">{rec.badge}</span>
                    <div className="font-display text-base text-white mt-2">{rec.track.title}</div>
                    <div className="text-[10px] font-mono text-[#0EA5E9]">{rec.track.bpm} BPM · {rec.track.key}</div>
                    <p className="text-[11px] text-slate-400 mt-1">{rec.note}</p>
                  </div>
                  <button onClick={() => { loadTrackToDeck(2, rec.track); setNextBestOpen(false); }} className={`glass-btn-3d glass-btn-sm ${rec.cls} w-full py-2 rounded-xl text-[10px] font-display tracking-wider`}>
                    LOAD DECK 2
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {settingsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-3xl p-6 max-w-lg w-full space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base tracking-widest text-white">HARDWARE & LOCAL STORAGE</h3>
              <button onClick={() => setSettingsModalOpen(false)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2 text-xs font-mono text-slate-300">
              <div className="p-2.5 rounded-xl bg-black/45 border border-white/10">Hardware: <span className="text-emerald-400">Pioneer XDJ-RX (USB MIDI + 48kHz Audio)</span></div>
              <div className="p-2.5 rounded-xl bg-black/45 border border-white/10">App Root: <span className="text-[#0EA5E9]">F:\prosjekter_MAIN\EchoLive\</span></div>
              <div className="p-2.5 rounded-xl bg-black/45 border border-white/10">Data Vault: <span className="text-[#D8B56A]">F:\EchoLive_Data\</span></div>
              <div className="p-2.5 rounded-xl bg-black/45 border border-white/10">Watch Folder: <span className="text-purple-300">F:\EchoGroove\EchoAI\REASONDONE\</span></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}