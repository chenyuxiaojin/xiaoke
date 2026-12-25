/**
 * 「被外力折腾」这组动作的样张(会动):stunt.tsx 里每个动作一格,循环演。只给人看样子用,不进正片。
 * 渲:stills StuntSheet 0-119:8
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FONT_STACKS } from '../tokens';
import { PixelKe } from './PixelKe';
import { type Act, Dust, ImpactRing, KeShadow, hop, keAct } from './act';
import {
  AirPuffs,
  BlinkSpark,
  type Blink2Opt,
  type BlownOpt,
  type DeflateOpt,
  type FlattenOpt,
  type FreezeOpt,
  Goo,
  type HangOpt,
  IceShell,
  type InflateOpt,
  type MissOpt,
  type QuakeOpt,
  QuakeGround,
  Rope,
  Spring,
  type SpringOpt,
  type StuckOpt,
  SuckLines,
  type SuckOpt,
  type SwingOpt,
  Weight,
  WindLines,
  type WindOpt,
  ZapFx,
  type ZapOpt,
  blink2,
  blink2In,
  blink2Out,
  blownAway,
  deflate,
  deflateHole,
  deflatePuffs,
  deflateSide,
  flatten,
  flattenTop,
  flattenUp,
  freeze,
  hangOn,
  inflate,
  inflateBlow,
  missLanded,
  missStep,
  quake,
  springRest,
  springState,
  springUp,
  stuck,
  stuckSnap,
  sucked,
  swingAcross,
  swingLanded,
  swingRope,
  windBlown,
  zap,
} from './stunt';

export const STUNT_LOOP = 120;
const S = 1.25;
const COLS = 5;
const CW = 1920 / COLS;
const CH = 1080 / 3;
const WALL = '#2a3558';

type P = ReturnType<typeof keAct>;
type Cell = {
  name: string;
  act: (f: number, x: number, y: number) => (Act | null)[];
  /** 画在小克下面 / 上面的东西 */
  fx?: (f: number, x: number, y: number) => React.ReactNode;
  over?: (f: number, x: number, y: number) => React.ReactNode;
  /** 影子落在哪个高度(默认这一格的地面) */
  ground?: (p: P, x: number, y: number) => number;
  /** 这一格自己画地面 */
  noLine?: boolean;
};

// 每一格的参数(x / y = 这一格的地面中点)
const wind = (x: number, y: number): WindOpt => ({ at: 10, until: 98, from: [x - 95, y], to: [x + 80, y], steps: 4 });
const blown = (x: number, y: number): BlownOpt => ({ at: 70, from: [x - 50, y], to: [x + 290, y - 250], brace: 36 });
const miss = (x: number, y: number): MissOpt => ({ at: 22, edge: [x - 70, y - 120], drop: 120, out: 80 });
const hang = (x: number, y: number): HangOpt => ({ at: 0, edge: [x, y - 205], s: S, slip: 62 });
const swing = (x: number, y: number): SwingOpt => ({ at: 26, pivot: [x, y - 296], from: [x - 112, y - 70], to: [x + 112, y - 70], s: S, dur: 34, reach: 1 });
const flat: FlattenOpt = { at: 34, hold: 34 };
const ice: FreezeOpt = { at: 8, rise: 26, hold: 38 };
const bolt: ZapOpt = { at: 18, dur: 28 };
const suck = (x: number, y: number): SuckOpt => ({ at: 20, go: 92, from: [x - 80, y], to: [x + 128, y - 232] });
const leak: DeflateOpt = { at: 14, puffs: 4, gap: 14, until: 96 };
const puff: InflateOpt = { at: 12, gulps: 3, gap: 11, hold: 28 };
const spring = (x: number, y: number): SpringOpt => ({ at: 34, x: x + 40, y, h: 150, air: 28, s: S });
const shake: QuakeOpt = { at: 8, until: 100, s: S };
const glue: StuckOpt = { at: 6, pulls: 3, gap: 26 };
const hopA = (x: number, y: number): Blink2Opt => ({ at: 24, from: [x - 100, y], to: [x + 100, y] });
const hopB = (x: number, y: number): Blink2Opt => ({ at: 80, from: [x + 100, y], to: [x - 100, y] });

