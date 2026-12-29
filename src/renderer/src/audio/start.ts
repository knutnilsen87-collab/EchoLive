import { errText, useStore } from '../store/store';
import { engine } from './engine';

let started: Promise<void> | null = null;

/** Opens the audio output with the saved devices. Safe to call often: the devices are set up once. */
export function startAudio(): Promise<void> {
  if (started && engine.ready) return started;
  started = (async () => {
    const first = !engine.ctx;
    await engine.init();
    if (!first) return;
    const { settings: s, toast } = useStore.getState();
    if (s?.masterSinkId) await engine.setSink(s.masterSinkId).catch(() => toast('warning', 'Saved output device is not available. Using the system default.'));
    if (s && s.cueMode !== 'off') {
      await engine.configureCue(s.cueMode, s.cueSinkId);
      if (engine.cueError) toast('warning', `Headphone cue: ${engine.cueError}`);
    }
  })();
  started.catch(() => (started = null));
  return started;
}

/** Audio comes on with the first click or key press anywhere, so the first PLAY always makes sound. */
export function startAudioOnFirstTouch(): () => void {
  const off = () => {
    window.removeEventListener('pointerdown', go, true);
    window.removeEventListener('keydown', go, true);
  };
  const go = (e: Event) => {
    off();
    if ((e.target as HTMLElement | null)?.closest?.('[data-testid="enable-audio"]')) return; // that button does the same and says so
    startAudio().catch((err) => useStore.getState().toast('error', `Audio could not start: ${errText(err)}`));
  };
  window.addEventListener('pointerdown', go, true);
  window.addEventListener('keydown', go, true);
  return off;
}
