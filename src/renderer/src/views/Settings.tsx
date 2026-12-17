import { useEffect, useRef, useState } from 'react';
import { Archive, Cpu, Database, FolderOpen, FolderPlus, HardDrive, Pause, Play, RefreshCw, Trash2, Upload, Volume2 } from 'lucide-react';
import type { HardwareSnapshot } from '@shared/types';
import type { BackupEntry } from '@shared/api';
import { api, errText, useStore } from '../store/store';
import { engine } from '../audio/engine';
import { preview } from '../audio/preview';
import { Btn, fmtBytes, Panel } from '../components/ui';

export function SettingsView() {
  return (
    <div className="h-full overflow-auto p-2">
      <div className="grid grid-cols-12 gap-2">
        <HardwarePanel />
        <AudioOutputPanel />
        <FoldersPanel />
        <StoragePanel />
        <AnalysisPanel />
        <BackupPanel />
        <HealthPanel />
        <InterchangePanel />
        <AboutPanel />
      </div>
    </div>
  );
}

function HardwarePanel() {
  const toast = useStore((s) => s.toast);
  const [snap, setSnap] = useState<HardwareSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [midi, setMidi] = useState<{ inputs: string[]; outputs: string[]; error: string | null } | null>(null);
  const [monitor, setMonitor] = useState<string[]>([]);
  const access = useRef<MIDIAccess | null>(null);

  const scan = async () => {
    setBusy(true);
    try {
      const s = await api.scanHardware();
      setSnap(s);
      localStorage.setItem('echolive.hwChecked', '1');
    } catch (e) {
      toast('error', errText(e));
    } finally {
      setBusy(false);
    }
    try {
      // Read-only: list ports and listen. EchoLive never sends MIDI to the controller.
      const a = await navigator.requestMIDIAccess({ sysex: false });
      access.current = a;
      const inputs = [...a.inputs.values()].map((i) => i.name ?? 'Unnamed');
      const outputs = [...a.outputs.values()].map((o) => o.name ?? 'Unnamed');
      setMidi({ inputs, outputs, error: null });
      a.inputs.forEach((inp) => {
        inp.onmidimessage = (ev) => {
          const d = Array.from(ev.data ?? []);
          const hex = d.map((x) => x.toString(16).padStart(2, '0')).join(' ');
          setMonitor((m) => [`${new Date().toTimeString().slice(0, 8)} ${inp.name}: ${hex}`, ...m].slice(0, 40));
        };
      });
    } catch (e) {
      setMidi({ inputs: [], outputs: [], error: errText(e) });
    }
  };

  useEffect(
    () => () => {
      access.current?.inputs.forEach((i) => (i.onmidimessage = null));
    },
    []
  );

  return (
    <Panel title="CONTROLLER — PIONEER XDJ-RX" className="col-span-12 xl:col-span-6" bodyClass="p-3 space-y-2 text-xs" right={<Cpu className="w-3.5 h-3.5 text-emerald-300" />}>
      <p className="text-slate-300">Checks what Windows reports. Read-only — EchoLive does not send MIDI, change drivers or audio settings.</p>
      <Btn testId="scan-hardware" cat="safety" onClick={() => void scan()} disabled={busy}>
        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> {busy ? 'CHECKING…' : 'CHECK DEVICES'}
      </Btn>
      {snap && (
        <div className="space-y-2" data-testid="hardware-result">
          <div className={`rounded-lg p-2 border ${snap.xdjRxDetected ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-amber-400/40 bg-amber-500/10'}`}>
            {snap.xdjRxDetected ? 'XDJ-RX detected by Windows (USB device present and OK).' : 'XDJ-RX not detected. Connect it by USB and power it on, then check again.'}
            {snap.error && <div className="text-red-300 mt-1">{snap.error}</div>}
          </div>
          <div className="max-h-32 overflow-auto font-mono text-[10px] text-slate-300 space-y-0.5">
            {snap.pnpDevices.map((d, i) => (
              <div key={i}>
                {d.status === 'OK' ? '●' : '○'} {d.name} <span className="text-slate-500">[{d.className}]</span>
              </div>
            ))}
          </div>
          {snap.drivers.length > 0 && (
            <div className="text-[10px] text-slate-400">
              Driver: {snap.drivers.map((d) => `${d.name} ${d.version} (${d.manufacturer})`).join(' · ')}
            </div>
          )}
        </div>
      )}
      {midi && (
        <div className="space-y-1">
          <div className="text-[10px] text-slate-300">MIDI in: {midi.inputs.join(', ') || 'none'} · MIDI out: {midi.outputs.join(', ') || 'none'}</div>
          {midi.error && <div className="text-[10px] text-red-300">MIDI: {midi.error}</div>}
          <div className="label">MIDI MONITOR (LISTEN ONLY)</div>
          <div className="h-24 overflow-auto rounded bg-black/40 p-1 font-mono text-[9px] text-slate-300" data-testid="midi-monitor">
            {monitor.map((m, i) => (
              <div key={i}>{m}</div>
            ))}
            {!monitor.length && <span className="text-slate-500">Move a control on the XDJ-RX to see messages.</span>}
          </div>
        </div>
      )}
      <div className="rounded-lg bg-black/30 p-2 text-[10px] text-slate-400 space-y-0.5">
        <div>Controller mapping (XDJ-RX → EchoLive): NOT VERIFIED. No mapping is active in this version.</div>
        <div>The XDJ-RX audio interface appears in Windows as a line input; use the output list below to choose where EchoLive plays.</div>
        <div>ASIO / low-latency output: not supported in this version (browser audio stack). Only the original XDJ-RX is targeted; RX2/RX3 are not assumed compatible.</div>
      </div>
    </Panel>
  );
}

