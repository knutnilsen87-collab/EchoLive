import { memo, type CSSProperties } from 'react';
import { SURFACE, SURFACE_H, SURFACE_LABELS, SURFACE_W } from '@core/midi/xdjrx';
import { PRINT, recess } from './look';

// Everything on the XDJ-RX that never changes: print, scales, housings and panels, plus the two
// switches EchoLive cannot read (input and crossfader curve). Drawn once; nothing here is a control.
// Positions come from the same photo as src/core/midi/xdjrx.ts.

const DECK_DX = 1310;

const Housing = ({ x, y, w, h, r = h / 2 }: { x: number; y: number; w: number; h: number; r?: number }) => <span className="absolute" style={{ ...recess, left: x - w / 2, top: y - h / 2, width: w, height: h, borderRadius: r }} />;

const Tag = ({ x, y, w, children }: { x: number; y: number; w: number; children: string }) => (
  <span className="absolute flex items-center justify-center rounded-[3px] bg-[#a9adb3] text-[10.5px] font-bold leading-none text-[#15171a]" style={{ left: x - w / 2, top: y - 7.5, width: w, height: 15 }}>
    {children}
  </span>
);

function Panel({ x, y, w, h, title, style }: { x: number; y: number; w: number; h: number; title?: string; style?: CSSProperties }) {
  return (
    <span className="absolute overflow-hidden rounded-[4px]" style={{ left: x, top: y, width: w, height: h, background: 'linear-gradient(180deg, rgba(255,255,255,.13), rgba(255,255,255,.075))', ...style }}>
      {title && (
        <span className="flex h-[22px] items-center justify-center bg-white/[0.13] text-[11.5px] font-semibold" style={{ color: PRINT }}>
          {title}
        </span>
      )}
    </span>
  );
}

function Switch({ x, y, w = 56, h = 28 }: { x: number; y: number; w?: number; h?: number }) {
  return (
    <span className="absolute rounded-[6px]" style={{ ...recess, left: x - w / 2, top: y - h / 2, width: w, height: h }}>
      <span className="absolute inset-y-[3px] left-1/2 w-[24px] -translate-x-1/2 rounded-[3px] border border-black" style={{ background: 'linear-gradient(90deg, #17191c, #4a4e54 45%, #d8dce1 48% 52%, #4a4e54 55%, #17191c)' }} />
    </span>
  );
}

/** Smallest and largest value printed beside a knob. */
const ENDS: Record<string, [string, string]> = {
  TRIM: ['−∞', '+9'],
  EQ_HIGH: ['−26', '+6'],
  EQ_MID: ['−26', '+6'],
  EQ_LOW: ['−26', '+6'],
  FILTER: ['LOW', 'HI'],
  HW_HP_MIX: ['CUE', 'MASTER'],
  HW_HP_LEVEL: ['−∞', '0'],
  HW_FX_DEPTH: ['MIN', 'MAX']
};
const NO_TICKS = ['HW_FX_SELECT', 'HW_FX_CHANNEL', 'FILTER'];
const polar = (r: number, deg: number) => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r];

function KnobScales() {
  return (
    <>
      {SURFACE.filter((c) => c.kind === 'knob').map((c) => {
        const key = c.id.replace(/_[AB]$/, '');
        const r = c.w / 2;
        const ends = ENDS[key];
        const [ax, ay] = polar(r + 7, -135);
        const [bx, by] = polar(r + 7, 135);
        return (
          <g key={c.id} transform={`translate(${c.x} ${c.y})`}>
            {!NO_TICKS.includes(key) &&
              Array.from({ length: 11 }).map((_, i) => {
                // The name of a mixer knob is printed where its top marks would be.
                if (key !== 'HW_VINYL_SPEED' && i > 3 && i < 7) return null;
                const [x, y] = polar(r + 7, -135 + i * 27);
                return <circle key={i} cx={x} cy={y} r={i % 5 ? 1.1 : 1.8} fill={PRINT} />;
              })}
            {key === 'FILTER' && <path d={`M ${ax} ${ay} A ${r + 7} ${r + 7} 0 1 1 ${bx} ${by}`} fill="none" stroke={PRINT} strokeWidth={2.4} />}
            {ends && (
              <>
                <text x={-r - 2} y={r + 9} textAnchor="end">{ends[0]}</text>
                <text x={ends[1] === 'MASTER' ? r - 9 : ends[1] === 'MAX' ? r - 4 : r + 2} y={r + 9} fontSize={ends[1] === 'MASTER' ? 9.5 : 11}>{ends[1]}</text>
              </>
            )}
          </g>
        );
      })}
    </>
  );
}

