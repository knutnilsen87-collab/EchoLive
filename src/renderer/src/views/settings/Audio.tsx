import { Headphones, RefreshCw, Speaker, Square, Volume2 } from 'lucide-react';
import { engine, TEST_TONE_DBFS, type CueMode } from '../../audio/engine';
import { preview } from '../../audio/preview';
import { useEngine } from '../../hooks/hooks';
import { useHw } from '../../midi/hwStore';
import { api, errText, useStore } from '../../store/store';
import { Btn } from '../../components/ui';
import { Action, Card, HMeter, Row, useHardwareScans } from './common';

export function AudioRoutingSection() {
  const snap = useEngine(20);
  const settings = useStore((s) => s.settings);
  const toast = useStore((s) => s.toast);
  const hw = useHw();
  const { scanAudio, busy } = useHardwareScans();
  const outputs = (hw.outputs ?? []).filter((d) => d.deviceId !== 'communications');
  const label = (id: string) => (id ? outputs.find((d) => d.deviceId === id)?.label || 'Unknown device' : 'System default');
  const masterId = settings?.masterSinkId ?? '';
  const cueMode: CueMode = settings?.cueMode ?? 'off';
  const cueId = settings?.cueSinkId ?? '';
  const maxCh = snap.output.maxChannelCount;
  const pairs = maxCh ? Array.from({ length: Math.floor(maxCh / 2) }, (_, i) => `${i * 2 + 1}/${i * 2 + 2}`) : [];

  const saveSettings = async (patch: Parameters<typeof api.setSettings>[0]) => useStore.getState().set('settings', await api.setSettings(patch));

  const chooseMaster = async (id: string) => {
    try {
      await saveSettings({ masterSinkId: id });
      if (engine.ctx) await engine.setSink(id);
      else engine.sinkId = id;
      await preview.setSink(id);
      useHw.setState({ masterTested: false, headphonesTested: false });
      toast('success', 'Master output changed for EchoLive only. Windows settings are not changed.');
    } catch (e) {
      toast('error', `Could not switch output: ${errText(e)}`);
    }
  };

  const chooseCue = async (mode: CueMode, id: string) => {
    await saveSettings({ cueMode: mode, cueSinkId: id });
    await engine.configureCue(mode, id);
    useHw.setState({ headphonesTested: false });
    if (engine.cueError) toast('warning', engine.cueError);
  };

  const enable = async () => {
    try {
      await engine.init();
    } catch (e) {
      toast('error', errText(e));
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-[1.3fr_1fr]">
        <Card title="ROUTING" accent="cyan">
          <RoutingDiagram master={label(masterId)} cueMode={cueMode} cue={cueMode === 'separate-device' ? label(cueId) : cueMode === 'channel-pair' ? 'Master device · channels 3/4' : 'Not routed'} cueActive={snap.cue.active} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="label flex items-center gap-1">
                <Speaker className="h-3 w-3" /> MASTER OUTPUT
              </span>
              <select className="field !text-[15px]" value={masterId} onChange={(e) => void chooseMaster(e.target.value)} data-testid="output-select">
                <option value="">System default</option>
                {outputs
                  .filter((d) => d.deviceId !== 'default')
                  .map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || 'Output device'}
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="label flex items-center gap-1">
                <Headphones className="h-3 w-3" /> HEADPHONE CUE
              </span>
              <select className="field !text-[15px]" value={cueMode} onChange={(e) => void chooseCue(e.target.value as CueMode, cueId)} data-testid="cue-mode">
                <option value="off">Off — cue on the hardware mixer</option>
                <option value="separate-device">Separate output device</option>
                <option value="channel-pair" disabled={!maxCh || maxCh < 4}>
                  Channels 3/4 of the master device{maxCh && maxCh < 4 ? ' (not available: device reports 2 channels)' : !maxCh ? ' (start audio to detect)' : ''}
                </option>
              </select>
            </label>
            {cueMode === 'separate-device' && (
              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="label">HEADPHONE DEVICE</span>
                <select className="field !text-[15px]" value={cueId} onChange={(e) => void chooseCue('separate-device', e.target.value)} data-testid="cue-device">
                  <option value="">Choose…</option>
                  {outputs
                    .filter((d) => d.deviceId !== 'default' && d.deviceId !== masterId)
                    .map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || 'Output device'}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          {snap.cue.error && <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-2 text-[14px] text-amber-200">{snap.cue.error}</div>}
          <div className="flex flex-wrap items-center gap-2">
            <span className="label">PFL</span>
            {(['A', 'B'] as const).map((d) => (
              <Btn key={d} size="sm" active={snap.decks[d].pfl} disabled={!snap.ready} onClick={() => engine.togglePfl(d)} testId={`pfl-${d}`}>
                <Headphones className="h-3 w-3" /> DECK {d}
              </Btn>
            ))}
            <span className="label ml-2">PHONES LEVEL</span>
            <input type="range" className="slim w-32" min={0} max={1} step={0.01} value={snap.cue.level} onChange={(e) => engine.setCueLevel(Number(e.target.value))} aria-label="Headphone level" />
          </div>
        </Card>

        <Card title="TEST & METERS" accent="magenta">
          {!snap.ready ? (
            <Action onClick={() => void enable()} testId="audio-enable">
              <Volume2 className="h-4 w-4" /> ENABLE AUDIO
            </Action>
          ) : (
            <>
              <HMeter level={snap.masterLevel} label="MASTER" />
              <HMeter level={snap.cue.meter} label="HEADPHONES" />
              <p className="text-[14px] text-slate-400">
                Test tones start only when you press a button, fade in to {TEST_TONE_DBFS} dBFS and stop by themselves after 8 s. Turn the hardware volume down before the first test.
              </p>
              <div className="flex flex-wrap gap-2">
                <Action testId="test-master" onClick={() => void engine.startTestTone('master')} disabled={snap.testTone === 'master'}>
                  TEST MASTER
                </Action>
                <Action testId="test-headphones" tone="magenta" onClick={() => void engine.startTestTone('cue')} disabled={cueMode === 'off' || !snap.cue.active || snap.testTone === 'cue'}>
                  TEST HEADPHONES
                </Action>
                <Action testId="stop-test" tone="danger" onClick={() => engine.stopTestTone()} disabled={!snap.testTone}>
                  <Square className="h-4 w-4" /> STOP TEST
                </Action>
              </div>
              {snap.testTone === 'master' && (
                <div className="flex flex-wrap gap-2 text-[14px]">
                  <span className="self-center text-slate-300">440 Hz on the master. Do you hear it on {label(masterId)}?</span>
                  <Btn size="sm" cat="SAFETY" onClick={() => (useHw.setState({ masterTested: true }), engine.stopTestTone())} testId="confirm-master">
                    YES, ON THE MASTER
                  </Btn>
                  <Btn size="sm" onClick={() => (engine.stopTestTone(), toast('warning', 'Master not confirmed. Check the selected device, cables and hardware volume.'))}>NO</Btn>
                </div>
              )}
              {snap.testTone === 'cue' && (
                <div className="flex flex-wrap gap-2 text-[14px]">
                  <span className="self-center text-slate-300">660 Hz in the headphones. Is it only in the headphones?</span>
                  <Btn size="sm" cat="SAFETY" onClick={() => (useHw.setState({ headphonesTested: true }), engine.stopTestTone())} testId="confirm-headphones">
                    ONLY IN HEADPHONES
                  </Btn>
                  <Btn size="sm" onClick={() => (useHw.setState({ headphonesTested: false }), engine.stopTestTone(), toast('warning', 'Headphones are not isolated from the master. Choose a different headphone output.'))}>
                    ALSO ON THE MASTER
                  </Btn>
                </div>
              )}
              <div className="flex gap-3 font-mono text-[13px]">
                <span className={hw.masterTested ? 'text-emerald-300' : 'text-slate-500'}>MASTER {hw.masterTested ? 'TESTED' : 'NOT TESTED'}</span>
                <span className={hw.headphonesTested ? 'text-emerald-300' : 'text-slate-500'}>HEADPHONES {hw.headphonesTested ? 'ISOLATED' : 'NOT TESTED'}</span>
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <Card title="AUDIO BACKEND">
          <Row k="Backend" v="Web Audio (Chromium) · Windows shared mode" />
          <Row k="Sample rate" v={snap.output.sampleRate ? `${snap.output.sampleRate} Hz` : 'start audio to read'} />
          <Row k="Output channels" v={maxCh ? `${maxCh} reported by the master device` : 'start audio to read'} />
          <Row k="Channel pairs" v={pairs.length ? pairs.join(' · ') : '—'} />
          <Row k="Latency" v={snap.outputLatencyMs !== null ? `≈ ${snap.outputLatencyMs} ms (base ${snap.output.baseLatencyMs} ms)` : '—'} />
          <Row k="Buffer size" v="Managed by Chromium; not adjustable in this backend" />
          <Row k="ASIO" v="Not used. ASIO drivers are listed below but EchoLive cannot open them in this version." />
        </Card>
        <Card
          title="WINDOWS AUDIO DEVICES"
          right={
            <Btn size="xs" onClick={() => void scanAudio()} disabled={busy}>
              <RefreshCw className="h-3 w-3" /> RESCAN
            </Btn>
          }
        >
          {hw.audio ? (
            <>
              <Row k="XDJ-RX driver" v={hw.audio.pioneer.driver ?? 'not installed'} />
              <Row k="XDJ-RX playback" v={hw.audio.pioneer.playback ? 'available (Windows endpoint active)' : 'not available'} />
              <Row k="XDJ-RX recording" v={hw.audio.pioneer.recording ? 'available' : 'no active recording endpoint'} />
              <Row k="XDJ-RX ASIO" v={hw.audio.pioneer.asio ? 'driver installed (not used by EchoLive)' : 'not installed'} />
              <div className="label pt-1">ACTIVE PLAYBACK ENDPOINTS</div>
              <div className="space-y-0.5 font-mono text-[13px]">
                {hw.audio.endpoints
                  .filter((e) => e.flow === 'playback' && e.state === 'active')
                  .map((e, i) => (
                    <div key={i} className="flex gap-2">
                      <span className="flex-1 truncate text-slate-200">
                        {e.name} ({e.interfaceName})
                      </span>
                      <span className="text-slate-400">{e.channels ? `${e.channels} ch · ${e.sampleRate} Hz · ${e.bitDepth}-bit` : 'format unknown'}</span>
                    </div>
                  ))}
              </div>
              <p className="text-[13px] text-slate-500">Read from Windows. Formats are Windows shared-mode settings. Exclusive use by another app cannot be detected without opening the device.</p>
            </>
          ) : (
            <p className="text-slate-500">Scanning…</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function RoutingDiagram({ master, cue, cueMode, cueActive }: { master: string; cue: string; cueMode: CueMode; cueActive: boolean }) {
  const box = 'rounded-xl border px-3 py-2 text-[14px]';
  return (
    <div className="grid grid-cols-[auto_auto_1fr] items-center gap-x-2 gap-y-2" data-testid="routing-diagram">
      <div className={`${box} border-white/15 bg-white/[0.03] font-display tracking-[0.06em] text-white`}>DECK A + B</div>
      <span className="text-[#C9A66B]">→ MASTER →</span>
      <div className={`${box} truncate border-[#C9A66B]/40 bg-[#C9A66B]/[0.06] text-[#F3DDA6]`}>{master}</div>
      <div className={`${box} border-white/15 bg-white/[0.03] font-display tracking-[0.06em] text-white`}>PFL (CUE)</div>
      <span className={cueActive ? 'text-fuchsia-300' : 'text-slate-600'}>→ PHONES →</span>
      <div className={`${box} truncate ${cueMode !== 'off' && cueActive ? 'border-fuchsia-300/40 bg-fuchsia-400/[0.06] text-fuchsia-100' : 'border-white/10 text-slate-500'}`}>{cue}</div>
    </div>
  );
}