function AudioOutputPanel() {
  const settings = useStore((s) => s.settings);
  const toast = useStore((s) => s.toast);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const load = async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((d) => d.kind === 'audiooutput'));
    } catch (e) {
      toast('error', errText(e));
    }
  };
  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = async (id: string) => {
    try {
      await api.setSettings({ masterSinkId: id });
      useStore.getState().set('settings', await api.getSettings());
      if (engine.ctx) await engine.setSink(id);
      await preview.setSink(id);
      toast('success', 'Output changed for EchoLive only. Windows settings are not changed.');
    } catch (e) {
      toast('error', `Could not switch output: ${errText(e)}`);
    }
  };
  return (
    <Panel title="AUDIO OUTPUT" className="col-span-12 xl:col-span-6" bodyClass="p-3 space-y-2 text-xs" right={<Volume2 className="w-3.5 h-3.5 text-sky-300" />}>
      <p className="text-slate-300">Where EchoLive plays (decks, preview). This only affects EchoLive.</p>
      <select className="field w-full" value={settings?.masterSinkId ?? ''} onChange={(e) => void choose(e.target.value)} data-testid="output-select">
        <option value="">System default</option>
        {devices
          .filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications')
          .map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || 'Output device'}
            </option>
          ))}
      </select>
      <Btn size="xs" onClick={() => void load()}>
        <RefreshCw className="w-3 h-3" /> REFRESH LIST
      </Btn>
      <p className="text-[10px] text-slate-500">Separate headphone cue output is not available in this version. Cue with the preview player or the hardware mixer.</p>
    </Panel>
  );
}