const flatWeightY = (f: number, y: number) => {
  const top = y - flattenTop(f, flat) * S;
  if (f < flat.at) return top - 340 * (1 - Math.min(1, Math.max(0, (f - flat.at + 12) / 12)) ** 2);
  const up = f - flattenUp(flat);
  return up < 0 ? top : top - 6 * up * up;
};

const CELLS: Cell[] = [
  {
    name: 'windBlown 顶风',
    act: (f, x, y) => [windBlown(f, wind(x, y))],
    fx: (f, x, y) => <WindLines f={f} x={x - CW / 2} y={y - 250} w={CW} h={240} dir={-1} k={Math.min(1, Math.max(0, (f - 4) / 6), Math.max(0, (104 - f) / 8))} />,
  },
  {
    name: 'blownAway 被吹飞',
    act: (f, x, y) => [blownAway(f, blown(x, y))],
    fx: (f, x, y) => <WindLines f={f} x={x - CW / 2} y={y - 250} w={CW} h={240} dir={1} n={12} k={Math.min(1.4, Math.max(0, (f - 26) / 20))} />,
  },
  {
    name: 'missStep 踩空',
    act: (f, x, y) => [missStep(f, miss(x, y))],
    fx: (f, x, y) => (
      <g>
        <rect x={x - CW / 2 + 6} y={y - 120} width={CW / 2 - 76} height={122} fill={WALL} />
        <Dust f={f} at={missLanded(miss(x, y))} x={x + 10} y={y} s={1.5} />
      </g>
    ),
    ground: (p, x, y) => (p.x < x - 60 ? y - 120 : y),
  },
  {
    name: 'hangOn 挂在边上',
    act: (f, x, y) => [hangOn(f, hang(x, y))],
    fx: (_f, x, y) => <rect x={x - 110} y={y - 205} width={220} height={14} fill={WALL} />,
  },
  {
    name: 'swingAcross 荡过去',
    act: (f, x, y) => [swingAcross(f, swing(x, y))],
    fx: (f, x, y) => (
      <g>
        <rect x={x - CW / 2 + 6} y={y - 70} width={CW / 2 - 6 - 112 + 47} height={72} fill={WALL} />
        <rect x={x + 112 - 47} y={y - 70} width={CW / 2 - 6 - 112 + 47} height={72} fill={WALL} />
        <Rope from={swing(x, y).pivot} to={swingRope(f, swing(x, y))} s={S} />
        <Dust f={f} at={swingLanded(swing(x, y))} x={x + 112} y={y - 70} s={1.2} />
      </g>
    ),
    ground: (p, x, y) => (Math.abs(p.x - x) > 60 ? y - 70 : y),
  },
  {
    name: 'flatten 被压扁',
    act: (f) => [flatten(f, flat)],
    over: (f, x, y) => (
      <g>
        <Weight x={x} y={flatWeightY(f, y)} s={S} />
        <ImpactRing f={f} at={flat.at} x={x} y={y} r={150} squashY={0.22} />
      </g>
    ),
  },
  {
    name: 'freeze 冻住',
    act: (f) => [freeze(f, ice)],
    over: (f, x, y) => <IceShell f={f} o={ice} x={x} y={y} s={S} />,
  },
  {
    name: 'zap 触电',
    act: (f) => [zap(f, bolt)],
    over: (f, x, y) => <ZapFx f={f} o={bolt} x={x} y={y} s={S} />,
  },
  {
    name: 'sucked 被吸走',
    act: (f, x, y) => [sucked(f, suck(x, y))],
    fx: (f, x, y) => {
      const o = suck(x, y);
      return (
        <g>
          <SuckLines f={f} to={o.to} ang={132} spread={70} r={250} k={f < o.at ? 0 : f < o.go + 12 ? 1 : Math.max(0, 1 - (f - o.go - 12) / 10)} />
          <g transform={`rotate(42 ${o.to[0]} ${o.to[1]})`}>
            <rect x={o.to[0] - 34} y={o.to[1] - 120} width={68} height={110} fill={WALL} />
            <rect x={o.to[0] - 44} y={o.to[1] - 14} width={88} height={16} fill="#56648f" />
          </g>
        </g>
      );
    },
  },
  {
    name: 'deflate 泄气',
    act: (f) => [deflate(f, leak)],
    over: (f, x, y) =>
      deflatePuffs(leak).map((t, i) => {
        const h = deflateHole(i, leak);
        return <AirPuffs key={t} f={f} at={t} x={x + h[0] * S} y={y - h[1] * S} dir={deflateSide(i)} k={1.25} s={S} />;
      }),
  },
  {
    name: 'inflate 鼓起来',
    act: (f) => [inflate(f, puff)],
    over: (f, x, y) => <AirPuffs f={f} at={inflateBlow(puff)} x={x + 70} y={y - 70} dir={1} k={1.6} s={S} />,
  },
  {
    name: 'springUp 被弹起来',
    act: (f, x, y) => {
      const o = spring(x, y);
      const land = o.at - 10;
      return [f < land ? hop(f, { at: land - 13, air: 13, from: [x - 110, y], to: [o.x, y - springRest(o)], h: 70 }) : springUp(f, o)];
    },
    fx: (f, x, y) => <Spring x={spring(x, y).x} y={y} h={springState(f, spring(x, y)).top} s={S} />,
    ground: (_p, _x, y) => y,
  },
  {
    name: 'quake 地震',
    act: (f) => [quake(f, shake)],
    fx: (f, x, y) => <QuakeGround f={f} o={shake} x={x} y={y + 2} w={300} s={S} />,
    noLine: true,
  },
  {
    name: 'stuck 脚被粘住',
    act: (f) => [stuck(f, glue)],
    over: (f, x, y) => (
      <g>
        <Goo x={x} y={y} s={S} />
        <ImpactRing f={f} at={stuckSnap(glue) + 2} x={x} y={y} r={110} squashY={0.22} color="#8bd450" />
      </g>
    ),
  },
  {
    name: 'blink2 一闪',
    act: (f, x, y) => [f < 70 ? blink2(f, hopA(x, y)) : blink2(f, hopB(x, y))],
    over: (f, x, y) =>
      [hopA(x, y), hopB(x, y)].map((o, i) => (
        <g key={i}>
          <BlinkSpark f={f} at={blink2Out(o)} x={o.from[0]} y={y - 55} s={S} />
          <BlinkSpark f={f} at={blink2In(o)} x={o.to[0]} y={y - 55} s={S} />
        </g>
      )),
  },
];

