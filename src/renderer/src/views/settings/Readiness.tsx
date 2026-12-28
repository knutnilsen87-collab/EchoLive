import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { evaluateReadiness, type FixTarget, type ReadinessFacts } from '@core/hardware/readiness';
import { activeMappings } from '@core/midi/mapping';
import { engine } from '../../audio/engine';
import { useEngine } from '../../hooks/hooks';
import { midi } from '../../midi/manager';
import { useHw } from '../../midi/hwStore';
import { usePerform } from '../../perform/performStore';
import { api, useStore } from '../../store/store';
import { Btn } from '../../components/ui';
import { Card, ReadyBadge, useMidi } from './common';

export function useReadiness() {
  useMidi();
  const snap = useEngine(4);
  const hw = useHw();
  const settings = useStore((s) => s.settings);
  const health = useStore((s) => s.health);
  const version = usePerform((s) => s.version);
  const setName = usePerform((s) => s.setName);
  const [backupAt, setBackupAt] = useState<string | null>(null);
  useEffect(() => {
    void api.listBackups().then((b) => setBackupAt(b.map((x) => x.createdAt).sort().at(-1) ?? null));
    void api.diskSpace().then((disk) => useHw.setState({ disk }));
  }, []);
  const masterId = settings?.masterSinkId ?? '';
  const mappings = activeMappings(hw.profile);
  const items = version?.items ?? [];
  const facts: ReadinessFacts = {
    audioInitialized: snap.ready,
    outputAvailable: hw.outputs === null ? null : !masterId || hw.outputs.some((d) => d.deviceId === masterId),
    outputName: masterId ? (hw.outputs?.find((d) => d.deviceId === masterId)?.label ?? '') : 'System default output',
    midiPermission: midi.state === 'connected' ? 'granted' : midi.state === 'denied' || midi.state === 'error' || midi.state === 'unsupported' ? 'denied' : 'not-requested',
    controllerUsb: hw.pnp ? hw.pnp.xdjRxDetected : null,
    midiInputConnected: midi.controllerInputs.some((p) => p.listening),
    mappings: { active: mappings.length, verified: mappings.filter((m) => m.status === 'VERIFIED').length },
    masterTested: hw.masterTested,
    headphones: { mode: settings?.cueMode ?? 'off', tested: hw.headphonesTested && snap.cue.active },
    music: health ? { total: health.total, ok: health.ok } : null,
    set: version ? { name: setName, items: items.length, transitions: items.slice(0, -1).filter((i) => i.transition).length, approved: items.slice(0, -1).filter((i) => i.transition?.approved).length } : null,
    backupLatestAt: backupAt,
    recordingSupported: false,
    diskFreeBytes: hw.disk?.freeBytes ?? null
  };
  return evaluateReadiness(facts);
}

export function useFix(): (t: FixTarget) => void {
  return (t) => {
    const hw = useHw.getState();
    const store = useStore.getState();
    switch (t) {
      case 'audio':
        if (!engine.ready) void engine.init();
        hw.set('settingsSection', 'audio');
        break;
      case 'controller':
        if (midi.state !== 'connected') void midi.connect('user');
        hw.set('settingsSection', 'controller');
        break;
      case 'mapping':
        hw.set('settingsSection', 'mapping');
        break;
      case 'backup':
        hw.set('settingsSection', 'backup');
        break;
      case 'storage':
        hw.set('settingsSection', 'storage');
        break;
      case 'library':
        store.setView('library');
        break;
      case 'prepare':
        store.setView('prepare');
        break;
      case 'perform':
        store.setView('perform');
        break;
    }
  };
}

export function ReadinessSummary() {
  const r = useReadiness();
  const go = () => useHw.getState().set('settingsSection', 'readiness');
  return (
    <button onClick={go} className="glass-panel w-full rounded-2xl p-5 text-left transition-colors hover:bg-white/[0.02]" data-testid="readiness-summary">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="label">LIVE READINESS</div>
          <div className={`font-display text-xl tracking-[0.12em] ${r.liveReady ? 'text-emerald-300' : 'text-white'}`}>{r.liveReady ? 'READY FOR LIVE' : r.summary.BLOCKED ? 'BLOCKED' : 'CHECKS OUTSTANDING'}</div>
        </div>
        <ShieldCheck className={`h-8 w-8 ${r.liveReady ? 'text-emerald-300' : 'text-slate-500'}`} />
      </div>
      <div className="mt-3 flex flex-wrap gap-3 font-mono text-[14px]">
        <span className="text-emerald-300">{r.summary.READY} ready</span>
        <span className="text-amber-300">{r.summary.WARNING} warnings</span>
        <span className="text-red-300">{r.summary.BLOCKED} blocked</span>
        <span className="text-slate-300">{r.summary['NOT TESTED']} not tested</span>
      </div>
    </button>
  );
}

export function ReadinessSection() {
  const r = useReadiness();
  const fix = useFix();
  return (
    <Card
      title="LIVE READINESS CENTER"
      accent="cyan"
      right={<span className={`font-display text-[15px] tracking-[0.06em] ${r.liveReady ? 'text-emerald-300' : 'text-amber-300'}`}>{r.liveReady ? 'READY FOR LIVE' : 'NOT LIVE-READY'}</span>}
    >
      <p className="text-[14px] text-slate-400">
        Each line is checked separately. NOT TESTED means the practical check has not been done in this session — EchoLive is only shown as live-ready when nothing is blocked or untested.
      </p>
      <div className="space-y-1.5" data-testid="readiness-list">
        {r.items.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.05] bg-black/25 px-3 py-2" data-testid={`ready-${i.id}`}>
            <ReadyBadge state={i.state} />
            <span className="w-56 shrink-0 text-[15px] text-white">{i.label}</span>
            <span className="min-w-0 flex-1 text-[14px] text-slate-300">{i.detail}</span>
            {i.fix && i.state !== 'READY' && (
              <Btn size="sm" onClick={() => fix(i.fix!.target)}>
                {i.fix.label}
              </Btn>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