function FoldersPanel() {
  const { folders, scan, toast } = useStore();
  const refresh = () => useStore.getState().refreshMeta();
  return (
    <Panel
      title="MUSIC FOLDERS"
      className="col-span-12 xl:col-span-6"
      bodyClass="p-3 space-y-2 text-xs"
      right={
        <Btn size="xs" cat="creative" onClick={() => void api.addFolderDialog().then(refresh).catch((e) => toast('error', errText(e)))}>
          <FolderPlus className="w-3 h-3" /> ADD
        </Btn>
      }
    >
      {folders.map((f) => (
        <div key={f.id} className="flex items-center gap-2 rounded-lg bg-white/[0.03] border border-white/5 px-2 py-1.5">
          <div className="flex-1 min-w-0">
            <div className={`truncate ${f.online ? 'text-white' : 'text-amber-300'}`} title={f.path}>
              {f.path}
            </div>
            <div className="text-[9px] font-mono text-slate-400">
              {f.trackCount} tracks · {f.online ? 'online' : 'OFFLINE — records kept'} · last scan {f.lastScanAt ? new Date(f.lastScanAt).toLocaleString('en-GB') : 'never'}
            </div>
          </div>
          <label className="flex items-center gap-1 text-[10px]" title="Watch for new and changed files">
            <input type="checkbox" checked={f.watch} onChange={(e) => void api.updateFolder(f.id, { watch: e.target.checked }).then(refresh)} /> watch
          </label>
          <Btn size="xs" onClick={() => void api.rescan(f.id)}>
            <RefreshCw className="w-3 h-3" />
          </Btn>
          <Btn
            size="xs"
            onClick={() =>
              void api.removeFolder(f.id).then(() => {
                refresh();
                toast('info', 'Folder removed from EchoLive. Its tracks are kept and marked unavailable; files on disk are untouched.');
              })
            }
            title="Stop using this folder (files are never deleted)"
          >
            <Trash2 className="w-3 h-3" />
          </Btn>
        </div>
      ))}
      {!folders.length && <p className="text-slate-500">No folders yet.</p>}
      {scan && scan.state !== 'idle' && (
        <div className="flex items-center gap-2 text-[10px] font-mono">
          <span className="flex-1 truncate">
            {scan.state.toUpperCase()} · {scan.processed}/{scan.discovered} · +{scan.added} new · {scan.updated} updated · {scan.unstable} still being written · {scan.errors} errors
          </span>
          {scan.state === 'scanning' && (
            <Btn size="xs" onClick={() => void api.scanControl('pause')}>
              <Pause className="w-3 h-3" />
            </Btn>
          )}
          {scan.state === 'paused' && (
            <Btn size="xs" onClick={() => void api.scanControl('resume')}>
              <Play className="w-3 h-3" />
            </Btn>
          )}
          {(scan.state === 'scanning' || scan.state === 'paused') && (
            <Btn size="xs" onClick={() => void api.scanControl('cancel')}>
              CANCEL
            </Btn>
          )}
        </div>
      )}
      <Btn size="xs" onClick={() => void api.rescan(null).then(() => toast('info', 'Rescanning all folders and checking files'))}>
        RESCAN ALL & CHECK FILES
      </Btn>
    </Panel>
  );
}

function StoragePanel() {
  const { info, toast, settings } = useStore();
  return (
    <Panel title="STORAGE" className="col-span-12 xl:col-span-6" bodyClass="p-3 space-y-2 text-xs" right={<HardDrive className="w-3.5 h-3.5 text-slate-400" />}>
      <div className="font-mono text-[10px] text-slate-300 break-all" data-testid="data-dir">
        {info?.dataDir}
      </div>
      <p className="text-[10px] text-slate-400">Database, backups, exports, artwork cache and logs. Music files stay where they are.</p>
      <div className="flex gap-1.5 flex-wrap">
        <Btn size="xs" onClick={() => void api.openDataDir()}>
          <FolderOpen className="w-3 h-3" /> OPEN
        </Btn>
        <Btn
          size="xs"
          onClick={async () => {
            const r = await api.chooseDataDir();
            if (r.changed) toast('warning', `New data folder: ${r.dir}. Restart EchoLive to use it (a new empty library starts there unless you restore a backup).`);
          }}
        >
          CHANGE…
        </Btn>
        <Btn size="xs" onClick={() => void api.relaunch()}>
          RESTART APP
        </Btn>
      </div>
      <label className="flex items-center gap-2 text-[11px]">
        <input
          type="checkbox"
          checked={settings?.watchEnabled ?? true}
          onChange={async (e) => {
            await api.setSettings({ watchEnabled: e.target.checked });
            useStore.getState().set('settings', await api.getSettings());
          }}
        />
        Watch folders for new exports
      </label>
      <div className="flex items-center gap-2">
        <span className="label">OWN PRODUCTIONS FOLDER</span>
        <span className="font-mono text-[10px] text-slate-300 truncate">{settings?.reasonFolder}</span>
      </div>
    </Panel>
  );
}

