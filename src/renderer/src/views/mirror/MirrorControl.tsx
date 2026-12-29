import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { controlName, type SurfaceControl } from '@core/midi/xdjrx';
import { dim, LED, spunMetal } from './look';

// One control of the on-screen XDJ-RX. A lamp has three levels: resting (as on the powered unit),
// lit (the function is on) and hot (being touched, here or on the hardware).

const RESET: Record<string, number> = { VOLUME: 1, CROSSFADER: 0.5, HW_HP_LEVEL: 0.7 };

interface ControlProps {
  c: SurfaceControl;
  value: number | null;
  physical: number | null;
  lit: boolean;
  glow: boolean;
  /** Setup and practice: gold ring. */
  next: boolean;
  /** Guidance: the control's own light breathes. */
  pulse: boolean;
  /** Guidance points elsewhere: a little darker, still readable. */
  calm: boolean;
  dimmed: boolean;
  face?: string;
  angle?: number;
  onPress?: () => void;
  /** The button was let go, also when the view closes while it is held. */
  onRelease?: () => void;
  onValue?: (v: number) => void;
  onStep?: (n: number) => void;
  onHover: (id: string | null) => void;
}

export function MirrorControl({ c, value, physical, lit, glow, next, pulse, calm, dimmed, face, angle = 0, onPress, onRelease, onValue, onStep, onHover }: ControlProps) {
  const drag = useRef<{ x: number; y: number; v: number } | null>(null);
  const [down, setDown] = useState(false);
  const held = useRef<(() => void) | null>(null);
  const letGo = () => {
    held.current?.();
    held.current = null;
  };
  useEffect(() => letGo, []);
  const name = controlName(c.id);
  const hot = glow || down;
  const ghost = physical !== null && value !== null && Math.abs(physical - value) > 0.05 ? physical : null;
  const title = ghost !== null ? `${name}: the physical control is elsewhere. Move it to the solid position to pick it up.` : name;
  const ring = next ? 'mirror-next' : pulse ? 'mirror-pulse' : '';
  const box: CSSProperties = { left: c.x - c.w / 2, top: c.y - c.h / 2, width: c.w, height: c.h, opacity: dimmed ? 0.35 : 1, filter: calm && !hot ? 'brightness(.72)' : undefined, transition: 'filter .4s', ['--led' as string]: LED[c.kind === 'pad' ? 'blue' : c.led === 'none' ? 'white' : c.led] };

  const onPointerDown = (e: RPointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDown(true);
    if (onPress) {
      held.current = onRelease ?? null;
      return onPress();
    }
    drag.current = { x: e.clientX, y: e.clientY, v: value ?? 0.5 };
  };
  const onPointerMove = (e: RPointerEvent<HTMLElement>) => {
    const s = drag.current;
    if (!s || !onValue) return;
    const r = e.currentTarget.getBoundingClientRect();
    let v: number;
    if (c.kind === 'fader-h') v = s.v + (e.clientX - s.x) / (r.width * 0.8);
    else if (c.kind === 'fader-v') v = s.v + ((c.id.startsWith('TEMPO') ? 1 : -1) * (e.clientY - s.y)) / (r.height * 0.86);
    else v = s.v + (s.y - e.clientY) / 160;
    onValue(Math.max(0, Math.min(1, v)));
  };
  const end = () => {
    letGo();
    drag.current = null;
    setDown(false);
  };
  const reset = () => onValue?.(RESET[c.id.replace(/_[AB]$/, '')] ?? 0.5);
  // Down means the next row for the selector, but less for a level.
  const downStep = c.id === 'BROWSE' ? 1 : -1;
  const step = (n: number) => (onStep ? onStep(n) : onValue && value !== null ? onValue(Math.max(0, Math.min(1, value + n * 0.03))) : undefined);
  const common = {
    'data-control': c.id,
    'data-lit': lit || undefined,
    'data-glow': hot || undefined,
    'data-next': next || pulse || undefined,
    'aria-label': name,
    title,
    onPointerEnter: () => onHover(c.id),
    onPointerLeave: () => onHover(null),
    onPointerDown,
    onPointerMove,
    onPointerUp: end,
    onPointerCancel: end
  };

  if (c.kind === 'steel' || c.kind === 'round' || c.kind === 'key' || c.kind === 'pad') {
    const look = buttonLook(c, lit, hot);
    const text = face ?? c.face ?? '';
    return (
      <button type="button" {...common} aria-pressed={lit} onKeyDown={(e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (!e.repeat) { held.current = onRelease ?? null; onPress?.(); } }} onKeyUp={letGo} onBlur={letGo} className={`mirror-ctl ${ring}`} style={{ ...box, ...look }}>
        {text}
      </button>
    );
  }

  const slider = {
    ...common,
    role: 'slider',
    tabIndex: 0,
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-valuenow': value === null ? undefined : Math.round(value * 100),
    onDoubleClick: reset,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (onPress && (e.key === 'Enter' || e.key === ' ') && !e.repeat) onPress();
      else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') step(e.key === 'ArrowUp' ? -downStep : 1);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') step(e.key === 'ArrowDown' ? downStep : -1);
      else return;
      e.preventDefault();
    },
    onWheel: (e: React.WheelEvent) => step(downStep * Math.sign(e.deltaY))
  };

  if (c.kind === 'fader-v' || c.kind === 'fader-h') {
    const vertical = c.kind === 'fader-v';
    const tempo = c.id.startsWith('TEMPO');
    const pos = (v: number) => 7 + (tempo || !vertical ? v : 1 - v) * 86;
    const cap = (v: number): CSSProperties => (vertical ? { top: `${pos(v)}%`, left: '50%', width: tempo ? 54 : 62, height: 30 } : { left: `${pos(v)}%`, top: '50%', width: 28, height: 70 });
    const n = tempo ? 31 : 11;
    return (
      <div {...slider} className={`mirror-ctl ${ring}`} style={{ ...box, borderRadius: 9, cursor: vertical ? 'ns-resize' : 'ew-resize', ...(tempo ? { background: 'linear-gradient(90deg, #0c0d0f, #1a1c20 50%, #0c0d0f)', border: '2px solid #060708', boxShadow: 'inset 0 3px 10px #000, 0 0 0 1px rgba(255,255,255,.13)' } : {}) }}>
        {Array.from({ length: n }).map((_, i) => {
          const at = `${7 + (i * 86) / (n - 1)}%`;
          const major = i % 5 === 0;
          const color = major ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.38)';
          return <span key={i} className="absolute" style={vertical ? { top: at, left: tempo ? '14%' : 0, right: tempo ? '14%' : 0, height: 1.5, background: color } : { left: at, top: '12%', bottom: '12%', width: 2, background: color }} />;
        })}
        <span className="absolute" style={{ background: 'linear-gradient(90deg, #000, #0a0b0c 60%, #2a2d31)', boxShadow: '0 0 0 1px rgba(255,255,255,.08)', borderRadius: 5, ...(vertical ? { left: '50%', top: '4%', bottom: '4%', width: 10, marginLeft: -5 } : { top: '50%', left: '2%', right: '2%', height: 10, marginTop: -5 }) }} />
        {ghost !== null && <span className="mirror-ghost" style={cap(ghost)} />}
        {value !== null && (
          <span className={`mirror-cap ${vertical ? '' : 'mirror-cap-h'}`} style={{ ...cap(value), ...(hot ? { boxShadow: '0 0 20px 4px #BFE2FF' } : {}) }}>
            <span style={vertical ? { left: 0, right: 0, top: '50%', height: 4, marginTop: -2 } : { top: 0, bottom: 0, left: '50%', width: 4, marginLeft: -2 }} />
          </span>
        )}
      </div>
    );
  }

  if (c.kind === 'jog') return <div {...slider} className={`mirror-ctl ${ring}`} style={{ ...box, ...JOG_EDGE, cursor: 'ew-resize', ...(hot ? { boxShadow: '0 0 40px 8px #57BEFF' } : {}) }}><JogFace on={lit} angle={angle} /></div>;

  const v = value ?? physical ?? 0.5;
  if (c.kind === 'encoder')
    return (
      <div {...slider} className={`mirror-ctl ${ring}`} style={{ ...box, borderRadius: '50%', background: 'radial-gradient(circle, #1b1d20 60%, #0a0b0c)', border: '2.5px solid #dfe4ea', boxShadow: hot ? '0 0 24px 5px #BFE2FF' : '0 6px 14px rgba(0,0,0,.8)', cursor: 'ns-resize' }}>
        <span className="pointer-events-none absolute inset-[9%] rounded-full" style={{ background: RIBS }} />
        <span className="pointer-events-none absolute inset-[23%] rounded-full" style={{ background: spunMetal('#1d1f22', '#4b4f55', '#a4a9b0', 20), boxShadow: '0 0 0 2px #0a0b0c, inset 0 1px 2px rgba(255,255,255,.5)' }} />
      </div>
    );

  const pale = c.id.startsWith('TRIM') || c.id.startsWith('FILTER');
  return (
    <div {...slider} className={`mirror-ctl ${ring}`} style={{ ...box, borderRadius: '50%', border: `2.5px solid ${hot ? '#fff' : c.id.startsWith('EQ') || pale ? '#dfe4ea' : '#5b6068'}`, background: '#0b0c0e', boxShadow: hot ? '0 0 22px 5px #BFE2FF' : '0 5px 12px rgba(0,0,0,.85)', cursor: 'ns-resize' }}>
      {ghost !== null && (
        <span className="pointer-events-none absolute inset-[-9px]" style={{ transform: `rotate(${(ghost - 0.5) * 270}deg)` }}>
          <span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white bg-black" />
        </span>
      )}
      {/* The grip turns, the light on it does not. */}
      <span className="pointer-events-none absolute inset-[4%] rounded-full" style={{ background: pale ? 'repeating-conic-gradient(#6f747b 0 9deg, #b9bec5 9deg 18deg)' : RIBS, transform: `rotate(${(v - 0.5) * 270}deg)` }} />
      <span className="pointer-events-none absolute inset-[15%] rounded-full" style={{ background: pale ? spunMetal('#777c83', '#b4b9c0', '#f4f6f8', 300) : 'radial-gradient(circle at 42% 28%, #5d6269, #26292d 48%, #101214)', boxShadow: '0 1px 3px rgba(0,0,0,.8), inset 0 1px 1px rgba(255,255,255,.35)' }} />
      <span className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${(v - 0.5) * 270}deg)` }}>
        <span className="absolute left-1/2 top-[1%] h-[47%] w-[5px] -translate-x-1/2 rounded-full" style={{ background: pale ? '#0c0d0f' : '#fff', boxShadow: '0 0 3px rgba(0,0,0,.8)' }} />
      </span>
    </div>
  );
}

const RIBS = 'repeating-conic-gradient(#0c0d0f 0 9deg, #34383d 9deg 18deg)';

function buttonLook(c: SurfaceControl, lit: boolean, hot: boolean): CSSProperties {
  const led = LED[c.led];
  const on = lit || hot;
  const text = c.face ?? '';
  const round: CSSProperties = { borderRadius: '50%' };
  if (c.kind === 'steel')
    return {
      ...round,
      fontSize: c.led === 'amber' ? 21 : 17,
      color: c.led === 'amber' ? (on ? '#FFC65C' : '#F2C67A') : '#0d0f11',
      textShadow: c.led === 'amber' ? '0 1px 3px #000, 0 0 2px #000' : '0 1px 0 rgba(255,255,255,.35)',
      background: c.led === 'amber' ? spunMetal('#3f4247', '#6d7177', '#b3b7bc', 20) : spunMetal('#5b5f65', '#8b9097', '#d9dce0', 20),
      border: `6px solid ${on ? led : dim(led, 72)}`,
      boxShadow: `${on ? `0 0 26px 5px ${led}, inset 0 0 12px ${led}` : `0 0 7px ${dim(led, 45)}`}, inset 0 0 0 3px #0b0c0e, 0 0 0 4px #08090a, 0 0 0 5px rgba(255,255,255,.16)`
    };
  if (c.kind === 'pad')
    return {
      borderRadius: 7,
      fontSize: 27,
      color: on ? '#06203a' : '#EAF4FF',
      background: hot ? 'radial-gradient(circle, #fff 20%, #8fdcff)' : lit ? 'radial-gradient(ellipse at 50% 45%, #a5ebff, #45c1ff 60%, #1f9ff0)' : 'radial-gradient(ellipse at 50% 45%, #2b6fbb, #174a87 70%, #113a6d)',
      border: `2px solid ${on ? '#c4f1ff' : '#3f87d6'}`,
      boxShadow: on ? '0 0 24px 4px #2EA8FF, 0 0 0 3px #08090a' : '0 0 8px rgba(46,130,255,.4), 0 0 0 3px #08090a'
    };
  // Buttons that are one whole lamp: LOOP IN/OUT and effect ON/OFF.
  if (c.kind === 'round' && c.led === 'amber' && c.w >= 50)
    return {
      ...round,
      background: on ? 'radial-gradient(circle at 50% 42%, #fff3cf, #ffc956 45%, #f79a16)' : 'radial-gradient(circle at 50% 42%, #e9ae4c, #b9771d 60%, #8a5510)',
      border: '3px solid #17130c',
      boxShadow: `0 0 0 2px ${on ? '#8d6525' : '#5b452066'}, 0 0 ${on ? '28px 5px #FFA51F' : '9px rgba(255,165,31,.35)'}`
    };
  // Headphone CUE keys are lit plates with dark print.
  if (c.kind === 'key' && c.led === 'amber')
    return {
      borderRadius: 5,
      fontSize: 14,
      color: on ? '#201200' : '#FFE1AC',
      background: on ? 'linear-gradient(180deg, #ffd277, #ffa928)' : 'linear-gradient(180deg, #7a5216, #5b3c0e)',
      border: `2px solid ${on ? '#ffe0a0' : '#a8742a'}`,
      boxShadow: on ? '0 0 20px 3px #FFA51F' : 'none'
    };
  if (c.led === 'red' && c.kind === 'key')
    return { borderRadius: 5, fontSize: 15, color: '#fff', background: on ? 'linear-gradient(180deg, #ff8a90, #ff2836)' : 'linear-gradient(180deg, #a3272f, #74161d)', border: `2px solid ${on ? '#ffc4c7' : '#d2474f'}`, boxShadow: on ? '0 0 22px 4px #FF3B47' : '0 0 8px rgba(255,59,71,.35)' };
  const size = text === 'GATE/COMP' ? 9.5 : text.length > 8 ? 11.5 : text.length > 5 ? (c.kind === 'round' ? 8.5 : 12.5) : text.length > 3 ? (c.kind === 'round' ? 12 : 14) : 15;
  if (c.kind === 'round')
    return {
      ...round,
      fontSize: size,
      color: hot ? '#08090a' : c.led === 'none' ? '#EEF1F5' : c.led === 'white' ? '#F4F8FF' : dim(led, on ? 100 : 78, '#ffffff'),
      background: hot ? led : 'radial-gradient(circle at 42% 28%, #555a61, #1d2023 55%, #0b0c0e)',
      border: `${c.led === 'none' ? 2 : 3}px solid ${on ? led : c.led === 'none' ? '#07080a' : dim(led, 62)}`,
      boxShadow: on ? `0 0 18px 3px ${led}` : c.led === 'none' ? '0 0 0 1px rgba(255,255,255,.2), 0 3px 7px rgba(0,0,0,.8)' : `0 0 7px ${dim(led, 45)}, 0 0 0 2px #07080a`
    };
  const resting = c.led === 'none' ? '#7b828b' : c.led === 'green' ? '#8c939c' : dim(led, 72);
  return {
    borderRadius: 5,
    fontSize: size,
    color: hot ? '#08090a' : '#F6F9FC',
    background: hot ? led : on ? dim(led, 36, '#07090c') : c.led === 'blue' ? 'linear-gradient(180deg, #10294c, #0b1a30)' : 'linear-gradient(180deg, #2a2d32, #131518)',
    border: `2.5px solid ${on ? led : resting}`,
    boxShadow: on ? `0 0 18px 3px ${led}, inset 0 0 10px ${dim(led, 60)}` : c.led === 'blue' ? '0 0 8px rgba(61,155,255,.4)' : '0 2px 5px rgba(0,0,0,.7)'
  };
}

