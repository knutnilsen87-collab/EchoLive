import { useState } from 'react';
import { Cable, Copy, Download, Pause, Play, PlugZap, RefreshCw, Trash2, Unplug } from 'lucide-react';
import { activeMappings } from '@core/midi/mapping';
import type { MidiMessageType } from '@core/midi/parse';
import { midi, type MonitorEntry } from '../../midi/manager';
import { useHw } from '../../midi/hwStore';
import { api, errText, useStore } from '../../store/store';
import { Btn } from '../../components/ui';
import { Action, Card, Row, useHardwareScans, useMidi } from './common';

export function controllerFacts() {
  const s = useHw.getState();
  const mappings = activeMappings(s.profile);
  return {
    usb: s.pnp ? s.pnp.xdjRxDetected : null,
    midiState: midi.state,
    controllerInput: midi.controllerInputs[0] ?? null,
    mapped: mappings.length,
    verified: mappings.filter((m) => m.status === 'VERIFIED').length,
    audioPlayback: s.audio ? s.audio.pioneer.playback : null
  };
}

/** Prominent controller card. Every line reflects a state that was actually observed. */
export function ControllerStatusCard({ compact = false }: { compact?: boolean }) {
  useMidi();
  const hw = useHw();
  const { scanPnp, scanAudio, busy } = useHardwareScans();
  const f = controllerFacts();
  const lines: Array<{ ok: boolean | null; text: string }> = [
    { ok: f.usb, text: f.usb === null ? 'Controller not scanned yet' : f.usb ? 'Controller detected (USB)' : 'Controller not found in Windows' },
    {
      ok: f.midiState === 'connected' ? !!f.controllerInput : f.midiState === 'idle' || f.midiState === 'requesting' ? null : false,
      text:
        f.midiState === 'connected'
          ? f.controllerInput
            ? `MIDI connected — ${f.controllerInput.name}`
            : 'MIDI access granted, controller port not present'
          : f.midiState === 'requesting'
            ? 'Requesting MIDI access…'
            : f.midiState === 'idle'
              ? 'MIDI not connected'
              : `MIDI ${f.midiState}: ${midi.error?.name ?? ''}`
    },
    { ok: f.mapped > 0 ? f.verified > 0 : null, text: f.mapped ? `${f.mapped} control${f.mapped === 1 ? '' : 's'} mapped · ${f.verified} verified` : 'No controls mapped yet' },
    { ok: f.audioPlayback, text: f.audioPlayback === null ? 'Audio interface not scanned' : f.audioPlayback ? 'XDJ-RX audio output available (Windows)' : 'XDJ-RX audio output not available' }
  ];
  const dot = (ok: boolean | null) => (ok === null ? 'bg-slate-500' : ok ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]');
  const go = (s: Parameters<typeof hw.set<'settingsSection'>>[1]) => hw.set('settingsSection', s);
  return (
    <section className="glass-panel relative overflow-hidden rounded-2xl p-5" data-testid="controller-card">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#C9A66B]/10 blur-3xl" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="label">CONTROLLER</div>
          <div className="font-display text-[28px] tracking-tight text-white">Pioneer XDJ-RX</div>
          <div className="font-mono text-[13px] text-slate-400">Original XDJ-RX · profile “{hw.profile.name}”</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {f.midiState !== 'connected' ? (
            <Action testId="connect-midi" onClick={() => void midi.connect('user')}>
              <PlugZap className="h-4 w-4" /> CONNECT MIDI
            </Action>
          ) : (
            <Action testId="reconnect-midi" tone="neutral" onClick={() => void midi.reconnect()}>
              <RefreshCw className="h-4 w-4" /> RECONNECT
            </Action>
          )}
          {!compact && (
            <Action tone="magenta" onClick={() => go('mapping')} testId="learn-controls">
              LEARN CONTROLS
            </Action>
          )}
          <Action tone="neutral" disabled={busy} onClick={() => void Promise.all([scanPnp(), scanAudio()])} testId="test-connection">
            TEST CONNECTION
          </Action>
          {!compact && (
            <Action tone="neutral" onClick={() => go('audio')}>
              CONFIGURE AUDIO
            </Action>
          )}
        </div>
      </div>
      <ul className={`mt-4 grid gap-2 ${compact ? 'grid-cols-1' : 'sm:grid-cols-2'}`}>
        {lines.map((l) => (
          <li key={l.text} className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2 text-[15px]">
            <span className={`h-2 w-2 shrink-0 rounded-full ${dot(l.ok)}`} />
            <span className="text-slate-100">{l.text}</span>
          </li>
        ))}
      </ul>
      {hw.lastAction && Date.now() - hw.lastAction.t < 60_000 && (
        <div className="mt-3 font-mono text-[13px] text-[#E9CD8C]">Last controller action: {hw.lastAction.label}</div>
      )}
    </section>
  );
}

