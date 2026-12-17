import { useEffect, useState } from 'react';
import { Archive, Cpu, Database, FolderOpen, FolderPlus, HardDrive, LayoutDashboard, Music, Pause, Play, RefreshCw, ShieldCheck, Sliders, Trash2, Upload, Volume2, Wrench } from 'lucide-react';
import type { AppSettings } from '@shared/types';
import type { BackupEntry } from '@shared/api';
import { api, errText, useStore } from '../store/store';
import { Btn, fmtBytes, Panel } from '../components/ui';
import { useHw, type SettingsSection } from '../midi/hwStore';
import { Card, Row, useInitialScans } from './settings/common';
import { ControllerSection, ControllerStatusCard } from './settings/Controller';
import { MappingSection } from './settings/Mapping';
import { AudioRoutingSection } from './settings/Audio';
import { ReadinessSection, ReadinessSummary } from './settings/Readiness';
import { DiagnosticsSection } from './settings/Diagnostics';

const SECTIONS: Array<{ id: SettingsSection; label: string; icon: typeof Cpu }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'readiness', label: 'Live Readiness', icon: ShieldCheck },
  { id: 'controller', label: 'Controller', icon: Cpu },
  { id: 'mapping', label: 'MIDI Mapping', icon: Sliders },
  { id: 'audio', label: 'Audio Routing', icon: Volume2 },
  { id: 'library', label: 'Music Library', icon: Music },
  { id: 'analysis', label: 'Analysis', icon: Database },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'backup', label: 'Backup', icon: Archive },
  { id: 'diagnostics', label: 'Advanced Diagnostics', icon: Wrench }
];

export function SettingsView() {
  const section = useHw((s) => s.settingsSection);
  useInitialScans();
  return (
    <div className="flex h-full min-h-0 gap-3 p-3">
      <nav className="glass-panel flex w-52 shrink-0 flex-col gap-0.5 overflow-auto rounded-2xl p-2" aria-label="Settings sections">
        <div className="label px-2 pb-1 pt-1">SETTINGS</div>
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            data-testid={`settings-nav-${id}`}
            onClick={() => useHw.getState().set('settingsSection', id)}
            aria-current={section === id}
            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12px] transition-colors ${section === id ? 'bg-cyan-400/[0.12] text-cyan-100 shadow-[inset_2px_0_0_#22d3ee]' : 'text-slate-300 hover:bg-white/[0.04]'}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-auto pr-1" data-testid={`settings-${section}`}>
        {section === 'overview' && <OverviewSection />}
        {section === 'readiness' && <ReadinessSection />}
        {section === 'controller' && <ControllerSection />}
        {section === 'mapping' && <MappingSection />}
        {section === 'audio' && <AudioRoutingSection />}
        {section === 'library' && (
          <div className="grid grid-cols-12 gap-3">
            <FoldersPanel />
            <HealthPanel />
            <InterchangePanel />
          </div>
        )}
        {section === 'analysis' && (
          <div className="grid grid-cols-12 gap-3">
            <AnalysisPanel />
          </div>
        )}
        {section === 'storage' && (
          <div className="grid grid-cols-12 gap-3">
            <StoragePanel />
          </div>
        )}
        {section === 'backup' && (
          <div className="grid grid-cols-12 gap-3">
            <BackupPanel />
          </div>
        )}
        {section === 'diagnostics' && <DiagnosticsSection />}
      </div>
    </div>
  );
}

const DENSITIES: Array<{ id: AppSettings['density']; label: string; hint: string }> = [
  { id: 'compact', label: 'Compact', hint: 'More on screen' },
  { id: 'standard', label: 'Standard', hint: 'Default' },
  { id: 'comfortable', label: 'Comfortable', hint: 'Larger text' },
  { id: 'performance', label: 'Performance', hint: 'Largest, for the booth' }
];

function OverviewSection() {
  const settings = useStore((s) => s.settings);
  const health = useStore((s) => s.health);
  const info = useStore((s) => s.info);
  const disk = useHw((s) => s.disk);
  const setDensity = async (d: AppSettings['density']) => useStore.getState().set('settings', await api.setSettings({ density: d }));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-[1.6fr_1fr]">
        <ControllerStatusCard />
        <ReadinessSummary />
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="DISPLAY DENSITY">
          <div className="grid grid-cols-2 gap-2" data-testid="density">
            {DENSITIES.map((d) => (
              <button
                key={d.id}
                data-testid={`density-${d.id}`}
                onClick={() => void setDensity(d.id)}
                className={`rounded-xl border px-3 py-2 text-left ${settings?.density === d.id ? 'border-cyan-300/50 bg-cyan-400/10 text-cyan-100' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]'}`}
              >
                <div className="font-display text-[12px] tracking-widest">{d.label.toUpperCase()}</div>
                <div className="text-[10px] text-slate-400">{d.hint}</div>
              </button>
            ))}
          </div>
        </Card>
        <Card title="MUSIC">
          <Row k="Tracks" v={health ? `${health.total} (${health.ok} available)` : '—'} />
          <Row k="Need analysis" v={health ? String(health.needsAnalysis) : '—'} />
          <Row k="Own productions" v={settings?.reasonFolder ?? '—'} />
        </Card>
        <Card title="STORAGE">
          <Row k="Data folder" v={info?.dataDir ?? '—'} />
          <Row k="Free space" v={disk ? `${fmtBytes(disk.freeBytes)} of ${fmtBytes(disk.totalBytes)}` : '—'} />
          <Row k="Version" v={`EchoLive ${info?.version ?? ''}`} />
        </Card>
      </div>
      <div className="grid grid-cols-12 gap-3">
        <AboutPanel />
      </div>
    </div>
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