/** Names printed around the two selector knobs, as on the unit. */
const SELECTORS: Array<[number, number, string, 'start' | 'middle' | 'end']> = [
  [1250, 318, 'REVERB', 'end'],
  [1257, 318, 'TRANS', 'start'],
  [1238, 332, 'SPIRAL', 'end'],
  [1263, 332, 'FLANGER', 'start'],
  [1227, 352, 'ECHO', 'end'],
  [1279, 352, 'PITCH', 'start'],
  [1233, 373, 'DELAY', 'end'],
  [1276, 373, 'ROLL', 'start'],
  [1226, 442, '1', 'end'],
  [1232, 422, '2', 'end'],
  [1251, 409, 'MIC', 'end'],
  [1258, 409, 'CF.1', 'start'],
  [1277, 423, 'CF.2', 'start'],
  [1263, 470, 'MASTER', 'start']
];

function DeckPrint({ dx }: { dx: number }) {
  return (
    <g transform={`translate(${dx} 0)`} fill="none" stroke="rgba(238,241,245,.6)" strokeWidth={1.6}>
      <path d="M97 66H118 M168 66H210 M343 66H372 M403 66H434 M470 66H495" />
      {/* jog direction marks */}
      <path d="M176 548Q192 569 217 581 M546 548Q530 569 505 581" stroke={PRINT} strokeWidth={2} />
      <g stroke="none" fill={PRINT} fontSize={12.5}>
        <text x={172} y={580} textAnchor="middle">− REV</text>
        <text x={550} y={580} textAnchor="middle">+ FWD</text>
        <text x={607} y={482} textAnchor="middle" fontSize={16}>−</text>
        <text x={607} y={614} textAnchor="middle">0</text>
        <text x={607} y={749} textAnchor="middle" fontSize={16}>+</text>
        <text x={326} y={96} textAnchor="middle" fontSize={11}>1/2X</text>
        <text x={390} y={96} textAnchor="middle" fontSize={11}>2X</text>
      </g>
      <path d="M607 490V600 M607 620V734" strokeDasharray="1.5 5" strokeWidth={5} />
      <path d="M185 776V787H203 M543 776V787H525" stroke={PRINT} />
    </g>
  );
}

