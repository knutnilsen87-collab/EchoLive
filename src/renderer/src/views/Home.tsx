import { useState } from 'react';
import { Cpu, Disc, FolderPlus, Headphones, Music, Sparkles, Wand2 } from 'lucide-react';
import { api, errText, useStore } from '../store/store';
import { Btn, Panel, ProgressBar } from '../components/ui';

// Silent onboarding: one clear primary action based on where the user is. No tutorial overlays.

export function HomeView() {
  const { tracks, sets, info, scan, analysis, health, setView, toast } = useStore();
  const [busy, setBusy] = useState(false);
  const realTracks = tracks.filter((t) => !t.isDemo);
  const analysed = tracks.filter((t) => t.analysisState === 'done').length;
  const hasSets = sets.some((s) => s.currentVersionId);
  const hwChecked = localStorage.getItem('echolive.hwChecked') === '1';

  const step = !tracks.length ? 'add' : !hasSets ? 'generate' : localStorage.getItem('echolive.previewed') !== '1' ? 'preview' : 'perform';

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast('error', errText(e));
    } finally {
      setBusy(false);
    }
  };

  const primary = {
    add: {
      icon: FolderPlus,
      title: 'Add your music',
      text: 'Choose a folder. EchoLive reads it, never moves, renames or changes your files, and keeps watching it for new exports.',
      action: (
        <div className="flex flex-wrap gap-2">
          <Btn testId="home-add-folder" size="lg" cat="primary" onClick={() => void run(async () => (await api.addFolderDialog()) && toast('info', 'Scanning folder…'))}>
            <FolderPlus className="w-4 h-4" /> ADD MUSIC FOLDER
          </Btn>
          {info?.reasonFolderExists && (
            <Btn size="lg" cat="autopilot" onClick={() => void run(async () => {
              await api.addFolderPath(info.reasonFolder);
              toast('info', 'Scanning your Reason exports (read-only)…');
            })}>
              <Music className="w-4 h-4" /> ADD REASON EXPORTS
            </Btn>
          )}
          <Btn size="lg" onClick={() => void run(async () => (await api.addFilesDialog()) > 0 && toast('info', 'Adding files…'))}>ADD FILES</Btn>
          <Btn size="lg" onClick={() => void run(async () => toast('info', `${await api.loadDemo()} generated demo tracks added (clearly marked DEMO).`))} title="Generated test audio, kept apart from your music">
            TRY DEMO AUDIO
          </Btn>
        </div>
      )
    },
    generate: {
      icon: Sparkles,
      title: 'Generate a set',
      text: `You have ${tracks.length} track${tracks.length === 1 ? '' : 's'}${analysed < tracks.length ? ` (${analysed} analysed so far)` : ''}. AutoSet builds three alternatives from measured BPM, key and energy — and says what it doesn’t know.`,
      action: (
        <Btn testId="home-generate" size="lg" cat="primary" onClick={() => setView('autoset')}>
          <Wand2 className="w-4 h-4" /> OPEN AUTOSET
        </Btn>
      )
    },
    preview: {
      icon: Headphones,
      title: 'Preview transitions',
      text: 'Listen to each planned transition, adjust length and timing, and approve the ones you like before the show.',
      action: (
        <Btn size="lg" cat="primary" onClick={() => setView('prepare')}>
          <Headphones className="w-4 h-4" /> OPEN PREPARE
        </Btn>
      )
    },
    perform: {
      icon: Disc,
      title: 'Open Perform',
      text: 'Two decks, mixer, Cheat Deck and Artist Mode. Nothing starts by itself — you press play.',
      action: (
        <Btn size="lg" cat="primary" onClick={() => setView('perform')}>
          <Disc className="w-4 h-4" /> OPEN PERFORM
        </Btn>
      )
    }
  }[step];
  const Icon = primary.icon;

  return (
    <div className="h-full overflow-auto px-6 py-5">
      <div className="max-w-5xl mx-auto space-y-4">
        <section className="glass-panel rounded-3xl p-8 relative overflow-hidden" data-testid="home-primary">
          <div aria-hidden className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-[radial-gradient(circle,rgba(201,166,107,0.16),transparent_65%)]" />
          <div className="relative flex items-start gap-6">
            <div className="w-16 h-16 rounded-2xl gold-metal flex items-center justify-center shrink-0 shadow-[0_12px_30px_-10px_rgba(201,166,107,0.7)]">
              <Icon className="w-7 h-7 text-[#16120a]" />
            </div>
            <div className="space-y-5 flex-1">
              <div className="space-y-1.5">
                <div className="label"><span className="gold-text">NEXT STEP</span></div>
                <h1 className="font-display text-[34px] leading-tight tracking-tight text-white">{primary.title}</h1>
                <p className="text-[17px] leading-relaxed text-slate-300 max-w-2xl">{primary.text}</p>
              </div>
              <div className={busy ? 'opacity-60 pointer-events-none' : ''}>{primary.action}</div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Panel title="LIBRARY" bodyClass="p-5 space-y-3 text-[15px]">
            <Row k="Tracks" v={`${realTracks.length}${health?.demoTracks ? ` + ${health.demoTracks} demo` : ''}`} />
            <Row k="Analysed" v={`${analysed}/${tracks.length}`} />
            <Row k="Missing / offline" v={`${(health?.missing ?? 0) + (health?.offline ?? 0)}`} />
            {scan && (scan.state === 'scanning' || scan.state === 'paused') && (
              <div className="space-y-1">
                <div className="text-[13px] font-mono text-sky-300">
                  {scan.state === 'paused' ? 'Paused' : 'Scanning'} {scan.processed}/{scan.discovered}
                </div>
                <ProgressBar value={scan.discovered ? scan.processed / scan.discovered : 0} />
              </div>
            )}
            {analysis && analysis.queued + analysis.running > 0 && (
              <div className="space-y-1">
                <div className="text-[13px] font-mono text-purple-300">Analysing · {analysis.queued + analysis.running} left</div>
                <ProgressBar value={analysis.done / Math.max(1, analysis.done + analysis.queued + analysis.running)} color="#A78BFA" />
              </div>
            )}
            <Btn onClick={() => setView('library')}>OPEN LIBRARY</Btn>
          </Panel>
          <Panel title="SETS" bodyClass="p-5 space-y-3 text-[15px]">
            <Row k="Saved sets" v={String(sets.length)} />
            {sets.slice(0, 4).map((s) => (
              <div key={s.id} className="flex justify-between text-[14px]">
                <span className="truncate">{s.name}</span>
                <span className="font-mono text-slate-400">{s.status.replace('_', ' ')}</span>
              </div>
            ))}
            <div className="flex gap-1.5">
              <Btn onClick={() => setView('autoset')}>AUTOSET</Btn>
              <Btn onClick={() => setView('prepare')}>PREPARE</Btn>
            </div>
          </Panel>
          <Panel title="CONTROLLER" bodyClass="p-5 space-y-3 text-[15px]">
            <p className="text-slate-300">Pioneer XDJ-RX (original). Check what Windows sees and choose your audio output.</p>
            {!hwChecked && <p className="text-[13px] text-amber-300">Not checked yet.</p>}
            <Btn cat={hwChecked ? undefined : 'safety'} onClick={() => setView('settings')}>
              <Cpu className="w-3.5 h-3.5" /> CONNECT YOUR CONTROLLER
            </Btn>
          </Panel>
        </div>

        <p className="text-[13px] text-slate-600 text-center pt-2">
          Data: {info?.dataDir} · Music stays where it is · Nothing leaves this computer
        </p>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-400">{k}</span>
      <span className="font-mono font-medium text-white">{v}</span>
    </div>
  );
}
