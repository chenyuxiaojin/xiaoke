/**
 * 位移组动作样张(会动):moves.tsx 里每个动作一格,循环演。只给人看样子用,不进正片。
 * 渲:stills MovesSheet 0-110:10
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FONT_STACKS, colors } from '../tokens';
import { PixelKe } from './PixelKe';
import { type Act, Dust, KeShadow, SpeedLines, autoBlink, keAct, travel } from './act';
import { DizzyStars } from './throw';
import {
  Bang,
  KeTrail,
  Smoke,
  backpedal,
  climb,
  climbTop,
  crawl,
  dive,
  diveLand,
  diveX,
  floatDown,
  floatLand,
  hopChain,
  hopChainLands,
  leapLand,
  leapOver,
  pace,
  skid,
  skidX,
  slip,
  slipHit,
  somersault,
  somersaultLand,
  spin,
  spinEnd,
  spinTurn,
  sprint,
  tiptoe,
  wallBounce,
} from './moves';

const LOOP = 120;
const S = 1.2;
type Vec = [number, number];
type Cell = {
  name: string;
  act: (f: number, x: number, y: number) => (Act | null)[];
  /** 画在他后面 / 前面的东西 */
  fx?: (f: number, x: number, y: number) => React.ReactNode;
  front?: (f: number, x: number, y: number) => React.ReactNode;
  /** 他脚下的地面有多高(默认 = 格子的地面) */
  ground?: (px: number, x: number, y: number) => number;
  /** 横着压窄 + 背身(转圈用) */
  turn?: (f: number) => { turn: number; back: boolean };
};
const block = (x: number, y: number, w: number, h: number) => (
  <g>
    <rect x={x} y={y} width={w} height={h} fill="#26335c" />
    <rect x={x} y={y} width={w} height={5} fill="#3b4d85" />
  </g>
);
const stairs = (x: number, y: number): Vec[] => [[x - 160, y], [x - 60, y - 26], [x + 40, y - 52], [x + 140, y - 78]];
const WALL = 150;
const LEDGE = 118;

const CELLS: Cell[] = [
  { name: 'tiptoe 蹑手蹑脚', act: (f, x, y) => [tiptoe(f, { at: 14, from: [x - 140, y], to: [x + 140, y], steps: 6, beat: 13 })] },
  { name: 'backpedal 倒退着走', act: (f, x, y) => [backpedal(f, { at: 22, until: 84, from: [x + 120, y], to: [x - 120, y] })] },
  {
    name: 'skid 滑步急停',
    act: (f, x, y) => [skid(f, { at: 8, brakeAt: 34, stop: 58, from: [x - 185, y], to: [x + 120, y] })],
    fx: (f, x, y) => <Smoke f={f} from={34} until={56} at={(g) => [skidX(g, { at: 8, brakeAt: 34, stop: 58, from: [x - 185, y], to: [x + 120, y] }) + 50, y]} s={S} />,
  },
  {
    name: 'somersault 翻跟头',
    act: (f, x, y) => [somersault(f, { at: 30, from: [x - 110, y], to: [x + 110, y], air: 20, h: 52 })],
    fx: (f, x, y) => <Dust f={f} at={somersaultLand({ at: 30, from: [0, 0], to: [0, 0], air: 20 })} x={x + 110} y={y} s={S} />,
  },
  {
    name: 'hopChain 连跳',
    act: (f, x, y) => [hopChain(f, { at: 22, pts: stairs(x, y), h: 40 })],
    fx: (f, x, y) => (
      <g>
        {stairs(x, y).slice(1).map(([sx, sy], i) => <g key={i}>{block(sx - 50, sy, i < 2 ? 100 : 150, y - sy)}</g>)}
        {hopChainLands({ at: 22, pts: stairs(x, y) }).map((at, i) => <Dust key={i} f={f} at={at} x={stairs(x, y)[i + 1][0]} y={stairs(x, y)[i + 1][1]} s={0.9} n={4} />)}
      </g>
    ),
    ground: (px, x, y) => stairs(x, y).reduce((g, [sx, sy]) => (px >= sx - 50 ? sy : g), y),
  },
  {
    name: 'crawl 匍匐',
    act: (f, x, y) => [crawl(f, { at: 12, until: 96, from: [x - 160, y], to: [x + 130, y] })],
    front: (_f, x, y) => (
      <g>
        <rect x={x - 80} y={y - 78} width={160} height={14} fill="#3b4d85" />
        <rect x={x - 80} y={y - 190} width={10} height={112} fill="#26335c" />
        <rect x={x + 70} y={y - 190} width={10} height={112} fill="#26335c" />
      </g>
    ),
  },
  {
    name: 'slip 踩滑',
    act: (f, x, y) => [travel(f, [[4, x - 150, y], [30, x - 10, y]]), slip(f, { at: 30, until: 78 })],
    fx: (f, x, y) => (
      <g>
        <ellipse cx={x + 6} cy={y + 2} rx={46} ry={5} fill={colors.blue} opacity={0.55} />
        <Dust f={f} at={slipHit({ at: 30 })} x={x + 10} y={y} s={S} />
      </g>
    ),
  },
  {
    name: 'spin 原地转圈',
    act: (f) => [spin(f, { at: 18, turns: 3, dur: 40, dizzy: 46 })],
    turn: (f) => spinTurn(f, { at: 18, turns: 3, dur: 40 }),
    front: (f, x, y) => (f < spinEnd({ at: 18, dur: 40 }) + 40 ? <DizzyStars f={f} at={spinEnd({ at: 18, dur: 40 })} cx={x} cy={y - 104} s={S} /> : null),
  },
  {
    name: 'sprint 冲刺',
    act: (f, x, y) => [sprint(f, { at: 30, from: [x - 175, y], to: [x + 165, y], dur: 16 })],
    fx: (f, x, y) => {
      const o = { at: 30, from: [x - 175, y] as Vec, to: [x + 165, y] as Vec, dur: 16 };
      const pose = (g: number) => keAct(g, { x, y, s: S }, sprint(g, o));
      const now = pose(f);
      return (
        <g>
          <KeTrail f={f} pose={pose} />
          <SpeedLines x={now.x} y={y - 40} dir={1} k={Math.min(1, Math.abs(now.x - pose(f - 1).x) / 22)} s={S} />
        </g>
      );
    },
  },
  {
    name: 'dive 飞扑',
    act: (f, x, y) => [dive(f, { at: 30, from: [x - 150, y], to: [x + 110, y], until: 92 })],
    fx: (f, x, y) => <Smoke f={f} from={diveLand({ at: 30, from: [0, 0], to: [0, 0] })} until={diveLand({ at: 30, from: [0, 0], to: [0, 0] }) + 10} at={(g) => [diveX(g, { at: 30, from: [x - 150, y], to: [x + 110, y] }) + 66, y]} s={S} />,
  },
  {
    name: 'wallBounce 撞墙',
    act: (f, x, y) => [wallBounce(f, { at: 10, hit: 32, from: [x - 180, y], to: [x + WALL - 64, y] })],
    fx: (_f, x, y) => block(x + WALL, y - 190, 40, 190),
    front: (f, x, y) => <Bang f={f} at={32} x={x + WALL - 4} y={y - 60} s={S} />,
  },
  { name: 'floatDown 飘落', act: (f, x, y) => [floatDown(f, { at: 4, from: [x - 30, y - 150], to: [x + 30, y], dur: 82, sway: 70, swings: 2 })] },
  {
    name: 'climb 爬上去',
    act: (f, x, y) => [travel(f, [[2, x - 170, y], [20, x - 44, y]]), f >= 20 ? climb(f, { at: 28, from: [x - 44, y], to: [x + 96, y - LEDGE] }) : null],
    fx: (f, x, y) => (
      <g>
        {block(x + 10, y - LEDGE, 200, LEDGE)}
        <Dust f={f} at={climbTop({ at: 28, from: [0, 0], to: [0, 0] })} x={x + 96} y={y - LEDGE} s={0.9} n={4} />
      </g>
    ),
    ground: (px, x, y) => (px > x + 10 ? y - LEDGE : y),
  },
  { name: 'pace 来回踱步', act: (f, x, y) => [pace(f, { at: 6, a: [x - 130, y], b: [x + 130, y], leg: 44, pause: 14 })] },
  {
    name: 'leapOver 跨过去',
    act: (f, x, y) => [leapOver(f, { at: 16, from: [x - 195, y], over: [x, y - 46], to: [x + 132, y], run: 16, air: 16, span: 200, h: 78 })],
    fx: (f, x, y) => (
      <g>
        {block(x - 22, y - 46, 44, 46)}
        <Dust f={f} at={leapLand({ at: 16, from: [0, 0], over: [0, 0], to: [0, 0], run: 16, air: 16 })} x={x + 100} y={y} s={S} />
      </g>
    ),
  },
];