function AnalysisPanel() {
  const { settings, analysis, toast } = useStore();
  const update = async (p: Parameters<typeof api.setSettings>[0]) => useStore.getState().set('settings', await api.setSettings(p));
  return (
    <Panel title="ANALYSIS" className="col-span-12 xl:col-span-6" bodyClass="p-3 space-y-2 text-xs" right={<Database className="w-3.5 h-3.5 text-slate-400" />}>
      <p className="text-[10px] text-slate-400">BPM, key, loudness, beats and waveform are measured from the audio on this computer. Values you enter by hand always win.</p>
      <div className="flex items-center gap-2">
        <span className="label w-28">FFMPEG</span>
        <span className={`font-mono text-[10px] ${settings?.ffmpegAvailable ? 'text-emerald-300' : 'text-amber-300'}`}>{settings?.ffmpegAvailable ? 'found' : 'not found — WAV/AIFF only'}</span>
        <Btn size="xs" onClick={() => void api.chooseFfmpeg().then((s) => useStore.getState().set('settings', s))}>
          LOCATE…
        </Btn>
      </div>
      <div className="flex items-center gap-2">
        <span className="label w-28">PARALLEL JOBS</span>
        <select className="field" value={settings?.analysisConcurrency ?? 2} onChange={(e) => void update({ analysisConcurrency: Number(e.target.value) })}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2 text-[10px] font-mono">
        <span className="flex-1">
          {analysis ? `${analysis.done} done · ${analysis.queued} queued · ${analysis.running} running · ${analysis.failed} failed${analysis.paused ? ' · PAUSED' : ''}` : ''}
        </span>
        <Btn size="xs" onClick={() => void api.analysisControl(analysis?.paused ? 'resume' : 'pause').then((a) => useStore.getState().set('analysis', a))}>
          {analysis?.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />} {analysis?.paused ? 'RESUME' : 'PAUSE'}
        </Btn>
      </div>
      <div className="flex gap-1.5 pt-1 border-t border-white/5">
        <Btn size="xs" onClick={() => void api.loadDemo().then((n) => toast('info', `${n} generated demo tracks added`))}>
          ADD DEMO AUDIO
        </Btn>
        <Btn size="xs" onClick={() => void api.removeDemo().then((n) => toast('info', `${n} demo tracks removed`))}>
          REMOVE DEMO AUDIO
        </Btn>
      </div>
    </Panel>
  );
}

function BackupPanel() {
  const toast = useStore((s) => s.toast);
  const [list, setList] = useState<BackupEntry[]>([]);
  const load = () => void api.listBackups().then(setList);
  useEffect(load, []);
  return (
    <Panel
      title="BACKUPS"
      className="col-span-12 xl:col-span-6"
      bodyClass="p-3 space-y-2 text-xs"
      right={
        <Btn
          size="xs"
          testId="create-backup"
          cat="safety"
          onClick={() =>
            void api
              .createBackup()
              .then((b) => {
                toast('success', `Backup saved: ${b.name}`);
                load();
              })
              .catch((e) => toast('error', errText(e)))
          }
        >
          <Archive className="w-3 h-3" /> BACK UP NOW
        </Btn>
      }
    >
      <div className="max-h-36 overflow-auto space-y-1">
        {list.map((b) => (
          <div key={b.file} className="flex items-center gap-2 text-[10px]">
            <span className="flex-1 truncate font-mono">{b.name}</span>
            <span className="text-slate-500">{fmtBytes(b.sizeBytes)}</span>
            <Btn
              size="xs"
              onClick={async () => {
                const r = await api.restoreBackup(b.file);
                if (!r.ok) toast('error', `Restore refused: ${r.reason}`);
              }}
              title="Validates the backup, saves a copy of the current library, then restarts"
            >
              RESTORE
            </Btn>
          </div>
        ))}
        {!list.length && <p className="text-slate-500">No backups yet.</p>}
      </div>
      <Btn
        size="xs"
        onClick={async () => {
          const r = await api.restoreBackup(null);
          if (!r.ok && r.reason !== 'Cancelled') toast('error', `Restore refused: ${r.reason}`);
        }}
      >
        <Upload className="w-3 h-3" /> RESTORE FROM FILE…
      </Btn>
    </Panel>
  );
}