// ------------------------------------------------------------------ jog wheel

const JOG_EDGE: CSSProperties = {
  borderRadius: '50%',
  background: 'conic-gradient(from 0deg, #c3cbd4, #6fb9e6 60deg, #35a7e6 100deg, #2a7fb4 150deg, #59616a 200deg, #a9b1ba 250deg, #f2f5f8 310deg, #c3cbd4)',
  boxShadow: '0 14px 34px rgba(0,0,0,.85), 0 0 18px rgba(53,167,230,.28)'
};

const DIMPLES = 26;

function JogFace({ on, angle }: { on: boolean; angle: number }) {
  const glow = on ? 1 : 0.6;
  return (
    <>
      <span className="pointer-events-none absolute inset-[1.6%] rounded-full" style={{ background: 'radial-gradient(circle, #101214 76%, #2c3036 84%, #17191c 93%, #050607)' }} />
      <svg viewBox="-100 -100 200 200" className="pointer-events-none absolute inset-0 h-full w-full" style={{ transform: `rotate(${angle}deg)` }}>
        {Array.from({ length: DIMPLES }).map((_, i) => (
          <g key={i} transform={`rotate(${(i * 360) / DIMPLES})`}>
            <ellipse cx={0} cy={-88.6} rx={7.6} ry={4.7} fill="#4a5058" />
            <ellipse cx={0} cy={-87.9} rx={7.2} ry={4.1} fill="#0d0f11" />
          </g>
        ))}
      </svg>
      <span className="pointer-events-none absolute inset-[9.4%] rounded-full" style={{ background: spunMetal('#2b2e32', '#5a5e64', '#a6abb1', 340), boxShadow: '0 0 0 2px #0a0b0c, 0 0 0 3px rgba(255,255,255,.2), inset 0 0 26px rgba(0,0,0,.55)' }} />
      <span className="pointer-events-none absolute inset-[9.4%] rounded-full" style={{ background: 'repeating-radial-gradient(circle, rgba(255,255,255,.05) 0 1px, transparent 1px 4px)' }} />
      <svg viewBox="-100 -100 200 200" className="pointer-events-none absolute inset-0 h-full w-full">
        <circle r={38.5} fill="#050607" stroke="#6b7178" strokeWidth={0.6} />
        <g fill="none" opacity={glow} style={on ? { filter: 'drop-shadow(0 0 2px #58B4FF)' } : undefined}>
          {[
            [29, 3.6, '#8FC6FF'],
            [25, 3.2, '#E4F3FF'],
            [21.4, 2.8, '#B5DAFF']
          ].map(([r, w, color]) => (
            <circle key={r} r={r} stroke={color as string} strokeWidth={w} pathLength={36} strokeDasharray="0.62 0.38" />
          ))}
        </g>
        {/* The dark gap shows where the record is, like the position mark on the unit. */}
        <path d="M0 0L-5.6 -34A34.5 34.5 0 0 1 5.6 -34Z" fill="#050607" transform={`rotate(${angle})`} />
        <circle r={18} fill="#050607" />
        <circle r={15.6} fill="none" stroke="#2F8CF0" strokeWidth={2} opacity={glow} pathLength={4} strokeDasharray="0.9 0.1" />
        <circle r={11} fill="#0c0e11" stroke="#7a828c" strokeWidth={1.1} pathLength={4} strokeDasharray="0.88 0.12" />
      </svg>
    </>
  );
}
