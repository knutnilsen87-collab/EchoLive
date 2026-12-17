import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { API_METHODS, type EchoLiveApi, type MainEvent, type PreloadBridge } from '../shared/api';

// Restricted bridge: only the fixed list of API methods and four event names are reachable.
const api = Object.fromEntries(API_METHODS.map((m) => [m, (...args: unknown[]) => ipcRenderer.invoke(`echolive:${m}`, ...args)])) as unknown as EchoLiveApi;

const EVENTS: MainEvent[] = ['scan-progress', 'analysis-progress', 'library-changed', 'window-state'];

const bridge: PreloadBridge = {
  api,
  on(event, cb) {
    if (!EVENTS.includes(event)) throw new Error(`Unknown event ${event}`);
    const listener = (_e: unknown, payload: unknown) => cb(payload);
    ipcRenderer.on(`echolive-event:${event}`, listener);
    return () => ipcRenderer.removeListener(`echolive-event:${event}`, listener);
  },
  pathsForFiles(files) {
    return files.map((f) => webUtils.getPathForFile(f)).filter(Boolean);
  }
};

contextBridge.exposeInMainWorld('echolive', bridge);