export const Faceplate = memo(function Faceplate() {
  const dots = (x: number, y: number) => <path d={`M${x - 22} ${y - 5}V${y}H${x - 9} M${x + 22} ${y - 5}V${y}H${x + 9} M${x - 4} ${y}h1 M${x + 4} ${y}h1`} stroke={PRINT} strokeWidth={1.6} fill="none" />;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <Panel x={716} y={250} w={108} h={200} title="SOUND COLOR FX" />
      <Panel x={716} y={460} w={108} h={22} title="HEADPHONES" />
      <Panel x={1210} y={134} w={94} h={22} title="BEAT EFFECTS" />
      <Panel x={950} y={90} w={120} h={246} style={{ borderRadius: 8, background: 'linear-gradient(180deg, #4a4e54, #2e3136 55%, #3a3d43)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.25), 0 6px 16px rgba(0,0,0,.6)' }} />
      {[712, 1306].map((x) => (
        <span key={x} className="absolute bottom-3 top-3 w-[3px] rounded-full" style={{ left: x - 1, background: 'linear-gradient(180deg, #eef2f6, #8d949c 45%, #dfe4e9)' }} />
      ))}
      {[826, 1204].map((x) => (
        <span key={x} className="absolute w-[1.5px] bg-white/45" style={{ left: x, top: 90, height: 655 }} />
      ))}
      {[0, DECK_DX].map((dx) => (
        <span key={dx}>
          <Tag x={72 + dx} y={105} w={66}>IN ADJUST</Tag>
          <Tag x={145 + dx} y={105} w={74}>OUT ADJUST</Tag>
          <Tag x={358 + dx} y={92} w={36}>LOOP</Tag>
          <Tag x={226 + dx} y={685} w={82}>CALL</Tag>
          <Tag x={410 + dx} y={685} w={82}>EXIT</Tag>
          <Housing x={72 + dx} y={176} w={72} h={46} r={8} />
          <Housing x={645 + dx} y={167} w={70} h={46} r={8} />
          <Housing x={645 + dx} y={249} w={108} h={54} />
          <Housing x={70.5 + dx} y={282} w={102} h={50} />
          <Housing x={70.5 + dx} y={366} w={102} h={50} />
        </span>
      ))}
      <Switch x={775} y={106} />
      <Switch x={1255} y={106} />
      <span className="absolute rounded-[8px] border border-black/80 bg-white/[0.04]" style={{ left: 983, top: 664, width: 70, height: 38 }} />
      <Switch x={1018} y={683} w={46} h={24} />
      <svg className="absolute inset-0" width={SURFACE_W} height={SURFACE_H} fill={PRINT} fontSize={11} fontWeight={600}>
        <DeckPrint dx={0} />
        <DeckPrint dx={DECK_DX} />
        <KnobScales />
        <path d="M866 182H858V248 M858 276V342H866 M1158 182H1166V248 M1166 276V342H1158" fill="none" stroke="rgba(238,241,245,.75)" strokeWidth={1.6} />
        {[848, 1176].map((x) => (
          <text key={x} x={x} textAnchor="middle" fontSize={11.5}>
            <tspan x={x} y={260}>EQ/</tspan>
            <tspan x={x} y={273}>ISO</tspan>
          </text>
        ))}
        {[843, 1181].map((x) => Array.from({ length: 11 }).map((_, i) => <text key={`${x}-${i}`} x={x} y={540 + i * 12.7} textAnchor="middle" fontSize={10.5}>{10 - i}</text>))}
        <text x={748} y={75} textAnchor="middle">DECK1</text>
        <text x={798} y={65} textAnchor="middle">PHONO1</text>
        <text x={798} y={77} textAnchor="middle">/LINE1</text>
        <text x={1232} y={75} textAnchor="middle">DECK2</text>
        <text x={1278} y={65} textAnchor="middle">PHONO2</text>
        <text x={1278} y={77} textAnchor="middle">/LINE2</text>
        {dots(775, 87)}
        {dots(1255, 87)}
        <path d="M1245 194H1255" stroke={PRINT} strokeWidth={1.6} />
        <text x={1250} y={299} textAnchor="middle" fontSize={12}>— AUTO</text>
        {SELECTORS.map(([x, y, t, anchor]) => (
          <text key={`${t}${y}`} x={x} y={y} textAnchor={anchor} fontSize={/^[A-Z]{4,}$/.test(t) ? 9.5 : 10.5}>{t}</text>
        ))}
        <text x={1018} y={655} textAnchor="middle" fontSize={12}>CROSS FADER CURVE</text>
        <text x={990} y={720} textAnchor="middle">THRU</text>
        <path d="M1010 712Q1018 712 1026 721M1010 721Q1018 712 1026 712 M1038 721L1043 712H1052L1057 721 M1034 712H1061" fill="none" stroke={PRINT} strokeWidth={1.6} />
        <path d="M928 771L920 780L928 789 M1116 771L1124 780L1116 789" fill="none" stroke={PRINT} strokeWidth={2.4} />
        <text x={1256} y={773} textAnchor="middle" fontSize={14}>DJ SYSTEM</text>
        <text x={1256} y={796} textAnchor="middle" fontSize={21}>XDJ-RX</text>
      </svg>
      {SURFACE_LABELS.map((l, i) => (
        <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-semibold" style={{ left: l.x, top: l.y, fontSize: l.size ?? 13.5, color: PRINT, textShadow: '0 1px 2px #000' }}>
          {l.text}
        </span>
      ))}
    </div>
  );
});
