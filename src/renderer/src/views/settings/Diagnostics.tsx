import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Download, RefreshCw } from 'lucide-react';
import type { PermissionLogLine } from '@shared/api';
import { midi } from '../../midi/manager';
import { useHw } from '../../midi/hwStore';
import { api, errText, useStore } from '../../store/store';
import { Btn } from '../../components/ui';
import { Card, Row, useHardwareScans, useMidi } from './common';

function Expander({ title, children, defaultOpen = false, testId }: { title: string; children: React.ReactNode; defaultOpen?: boolean; testId?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-white/[0.06] bg-black/20">
      <button className="flex w-full items-center gap-2 px-3 py-2 text-left font-display text-[12px] tracking-[0.14em] text-white/90" onClick={() => setOpen(!open)} data-testid={testId}>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />} {title}
      </button>
      {open && <div className="space-y-2 border-t border-white/[0.05] p-3 text-[11px]">{children}</div>}
    </div>
  );
}

export function DiagnosticsSection() {
  useMidi();
  const info = useStore((s) => s.info);
  const toast = useStore((s) => s.toast);
  const hw = useHw();
  const { scanPnp, scanAudio, busy } = useHardwareScans();
  const [perm, setPerm] = useState<PermissionLogLine[]>([]);
  const loadPerm = () => void api.permissionLog().then(setPerm);
  useEffect(loadPerm, []);

  const report = () =>
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        app: info,
        midi: { state: midi.state, error: midi.error, lastRequest: midi.lastDiagnostic, ports: midi.ports, messages: midi.messageCount, realtimeIgnored: midi.realtimeDropped },
        profile: { name: hw.profile.name, mappings: hw.profile.mappings },
        windowsPnp: hw.pnp,
        windowsAudio: hw.audio,
        permissionLog: perm
      },
      null,
      2
    );

  return (
    <div className="space-y-3">
      <Card
        title="ADVANCED DIAGNOSTICS"
        right={
          <>
            <Btn size="xs" onClick={() => void api.copyText(report()).then(() => toast('success', 'Diagnostic report copied')).catch((e) => toast('error', errText(e)))}>
              <Copy className="h-3 w-3" /> COPY REPORT
            </Btn>
            <Btn size="xs" onClick={() => void api.saveTextFile(report(), `echolive-diagnostics-${new Date().toISOString().slice(0, 10)}.json`).then((p) => p && toast('success', `Saved ${p}`))}>
              <Download className="h-3 w-3" /> EXPORT
            </Btn>
          </>
        }
      >
        <Row k="EchoLive" v={`${info?.version} · ${info?.isPackaged ? 'installed build' : 'development build'}`} />
        <Row k="Runtime" v={`Electron ${info?.electron} · Chromium ${info?.chrome} · Node ${info?.node} · ${info?.platform}`} />
        <Row k="Secure context" v={String(window.isSecureContext)} />
        <Row k="Web MIDI API" v={typeof navigator.requestMIDIAccess === 'function' ? 'available' : 'missing'} />
        <Row k="Last MIDI request" v={midi.lastDiagnostic ? `${midi.lastDiagnostic.result} (${midi.lastDiagnostic.trigger}, user activation ${String(midi.lastDiagnostic.userActivation)})${midi.lastDiagnostic.errorName ? ` — ${midi.lastDiagnostic.errorName}: ${midi.lastDiagnostic.errorMessage}` : ''}` : 'none'} />
        <p className="text-[10px] text-slate-500">Diagnostic logs stay on this computer ({info?.dataDir}\Logs). Exports are written only where you choose.</p>
      </Card>

      <Expander title="PERMISSION LOG" testId="diag-permissions">
        <Btn size="xs" onClick={loadPerm}>
          <RefreshCw className="h-3 w-3" /> RELOAD
        </Btn>
        <div className="max-h-64 overflow-auto font-mono text-[10px]" data-testid="permission-log">
          {perm
            .slice()
            .reverse()
            .map((p, i) => (
              <div key={i} className={p.decision === 'deny' ? 'text-amber-300' : 'text-slate-300'}>
                {p.t.slice(11, 19)} {p.source} {p.phase} {p.permission ?? ''} {p.origin ?? ''} {p.decision ?? ''} {p.reason ?? ''} {p.detail ? JSON.stringify(p.detail) : ''}
              </div>
            ))}
        </div>
      </Expander>

      <Expander title="WINDOWS DEVICE INVENTORY (PNP)" testId="diag-pnp">
        <Btn size="xs" testId="scan-hardware" onClick={() => void scanPnp()} disabled={busy}>
          <RefreshCw className="h-3 w-3" /> RESCAN
        </Btn>
        {hw.pnp && (
          <div className="space-y-1" data-testid="hardware-result">
            <div className={hw.pnp.xdjRxDetected ? 'text-emerald-300' : 'text-amber-300'}>{hw.pnp.xdjRxDetected ? 'XDJ-RX detected by Windows' : 'XDJ-RX not detected'}</div>
            {hw.pnp.error && <div className="text-red-300">{hw.pnp.error}</div>}
            <div className="max-h-56 overflow-auto font-mono text-[10px] text-slate-300">
              {hw.pnp.pnpDevices.map((d, i) => (
                <div key={i}>
                  {d.status} · {d.className} · {d.name}
                </div>
              ))}
              {hw.pnp.drivers.map((d, i) => (
                <div key={`d${i}`} className="text-slate-400">
                  driver · {d.name} {d.version} ({d.manufacturer})
                </div>
              ))}
            </div>
          </div>
        )}
      </Expander>

      <Expander title="WINDOWS AUDIO ENDPOINTS, DRIVERS AND ASIO">
        <Btn size="xs" onClick={() => void scanAudio()} disabled={busy}>
          <RefreshCw className="h-3 w-3" /> RESCAN
        </Btn>
        {hw.audio && (
          <div className="max-h-72 space-y-0.5 overflow-auto font-mono text-[10px] text-slate-300">
            {hw.audio.endpoints.map((e, i) => (
              <div key={i} className={e.state === 'active' ? '' : 'text-slate-500'}>
                {e.flow} · {e.state} · {e.name} ({e.interfaceName}) {e.channels ? `· ${e.channels} ch ${e.sampleRate} Hz ${e.bitDepth}-bit` : ''}
              </div>
            ))}
            <div className="label pt-2">ASIO DRIVERS (REGISTRY)</div>
            {hw.audio.asioDrivers.map((a, i) => (
              <div key={`a${i}`}>
                {a.name} · {a.bits}-bit
              </div>
            ))}
            <div className="label pt-2">MEDIA DRIVERS</div>
            {hw.audio.drivers.map((d, i) => (
              <div key={`m${i}`}>
                {d.name} · {d.version} · {d.provider}
              </div>
            ))}
          </div>
        )}
      </Expander>
    </div>
  );
}
