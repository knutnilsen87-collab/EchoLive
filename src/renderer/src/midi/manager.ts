// Web MIDI backend (listen-only). EchoLive never sends MIDI to the controller and never requests SysEx.
//
// - One message handler per input port: assigned through the `onmidimessage` property, so reconnecting
//   or refreshing can never stack duplicate listeners.
// - Device hot-plug: MIDIAccess.onstatechange re-enumerates ports and re-attaches inputs.
// - Monitor: bounded ring buffer; UI subscribers are notified at most every 100 ms, so a spinning jog
//   wheel or a moving fader cannot flood React with renders.

import { parseMidi, type ParsedMidi } from '@core/midi/parse';
import { RingBuffer } from '@core/midi/ring';
import { api } from '../store/store';

export type MidiConnState = 'idle' | 'requesting' | 'connected' | 'denied' | 'unsupported' | 'error';

export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
  kind: 'input' | 'output';
  state: 'connected' | 'disconnected';
  connection: string;
  isController: boolean;
  listening: boolean;
}

export interface MonitorEntry {
  seq: number;
  t: number; // epoch ms
  device: string;
  portId: string;
  msg: ParsedMidi;
  mapped: string | null;
}

export interface MidiDiagnostic {
  t: string;
  trigger: 'user' | 'auto' | 'reconnect';
  secureContext: boolean;
  apiAvailable: boolean;
  userActivation: boolean | null;
  protocol: string;
  result: 'granted' | 'error';
  errorName?: string;
  errorMessage?: string;
  inputs?: number;
  outputs?: number;
}

/** A handler returns the label of the action it performed (for the monitor), or null. */
export type MidiHandler = (msg: ParsedMidi, port: MidiPortInfo) => string | null;

const CONTROLLER_RE = /XDJ-RX(?!\d)/i;

export class MidiManager {
  /** Active MIDI backend. A native fallback would report itself here behind the same interface. */
  readonly backend = 'web-midi' as const;
  state: MidiConnState = 'idle';
  error: { name: string; message: string } | null = null;
  ports: MidiPortInfo[] = [];
  lastDiagnostic: MidiDiagnostic | null = null;
  deviceEvents = new RingBuffer<{ t: number; text: string }>(50);
  monitor = new RingBuffer<MonitorEntry>(2000);
  monitorPaused = false;
  /** Listen to every input, not only the controller (virtual ports can be very chatty). */
  listenAll = false;
  /** System real-time bytes (clock etc.) are counted, not stored. */
  realtimeDropped = 0;
  messageCount = 0;
  learnSink: ((msg: ParsedMidi, port: MidiPortInfo) => void) | null = null;

  private access: MIDIAccess | null = null;
  private attached = new Map<string, MIDIInput>();
  private handler: MidiHandler | null = null;
  private seq = 0;
  private listeners = new Set<() => void>();
  private notifyTimer: number | null = null;
  version = 0;