export const StuntSheet: React.FC = () => {
  const g = useCurrentFrame();
  const f = g % STUNT_LOOP;
  return (
    <AbsoluteFill style={{ background: '#0b1020' }}>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          {CELLS.map((c, i) => (
            <clipPath key={c.name} id={`stunt-cell-${i}`}>
              <rect x={(i % COLS) * CW + 6} y={Math.floor(i / COLS) * CH + 6} width={CW - 12} height={CH - 12} rx={14} />
            </clipPath>
          ))}
        </defs>
        {CELLS.map((c, i) => {
          const cx = (i % COLS) * CW + CW / 2;
          const cy = Math.floor(i / COLS) * CH + CH - 44;
          const p = keAct(f, { x: cx, y: cy, s: S }, ...c.act(f, cx, cy));
          const G = c.ground ? c.ground(p, cx, cy) : cy;
          return (
            <g key={c.name}>
              <rect x={(i % COLS) * CW + 6} y={Math.floor(i / COLS) * CH + 6} width={CW - 12} height={CH - 12} rx={14} fill="#121a33" />
              <g clipPath={`url(#stunt-cell-${i})`}>
                {c.noLine ? null : <line x1={cx - 170} x2={cx + 170} y1={cy + 2} y2={cy + 2} stroke={WALL} strokeWidth={2} />}
                {(p.opacity ?? 1) > 0 ? <KeShadow x={p.x} y={G} s={p.s ?? 1} lift={Math.max(0, G - p.y)} /> : null}
                {c.fx?.(f, cx, cy)}
                <PixelKe {...p} />
                {c.over?.(f, cx, cy)}
              </g>
            </g>
          );
        })}
      </svg>
      {CELLS.map((c, i) => (
        <div key={c.name} style={{ position: 'absolute', left: (i % COLS) * CW + 22, top: Math.floor(i / COLS) * CH + 16, color: '#c9d3f0', fontFamily: FONT_STACKS.zh, fontSize: 24, fontWeight: 700 }}>
          {c.name}
        </div>
      ))}
    </AbsoluteFill>
  );
};