export const MovesSheet: React.FC = () => {
  const g = useCurrentFrame();
  const f = g % LOOP;
  const cols = 4;
  const cw = 1920 / cols;
  const ch = 1080 / Math.ceil(CELLS.length / cols);
  return (
    <AbsoluteFill style={{ background: '#0b1020' }}>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {CELLS.map((c, i) => {
          const x0 = (i % cols) * cw;
          const y0 = Math.floor(i / cols) * ch;
          const cx = x0 + cw / 2;
          const cy = y0 + ch - 34;
          const p = keAct(f, { x: cx, y: cy, s: S }, autoBlink(f, i), ...c.act(f, cx, cy));
          const ground = c.ground?.(p.x, cx, cy) ?? cy;
          const t = c.turn?.(f);
          return (
            <g key={c.name}>
              <clipPath id={`moves-cell-${i}`}>
                <rect x={x0 + 6} y={y0 + 6} width={cw - 12} height={ch - 12} rx={14} />
              </clipPath>
              <rect x={x0 + 6} y={y0 + 6} width={cw - 12} height={ch - 12} rx={14} fill="#121a33" />
              <g clipPath={`url(#moves-cell-${i})`}>
                <line x1={cx - 220} x2={cx + 220} y1={cy + 2} y2={cy + 2} stroke="#2a3558" strokeWidth={2} />
                {c.fx?.(f, cx, cy)}
                <KeShadow x={p.x} y={ground} s={S} lift={Math.max(0, ground - p.y)} />
                <g transform={t ? `translate(${p.x} 0) scale(${t.turn} 1) translate(${-p.x} 0)` : undefined}>
                  <PixelKe {...p} back={t?.back} />
                </g>
                {c.front?.(f, cx, cy)}
              </g>
            </g>
          );
        })}
      </svg>
      {CELLS.map((c, i) => (
        <div key={c.name} style={{ position: 'absolute', left: (i % cols) * cw + 22, top: Math.floor(i / cols) * ch + 14, color: '#c9d3f0', fontFamily: FONT_STACKS.zh, fontSize: 22, fontWeight: 700 }}>
          {c.name}
        </div>
      ))}
    </AbsoluteFill>
  );
};