  setHandler(h: MidiHandler | null): void {
    this.handler = h;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(immediate = false): void {
    if (immediate) {
      if (this.notifyTimer !== null) window.clearTimeout(this.notifyTimer);
      this.notifyTimer = null;
      this.version++;
      for (const l of this.listeners) l();
      return;
    }
    if (this.notifyTimer !== null) return;
    this.notifyTimer = window.setTimeout(() => {
      this.notifyTimer = null;
      this.version++;
      for (const l of this.listeners) l();
    }, 100);
  }

  get controllerInputs(): MidiPortInfo[] {
    return this.ports.filter((p) => p.kind === 'input' && p.isController && p.state === 'connected');
  }

  get connected(): boolean {
    return this.state === 'connected';
  }

  /** Requests Web MIDI access (sysex: false), enumerates ports and starts listening. */
  async connect(trigger: MidiDiagnostic['trigger'] = 'user'): Promise<boolean> {
    if (this.state === 'requesting') return false;
    const diag: MidiDiagnostic = {
      t: new Date().toISOString(),
      trigger,
      secureContext: window.isSecureContext,
      apiAvailable: typeof navigator.requestMIDIAccess === 'function',
      userActivation: (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive ?? null,
      protocol: location.protocol,
      result: 'error'
    };
    if (!diag.apiAvailable) {
      this.state = 'unsupported';
      this.error = { name: 'NotSupportedError', message: 'Web MIDI API is not available in this renderer.' };
      this.finishDiag(diag);
      return false;
    }
    this.detachAll();
    this.state = 'requesting';
    this.error = null;
    this.notify(true);
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.access = access;
      access.onstatechange = (e) => this.onStateChange(e as MIDIConnectionEvent);
      this.state = 'connected';
      this.refresh();
      diag.result = 'granted';
      diag.inputs = access.inputs.size;
      diag.outputs = access.outputs.size;
      this.finishDiag(diag);
      return true;
    } catch (e) {
      const err = e as DOMException;
      this.access = null;
      this.error = { name: err?.name ?? 'Error', message: err?.message ?? String(e) };
      this.state = err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'denied' : 'error';
      diag.errorName = this.error.name;
      diag.errorMessage = this.error.message;
      this.finishDiag(diag);
      return false;
    }
  }

  private finishDiag(d: MidiDiagnostic): void {
    this.lastDiagnostic = d;
    void api.reportMidiDiagnostic({ phase: 'midi-request', ...d }).catch(() => undefined);
    this.notify(true);
  }

  /** Re-enumerates ports and (re)attaches inputs. Safe to call any time. */
  refresh(): void {
    const a = this.access;
    if (!a) {
      this.ports = [];
      this.notify(true);
      return;
    }
    const ports: MidiPortInfo[] = [];
    a.inputs.forEach((p) => ports.push(this.info(p, 'input')));
    a.outputs.forEach((p) => ports.push(this.info(p, 'output')));
    // Attach / detach inputs.
    const want = new Set<string>();
    a.inputs.forEach((input) => {
      const isController = CONTROLLER_RE.test(input.name ?? '');
      if (input.state === 'connected' && (isController || this.listenAll)) {
        want.add(input.id);
        if (this.attached.get(input.id) !== input || !input.onmidimessage) this.attach(input);
      }
    });
    for (const [id, input] of this.attached) {
      if (!want.has(id)) {
        input.onmidimessage = null;
        this.attached.delete(id);
      }
    }
    this.ports = ports.map((p) => ({ ...p, listening: this.attached.has(p.id) }));
    this.notify(true);
  }

  private info(p: MIDIPort, kind: 'input' | 'output'): MidiPortInfo {
    return {
      id: p.id,
      name: p.name ?? '(unnamed)',
      manufacturer: p.manufacturer ?? '',
      kind,
      state: p.state === 'connected' ? 'connected' : 'disconnected',
      connection: p.connection,
      isController: CONTROLLER_RE.test(p.name ?? ''),
      listening: false
    };
  }

  private attach(input: MIDIInput): void {
    const portName = input.name ?? '(unnamed)';
    input.onmidimessage = (ev: MIDIMessageEvent) => {
      const data = ev.data;
      if (!data || !data.length) return;
      if (data[0] >= 0xf8) {
        this.realtimeDropped++;
        return;
      }
      const msg = parseMidi(data);
      const port = this.ports.find((p) => p.id === input.id) ?? { ...this.info(input, 'input'), listening: true };
      this.messageCount++;
      let mapped: string | null = null;
      if (this.learnSink) this.learnSink(msg, port);
      else if (this.handler) {
        try {
          mapped = this.handler(msg, port);
        } catch (e) {
          mapped = `error: ${(e as Error).message}`;
        }
      }
      if (!this.monitorPaused) this.monitor.push({ seq: ++this.seq, t: performance.timeOrigin + ev.timeStamp, device: portName, portId: input.id, msg, mapped });
      this.notify();
    };
    this.attached.set(input.id, input);
  }

  private onStateChange(e: MIDIConnectionEvent): void {
    const p = e.port;
    if (p) this.deviceEvents.push({ t: Date.now(), text: `${p.type === 'input' ? 'Input' : 'Output'} "${p.name}" ${p.state}` });
    this.refresh();
  }

  /** Stops listening (monitoring and mappings) and releases MIDI access. */
  disconnect(): void {
    this.detachAll();
    if (this.access) this.access.onstatechange = null;
    this.access = null;
    this.ports = [];
    this.state = 'idle';
    this.notify(true);
  }

  async reconnect(): Promise<boolean> {
    this.disconnect();
    return this.connect('reconnect');
  }

  private detachAll(): void {
    for (const input of this.attached.values()) input.onmidimessage = null;
    this.attached.clear();
  }

  /** Number of inputs with a live handler (for diagnostics and tests). */
  get attachedCount(): number {
    return this.attached.size;
  }

  setPaused(v: boolean): void {
    this.monitorPaused = v;
    this.notify(true);
  }

  clearMonitor(): void {
    this.monitor.clear();
    this.realtimeDropped = 0;
    this.notify(true);
  }

  setListenAll(v: boolean): void {
    this.listenAll = v;
    this.refresh();
  }
}

export const midi = new MidiManager();
(window as unknown as { __echoliveMidi?: MidiManager }).__echoliveMidi = midi;