export function ControllerSection() {
  useMidi();
  const ports = midi.ports;
  const events = midi.deviceEvents.latest(8);
  return (
    <div className="space-y-3">
      <ControllerStatusCard />
      <div className="grid gap-3 xl:grid-cols-2">
        <Card title="MIDI CONNECTION" accent="cyan">
          <div className="flex flex-wrap gap-2">
            <Action testId="connect-midi-2" onClick={() => void midi.connect('user')} disabled={midi.state === 'requesting' || midi.state === 'connected'}>
              <PlugZap className="h-4 w-4" /> {midi.state === 'denied' || midi.state === 'error' ? 'RETRY' : 'CONNECT MIDI'}
            </Action>
            <Action tone="neutral" onClick={() => midi.refresh()} disabled={midi.state !== 'connected'} testId="refresh-midi">
              <RefreshCw className="h-4 w-4" /> REFRESH DEVICES
            </Action>
            <Action tone="neutral" onClick={() => midi.disconnect()} disabled={midi.state !== 'connected'} testId="disconnect-midi">
              <Unplug className="h-4 w-4" /> DISCONNECT
            </Action>
          </div>
          <Row k="State" v={<span data-testid="midi-state">{midi.state.toUpperCase()}</span>} />
          <Row k="Backend" v="Web MIDI (Chromium), listen-only" />
          <Row k="Listening to" v={midi.listenAll ? 'all inputs' : 'XDJ-RX inputs only'} />
          <Row k="Messages" v={`${midi.messageCount} received · ${midi.realtimeDropped} clock/real-time ignored`} />
          <label className="flex items-center gap-2 text-[14px] text-slate-300">
            <input type="checkbox" checked={midi.listenAll} onChange={(e) => midi.setListenAll(e.target.checked)} /> Monitor every MIDI input (virtual ports can be very busy)
          </label>
          {midi.error && (
            <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 font-mono text-[14px] text-red-200" data-testid="midi-error">
              {midi.error.name}: {midi.error.message}
            </div>
          )}
          <p className="text-[14px] text-slate-400">Listen-only: EchoLive never sends MIDI or SysEx to the controller.</p>
        </Card>
        <Card title="MIDI DEVICES">
          <div className="space-y-1" data-testid="midi-ports">
            {ports.map((p) => (
              <div key={`${p.kind}-${p.id}`} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${p.isController ? 'bg-[#C9A66B]/[0.07]' : 'bg-white/[0.02]'}`}>
                <Cable className={`h-3.5 w-3.5 ${p.isController ? 'text-[#C9A66B]' : 'text-slate-500'}`} />
                <span className="flex-1 truncate">{p.name}</span>
                <span className="font-mono text-[13px] text-slate-400">{p.kind === 'input' ? 'IN' : 'OUT'}</span>
                <span className={`font-mono text-[13px] ${p.state === 'connected' ? 'text-emerald-300' : 'text-amber-300'}`}>{p.state}</span>
                {p.listening && <span className="font-mono text-[13px] text-[#C9A66B]">LISTENING</span>}
              </div>
            ))}
            {!ports.length && <p className="text-slate-500">{midi.state === 'connected' ? 'No MIDI ports.' : 'Connect MIDI to list ports.'}</p>}
          </div>
          {events.length > 0 && (
            <div className="space-y-0.5 border-t border-white/5 pt-2 font-mono text-[13px] text-slate-400">
              <div className="label">DEVICE CHANGES</div>
              {events.map((e, i) => (
                <div key={i}>
                  {new Date(e.t).toLocaleTimeString('en-GB')} · {e.text}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <MidiMonitor />
    </div>
  );
}

// ------------------------------------------------------------------ monitor

const TYPE_LABEL: Record<MidiMessageType, string> = {
  noteOn: 'NOTE ON',
  noteOff: 'NOTE OFF',
  cc: 'CC',
  pitchBend: 'PITCH',
  programChange: 'PROGRAM',
  polyPressure: 'POLY AT',
  channelPressure: 'CH AT',
  sysex: 'SYSEX',
  system: 'SYSTEM',
  unknown: '?'
};

export function monitorReport(entries: MonitorEntry[]): string {
  const head = ['time', 'device', 'port', 'channel', 'type', 'number', 'value', 'raw', 'mapped'].join('\t');
  const rows = entries.map((e) =>
    [new Date(e.t).toISOString(), e.device, e.portId, e.msg.channel ?? '', TYPE_LABEL[e.msg.type], e.msg.number ?? '', e.msg.value ?? '', e.msg.hex, e.mapped ?? ''].join('\t')
  );
  return [head, ...rows].join('\n');
}

export function MidiMonitor() {
  useMidi();
  const toast = useStore((s) => s.toast);
  const [device, setDevice] = useState('');
  const [type, setType] = useState('');
  const [channel, setChannel] = useState('');
  const all = midi.monitor.latest(400);
  const devices = [...new Set(all.map((e) => e.device))];
  const rows = all.filter((e) => (!device || e.device === device) && (!type || e.msg.type === type) && (!channel || String(e.msg.channel) === channel)).slice(0, 200);
  const report = () => {
    const info = useStore.getState().info;
    const header = [
      `EchoLive ${info?.version} MIDI diagnostic report`,
      `Generated ${new Date().toISOString()}`,
      `Electron ${info?.electron} · Chromium ${info?.chrome} · ${info?.isPackaged ? 'installed build' : 'development build'}`,
      `MIDI state: ${midi.state}${midi.error ? ` (${midi.error.name}: ${midi.error.message})` : ''}`,
      `Ports: ${midi.ports.map((p) => `${p.kind}:${p.name}:${p.state}`).join(', ') || 'none'}`,
      `Last request: ${JSON.stringify(midi.lastDiagnostic)}`,
      `Messages received: ${midi.messageCount}; ring buffer keeps ${midi.monitor.capacity}; dropped ${midi.monitor.dropped}`,
      ''
    ].join('\n');
    return header + monitorReport(midi.monitor.toArray());
  };
  return (
    <Card
      title="MIDI MONITOR"
      accent="magenta"
      right={
        <>
          <Btn size="xs" active={midi.monitorPaused} onClick={() => midi.setPaused(!midi.monitorPaused)} testId="monitor-pause">
            {midi.monitorPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />} {midi.monitorPaused ? 'RESUME' : 'PAUSE'}
          </Btn>
          <Btn size="xs" onClick={() => midi.clearMonitor()} testId="monitor-clear">
            <Trash2 className="h-3 w-3" /> CLEAR
          </Btn>
          <Btn size="xs" onClick={() => void api.copyText(report()).then(() => toast('success', 'Diagnostic report copied')).catch((e) => toast('error', errText(e)))}>
            <Copy className="h-3 w-3" /> COPY REPORT
          </Btn>
          <Btn size="xs" onClick={() => void api.saveTextFile(report(), `echolive-midi-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`).then((p) => p && toast('success', `Saved ${p}`))}>
            <Download className="h-3 w-3" /> EXPORT LOG
          </Btn>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <select className="field" value={device} onChange={(e) => setDevice(e.target.value)} aria-label="Filter by device">
          <option value="">All devices</option>
          {devices.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select className="field" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by message type">
          <option value="">All types</option>
          {(['noteOn', 'noteOff', 'cc', 'pitchBend', 'programChange', 'channelPressure', 'polyPressure'] as MidiMessageType[]).map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        <select className="field" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Filter by channel">
          <option value="">All channels</option>
          {Array.from({ length: 16 }, (_, i) => (
            <option key={i} value={String(i + 1)}>
              Ch {i + 1}
            </option>
          ))}
        </select>
        <span className="self-center font-mono text-[13px] text-slate-500">
          showing {rows.length} of {midi.monitor.size} kept (max {midi.monitor.capacity})
        </span>
      </div>
      <div className="max-h-72 overflow-auto rounded-xl bg-black/40" data-testid="midi-monitor">
        <table className="w-full font-code text-[13px]">
          <thead className="sticky top-0 bg-[#0A0E15] text-left text-slate-400">
            <tr>
              {['TIME', 'DEVICE', 'PORT', 'CH', 'TYPE', 'NO.', 'VAL', 'RAW', 'MAPPED ACTION'].map((h) => (
                <th key={h} className="px-2 py-1 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.seq} className="border-t border-white/[0.04] text-slate-200">
                <td className="px-2 py-0.5 text-slate-400">{new Date(e.t).toLocaleTimeString('en-GB', { hour12: false }) + '.' + String(Math.floor(e.t % 1000)).padStart(3, '0')}</td>
                <td className="max-w-[140px] truncate px-2">{e.device}</td>
                <td className="max-w-[80px] truncate px-2 text-slate-500">{e.portId}</td>
                <td className="px-2">{e.msg.channel ?? ''}</td>
                <td className="px-2">{TYPE_LABEL[e.msg.type]}</td>
                <td className="px-2">{e.msg.number ?? ''}</td>
                <td className="px-2">{e.msg.value ?? ''}</td>
                <td className="px-2 text-slate-400">{e.msg.hex}</td>
                <td className={`px-2 ${e.mapped ? 'text-[#E9CD8C]' : 'text-slate-600'}`}>{e.mapped ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-3 text-slate-500">{midi.state === 'connected' ? 'Move a control on the XDJ-RX to see its messages.' : 'Connect MIDI to start monitoring.'}</p>}
      </div>
    </Card>
  );
}