function HealthPanel() {
  const { health, toast } = useStore();
  const [errors, setErrors] = useState<Awaited<ReturnType<typeof api.importErrors>>>([]);
  useEffect(() => {
    void api.importErrors().then(setErrors);
  }, [health]);
  return (
    <Panel
      title="LIBRARY HEALTH"
      className="col-span-12 xl:col-span-6"
      bodyClass="p-3 space-y-2 text-xs"
      right={
        <Btn size="xs" onClick={() => void api.checkFiles().then((h) => {
          useStore.getState().set('health', h);
          toast('info', 'Files checked');
        })}>
          CHECK FILES
        </Btn>
      }
    >
      {health && (
        <div className="grid grid-cols-3 gap-1.5 text-center" data-testid="health">
          {[
            ['TRACKS', health.total],
            ['OK', health.ok],
            ['MISSING', health.missing],
            ['OFFLINE', health.offline],
            ['UNSUPPORTED', health.unsupported],
            ['CORRUPT', health.corrupt],
            ['NEED ANALYSIS', health.needsAnalysis],
            ['ANALYSIS ERRORS', health.analysisErrors],
            ['DUPLICATE GROUPS', health.exactDuplicateGroups]
          ].map(([k, v]) => (
            <div key={k} className="rounded bg-white/[0.04] p-1.5">
              <div className="font-mono text-white">{v}</div>
              <div className="label">{k}</div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[10px] text-slate-400">Missing or offline files are never deleted from the library. Relink them from Track DNA.</p>
      {errors.length > 0 && (
        <div className="max-h-24 overflow-auto font-mono text-[9px] text-red-300 space-y-0.5">
          {errors.slice(0, 50).map((e, i) => (
            <div key={i} className="truncate" title={e.path}>
              {e.message} — {e.path}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function InterchangePanel() {
  const toast = useStore((s) => s.toast);
  const [hist, setHist] = useState<Awaited<ReturnType<typeof api.exportHistory>>>([]);
  useEffect(() => {
    void api.exportHistory().then(setHist);
  }, []);
  return (
    <Panel title="IMPORT / EXPORT" className="col-span-12 xl:col-span-6" bodyClass="p-3 space-y-2 text-xs">
      <p className="text-[10px] text-slate-400">rekordbox exchange uses a separate XML file. EchoLive never writes to rekordbox’s own database. Export sets from Prepare.</p>
      <div className="flex gap-1.5 flex-wrap">
        <Btn
          size="xs"
          onClick={async () => {
            try {
              const r = await api.importRekordboxXml();
              if (r) toast('success', `rekordbox: ${r.tracksMatched} matched, ${r.tracksAdded} added, ${r.playlistsAdded} playlists, ${r.cuesImported} cues.${r.warnings.length ? ` ${r.warnings.length} warnings.` : ''}`);
              await useStore.getState().refreshMeta();
            } catch (e) {
              toast('error', errText(e));
            }
          }}
        >
          IMPORT REKORDBOX XML…
        </Btn>
        <Btn
          size="xs"
          onClick={async () => {
            try {
              const r = await api.importSetJson();
              if (r) toast('success', `Set imported: ${r.tracksMatched} tracks matched, ${r.skipped} not found.`);
              await useStore.getState().refreshMeta();
            } catch (e) {
              toast('error', errText(e));
            }
          }}
        >
          IMPORT ECHOLIVE SET…
        </Btn>
      </div>
      <div className="max-h-24 overflow-auto font-mono text-[9px] text-slate-400 space-y-0.5">
        {hist.map((h, i) => (
          <div key={i} className="truncate">
            {new Date(h.createdAt).toLocaleString('en-GB')} · {h.kind} · {h.path}
          </div>
        ))}
      </div>
    </Panel>
  );
}

function AboutPanel() {
  const info = useStore((s) => s.info);
  return (
    <Panel title="ABOUT" className="col-span-12" bodyClass="p-3 text-[10px] font-mono text-slate-400 space-y-0.5">
      <div>
        EchoLive {info?.version} · Electron {info?.electron} · Chromium {info?.chrome} · Node {info?.node} · {info?.platform} · {info?.isPackaged ? 'installed build' : 'development build'}
      </div>
      <div>Everything runs locally. No account, no cloud, no telemetry.</div>
    </Panel>
  );
}
