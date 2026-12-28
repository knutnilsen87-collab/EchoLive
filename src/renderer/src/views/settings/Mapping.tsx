import { useEffect, useRef, useState } from 'react';
import { CircleStop, Radio, Trash2 } from 'lucide-react';
import { ACTIONS, ACTION_BY_ID, type ActionDef } from '@core/midi/actions';
import { classifyLearn, type LearnProposal } from '@core/midi/learn';
import { findConflicts, MappingError, removeMapping, setStatus, upsertMapping, VALUE_MODES, type Layer, type MidiMapping, type ValueMode } from '@core/midi/mapping';
import { describeAddress, type ParsedMidi } from '@core/midi/parse';
import { midi } from '../../midi/manager';
import { useHw } from '../../midi/hwStore';
import { errText, useStore } from '../../store/store';
import { Btn } from '../../components/ui';
import { Action, Card, MapBadge, useMidi } from './common';

const MODE_LABEL: Record<ValueMode, string> = {
  button: 'Momentary button',
  toggle: 'Toggle button',
  absolute: 'Absolute fader/knob (7-bit)',
  absolute14: 'Absolute fader/knob (14-bit)',
  'relative-2c': 'Relative encoder (1 / 127)',
  'relative-64': 'Relative encoder (64 centre)',
  pitch: 'Pitch bend (14-bit)'
};

