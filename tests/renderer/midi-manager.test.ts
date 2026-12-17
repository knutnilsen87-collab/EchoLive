// Simulated Web MIDI: drives the real renderer MidiManager against a fake MIDIAccess. No physical device.
import { beforeAll, describe, expect, it } from 'vitest';

// ------------------------------------------------------------------ MidiManager with a fake Web MIDI implementation

class FakePort {
  onmidimessage: ((e: { data: Uint8Array; timeStamp: number }) => void) | null = null;
  manufacturer = 'Pioneer';
  connection = 'open';
  constructor(
    public id: string,
    public name: string,
    public type: 'input' | 'output',
    public state: 'connected' | 'disconnected' = 'connected'
  ) {}
  emit(bytes: number[]) {
    this.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp: 1 });
  }
}

class FakeAccess {
  inputs = new Map<string, FakePort>();
  outputs = new Map<string, FakePort>();
  onstatechange: ((e: { port: FakePort }) => void) | null = null;
  sysexEnabled = false;
  add(p: FakePort) {
    (p.type === 'input' ? this.inputs : this.outputs).set(p.id, p);
  }
  change(p: FakePort, state: 'connected' | 'disconnected') {
    p.state = state;
    this.onstatechange?.({ port: p });
  }
}

describe('MidiManager (simulated Web MIDI)', () => {
  let access: FakeAccess;
  let requests: Array<{ sysex?: boolean }>;
  let deny: DOMException | null = null;
  let MidiManager: typeof import('../../src/renderer/src/midi/manager').MidiManager;

  beforeAll(async () => {
    requests = [];
    const g = globalThis as Record<string, unknown>;
    g.window = Object.assign(globalThis, {
      echolive: { api: { reportMidiDiagnostic: async () => undefined } },
      isSecureContext: true
    });
    Object.defineProperty(globalThis, 'location', { value: { protocol: 'file:' }, configurable: true });
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        requestMIDIAccess: async (opts: { sysex?: boolean }) => {
          requests.push(opts);
          if (deny) throw deny;
          return access;
        }
      },
      configurable: true
    });
    MidiManager = (await import('../../src/renderer/src/midi/manager')).MidiManager;
  });

  const setup = () => {
    access = new FakeAccess();
    const xdj = new FakePort('in-xdj', 'PIONEER XDJ-RX MIDI', 'input');
    const clock = new FakePort('in-clock', 'EGL Clock', 'input');
    access.add(xdj);
    access.add(clock);
    access.add(new FakePort('out-xdj', 'PIONEER XDJ-RX MIDI', 'output'));
    const m = new MidiManager();
    const seen: string[] = [];
    m.setHandler((msg) => (seen.push(msg.hex), msg.type === 'noteOn' ? 'Deck A Play/Pause' : null));
    return { m, xdj, clock, seen };
  };

  it('requests access without SysEx, enumerates devices and listens only to the controller', async () => {
    const { m, xdj, clock, seen } = setup();
    expect(await m.connect('user')).toBe(true);
    expect(requests.at(-1)).toEqual({ sysex: false });
    expect(m.state).toBe('connected');
    expect(m.ports.map((p) => `${p.kind}:${p.name}`)).toEqual(['input:PIONEER XDJ-RX MIDI', 'input:EGL Clock', 'output:PIONEER XDJ-RX MIDI']);
    expect(m.controllerInputs).toHaveLength(1);
    expect(clock.onmidimessage).toBeNull();
    xdj.emit([0x90, 11, 127]);
    xdj.emit([0xf8]); // clock byte is counted, not stored
    expect(seen).toEqual(['90 0B 7F']);
    expect(m.monitor.latest(1)[0]).toMatchObject({ device: 'PIONEER XDJ-RX MIDI', mapped: 'Deck A Play/Pause' });
    expect(m.realtimeDropped).toBe(1);
  });

  it('never attaches duplicate listeners after refresh and reconnect', async () => {
    const { m, xdj, seen } = setup();
    await m.connect('user');
    m.refresh();
    m.refresh();
    await m.reconnect();
    xdj.emit([0xb0, 19, 64]);
    expect(seen).toHaveLength(1);
    expect(m.attachedCount).toBe(1);
  });

  it('detects device removal and re-attaches on reconnection', async () => {
    const { m, xdj, seen } = setup();
    await m.connect('user');
    access.change(xdj, 'disconnected');
    expect(m.controllerInputs).toHaveLength(0);
    expect(xdj.onmidimessage).toBeNull();
    expect(m.deviceEvents.latest(1)[0].text).toMatch(/disconnected/);
    access.change(xdj, 'connected');
    expect(m.controllerInputs).toHaveLength(1);
    xdj.emit([0x90, 1, 1]);
    expect(seen).toHaveLength(1);
  });

  it('disconnect stops monitoring', async () => {
    const { m, xdj, seen } = setup();
    await m.connect('user');
    m.disconnect();
    expect(m.state).toBe('idle');
    expect(xdj.onmidimessage).toBeNull();
    xdj.emit([0x90, 1, 1]);
    expect(seen).toHaveLength(0);
  });

  it('reports the exact DOMException when access is refused', async () => {
    const { m } = setup();
    deny = Object.assign(new Error('Permission to use Web MIDI API was not granted.'), { name: 'NotAllowedError' }) as unknown as DOMException;
    expect(await m.connect('user')).toBe(false);
    expect(m.state).toBe('denied');
    expect(m.error).toEqual({ name: 'NotAllowedError', message: 'Permission to use Web MIDI API was not granted.' });
    deny = null;
    expect(await m.connect('user')).toBe(true); // retry works
  });

  it('feeds Learn instead of running actions while learning', async () => {
    const { m, xdj, seen } = setup();
    await m.connect('user');
    const learned: string[] = [];
    m.learnSink = (msg) => learned.push(msg.hex);
    xdj.emit([0x90, 11, 127]);
    expect(learned).toEqual(['90 0B 7F']);
    expect(seen).toEqual([]);
  });
});