const GROUPS: Array<{ title: string; filter: (a: ActionDef) => boolean }> = [
  { title: 'FIRST PRIORITY', filter: (a) => a.group !== 'cheat' && a.group !== 'mirror' && a.priority === 1 },
  { title: 'SECOND PRIORITY', filter: (a) => a.group !== 'cheat' && a.group !== 'mirror' && a.priority === 2 },
  { title: 'THIRD PRIORITY', filter: (a) => a.group !== 'cheat' && a.group !== 'mirror' && a.priority === 3 },
  { title: 'CHEAT DECK', filter: (a) => a.group === 'cheat' },
  { title: 'MIRROR ONLY (LIGHTS UP IN PERFORM)', filter: (a) => a.group === 'mirror' }
];

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function MappingSection() {
  useMidi();
  const hw = useHw();
  const toast = useStore((s) => s.toast);
  const [action, setAction] = useState('PLAY_A');
  const [layer, setLayer] = useState<Layer>('primary');
  const [learning, setLearning] = useState(false);
  const [captured, setCaptured] = useState<ParsedMidi[]>([]);
  const [proposal, setProposal] = useState<LearnProposal | null>(null);
  const [mode, setMode] = useState<ValueMode>('button');
  const [invert, setInvert] = useState(false);
  const [testing, setTesting] = useState<{ id: string; since: number } | null>(null);
  const buf = useRef<ParsedMidi[]>([]);
  const idle = useRef<number | null>(null);

  const def = ACTION_BY_ID.get(action)!;
  const profile = hw.profile;

  const stopLearn = (finish = true) => {
    midi.learnSink = null;
    if (idle.current) window.clearTimeout(idle.current);
    idle.current = null;
    setLearning(false);
    if (!finish) return;
    const p = classifyLearn(buf.current, def.shape);
    setProposal(p);
    if (p) {
      setMode(p.valueMode === 'button' && def.shape === 'button' ? 'button' : p.valueMode);
      setInvert(false);
    } else toast('warning', 'No usable MIDI message received. Is the controller connected and in MIDI mode?');
  };

  const startLearn = () => {
    if (midi.state !== 'connected') return toast('warning', 'Connect MIDI first.');
    if (!midi.controllerInputs.length && !midi.listenAll) return toast('warning', 'The XDJ-RX MIDI input is not present.');
    buf.current = [];
    setCaptured([]);
    setProposal(null);
    setLearning(true);
    midi.learnSink = (msg) => {
      if (msg.channel === null) return;
      buf.current.push(msg);
      setCaptured([...buf.current.slice(-40)]);
      if (idle.current) window.clearTimeout(idle.current);
      // Finish 1.2 s after the control stops moving.
      idle.current = window.setTimeout(() => stopLearn(true), 1200);
    };
  };

  useEffect(() => () => {
    midi.learnSink = null;
  }, []);

  const save = async (replace = false) => {
    if (!proposal) return;
    const m: MidiMapping = {
      id: uid(),
      action,
      layer,
      address: proposal.address,
      valueMode: mode,
      ...(mode === 'absolute14' && proposal.lsbNumber !== undefined ? { lsbNumber: proposal.lsbNumber } : {}),
      ...(invert ? { invert: true } : {}),
      status: 'LEARNED',
      deviceName: midi.controllerInputs[0]?.name ?? 'XDJ-RX',
      createdAt: new Date().toISOString()
    };
    try {
      await hw.saveProfile(upsertMapping(profile, m, { replace }));
      setProposal(null);
      toast('success', `${def.label} saved. Press TEST, then use the control to verify it.`);
    } catch (e) {
      toast(e instanceof MappingError ? 'warning' : 'error', errText(e));
    }
  };

  const conflicts = proposal ? findConflicts(profile, { id: '__new', action, layer, address: proposal.address, valueMode: mode, status: 'LEARNED', deviceName: '', createdAt: '' }) : [];
  const controlConflict = conflicts.find((c) => c.kind === 'same-control');
  const cheatBlocked = !!controlConflict && def.group === 'cheat' && ACTION_BY_ID.get(controlConflict.existing.action)?.group !== 'cheat';

  // test detection: a mapped message for the mapping under test arrived after TEST was pressed
  const testHit = testing
    ? midi.monitor.latest(80).some((e) => {
        const m = profile.mappings.find((x) => x.id === testing.id);
        return !!m && e.t >= testing.since && !!e.mapped && e.mapped.startsWith(ACTION_BY_ID.get(m.action)?.label ?? '\u0000');
      })
    : false;

  const markUnsupported = async (actionId: string) => {
    const m: MidiMapping = { id: uid(), action: actionId, layer: 'primary', address: null, valueMode: 'button', status: 'UNSUPPORTED', deviceName: 'XDJ-RX', note: 'Marked by the user: no MIDI message in the current operating mode (hardware-only control).', createdAt: new Date().toISOString() };
    await hw.saveProfile(upsertMapping(profile, m));
  };

  return (
    <div className="space-y-3">
      <Card title="MIDI LEARN" accent="magenta">
        <ol className="grid gap-1 text-[14px] text-slate-400 sm:grid-cols-3 lg:grid-cols-5">
          {['1 · Choose an action', '2 · Press LEARN', '3 · Move the control', '4 · Check and confirm', '5 · TEST and verify'].map((s) => (
            <li key={s} className="rounded-lg bg-white/[0.03] px-2 py-1">
              {s}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="label">ACTION</span>
            <select className="field min-w-[240px] !text-[15px]" value={action} onChange={(e) => setAction(e.target.value)} data-testid="learn-action">
              {GROUPS.map((g) => (
                <optgroup key={g.title} label={g.title}>
                  {ACTIONS.filter(g.filter).map((a) => {
                    const m = profile.mappings.find((x) => x.action === a.id && x.layer === layer);
                    return (
                      <option key={a.id} value={a.id}>
                        {a.label}
                        {m ? ` — ${m.status}` : ''}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">LAYER</span>
            <select className="field !text-[15px]" value={layer} onChange={(e) => setLayer(e.target.value as Layer)}>
              <option value="primary">Primary</option>
              <option value="shift">Secondary (while holding the layer control)</option>
            </select>
          </label>
          {!learning ? (
            <Action tone="magenta" onClick={startLearn} testId="learn-start" disabled={midi.state !== 'connected'}>
              <Radio className="h-4 w-4" /> LEARN
            </Action>
          ) : (
            <Action tone="neutral" onClick={() => stopLearn(true)}>
              <CircleStop className="h-4 w-4" /> STOP
            </Action>
          )}
        </div>
        {midi.state !== 'connected' && <p className="text-[14px] text-amber-300">Connect MIDI (Controller section) to learn controls.</p>}
        {learning && (
          <div className="rounded-xl border border-fuchsia-300/30 bg-fuchsia-400/[0.06] p-3" data-testid="learn-waiting">
            <div className="font-display tracking-[0.06em] text-fuchsia-100">MOVE THE CONTROL FOR “{def.label.toUpperCase()}” NOW</div>
            <div className="font-mono text-[13px] text-slate-300">
              {captured.length ? `${buf.current.length} messages · last ${captured[captured.length - 1].hex}` : 'Waiting for a message… (MIDI actions are paused while learning)'}
            </div>
          </div>
        )}
        {proposal && (
          <div className="space-y-2 rounded-xl border border-[#C9A66B]/30 bg-[#C9A66B]/[0.05] p-3" data-testid="learn-proposal">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display tracking-[0.06em] text-[#F3DDA6]">DETECTED: {proposal.description}</span>
              <MapBadge status="DETECTED" />
            </div>
            <div className="font-mono text-[13px] text-slate-300">
              {proposal.messages} messages · values {proposal.values.join(', ')}
              {proposal.others.length ? ` · also moved: ${proposal.others.join(', ')}` : ''}
            </div>
            <div className="text-[14px] text-slate-300">{proposal.reason}</div>
            <div className="flex flex-wrap items-center gap-2">
              <select className="field !text-[15px]" value={mode} onChange={(e) => setMode(e.target.value as ValueMode)}>
                {VALUE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABEL[m]}
                  </option>
                ))}
              </select>
              {def.shape === 'continuous' && (
                <label className="flex items-center gap-1 text-[14px]">
                  <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} /> Invert direction
                </label>
              )}
            </div>
            {controlConflict && (
              <div className="text-[14px] text-amber-300">
                {cheatBlocked ? 'This control is a DJ control. Cheat Deck actions never replace DJ controls — use the secondary layer or another control.' : `Duplicate: this control is already assigned to ${ACTION_BY_ID.get(controlConflict.existing.action)?.label}.`}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {!controlConflict && (
                <Action onClick={() => void save(false)} testId="learn-confirm">
                  CONFIRM & SAVE
                </Action>
              )}
              {controlConflict && !cheatBlocked && (
                <Action tone="magenta" onClick={() => void save(true)} testId="learn-replace">
                  REPLACE ASSIGNMENT
                </Action>
              )}
              <Action tone="neutral" onClick={() => setProposal(null)}>
                DISCARD
              </Action>
            </div>
          </div>
        )}
      </Card>

      <Card title={`MAPPINGS · ${profile.name.toUpperCase()}`}>
        <p className="text-[14px] text-slate-400">
          Statuses are per mapping. DOCUMENTED = official Pioneer message list (none entered yet), DETECTED = seen from the device, LEARNED = you confirmed it, VERIFIED = you tested it with the controller, UNSUPPORTED = no MIDI in the current mode.
        </p>
        {GROUPS.map((g) => (
          <div key={g.title} className="space-y-1">
            <div className="label pt-1">{g.title}</div>
            {ACTIONS.filter(g.filter).map((a) => {
              const ms = profile.mappings.filter((m) => m.action === a.id);
              return (
                <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/[0.02] px-2 py-1.5" data-testid={`map-row-${a.id}`}>
                  <span className="w-48 shrink-0 text-[15px] text-slate-100">{a.label}</span>
                  {!ms.length && <span className="flex-1 font-mono text-[13px] text-slate-500">not mapped</span>}
                  {!ms.length && (
                    <>
                      <Btn size="xs" onClick={() => setAction(a.id)}>
                        SELECT
                      </Btn>
                      <Btn size="xs" onClick={() => void markUnsupported(a.id)} title="The control exists but sends no MIDI in the current operating mode">
                        HARDWARE-ONLY
                      </Btn>
                    </>
                  )}
                  {ms.map((m) => (
                    <div key={m.id} className="flex flex-1 flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] text-slate-300">{m.address ? describeAddress(m.address) : '—'}</span>
                      {m.layer === 'shift' && <span className="font-mono text-[12px] text-fuchsia-300">SECONDARY</span>}
                      <span className="font-mono text-[13px] text-slate-500">{m.status === 'UNSUPPORTED' ? '' : MODE_LABEL[m.valueMode]}</span>
                      <MapBadge status={m.status} />
                      <span className="flex-1" />
                      {m.status !== 'UNSUPPORTED' && (
                        <Btn
                          size="xs"
                          active={testing?.id === m.id}
                          onClick={() => {
                            midi.setPaused(false);
                            setTesting(testing?.id === m.id ? null : { id: m.id, since: Date.now() });
                          }}
                        >
                          {testing?.id === m.id ? (testHit ? 'RECEIVED ✓' : 'USE THE CONTROL…') : 'TEST'}
                        </Btn>
                      )}
                      {testing?.id === m.id && testHit && m.status !== 'VERIFIED' && (
                        <Btn size="xs" cat="SAFETY" onClick={() => void hw.saveProfile(setStatus(profile, m.id, 'VERIFIED')).then(() => setTesting(null))} testId={`verify-${a.id}`}>
                          IT WORKED — VERIFY
                        </Btn>
                      )}
                      <Btn
                        size="xs"
                        onClick={() => {
                          setAction(a.id);
                          setLayer(m.layer);
                          window.scrollTo({ top: 0 });
                        }}
                      >
                        EDIT
                      </Btn>
                      <Btn size="xs" onClick={() => void hw.saveProfile(removeMapping(profile, m.id))} title="Clear this mapping">
                        <Trash2 className="h-3 w-3" />
                      </Btn>
                    </div>
                  ))}
                </div>
              );
            })}
            {g.title === 'CHEAT DECK' && (
              <p className="text-[14px] text-slate-400">
                Cheat Deck controls run a function only when its on-screen pad is available in Perform; assigning a button never makes an unavailable function available. TAKE OVER stays on screen and on the T key whatever is assigned. Cheat Deck actions cannot take over a control that is already a DJ control — use the secondary layer.
              </p>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}
