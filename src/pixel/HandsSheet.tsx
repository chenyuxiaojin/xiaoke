/**
 * 小克「手上的活」样张(会动):hands.tsx 里每个动作一格,循环演。只给人看样子用,不进正片。
 * 渲:stills HandsSheet 0-110:10
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FONT_STACKS, colors } from '../tokens';
import { PixelKe } from './PixelKe';
import { type Act, Dust, ImpactRing, KeShadow, autoBlink, clamp01, keAct, lerp, shadowOf } from './act';
import { type KeState, onKe } from './more';
import {
  Crank, Parcel, Pile, TugRope, applaud, countOff, crank, crankAxis, crankDepth, dustOff, hammer, hammerHitAt, handAt, handOver, hug, hugSqueeze, juggle, rummage, salute, scratchHead, stretch, thumbsUp, tug, wipeSweat,
} from './hands';

const LOOP = 120;
const S = 1.6;
type Fx = (f: number, x: number, y: number, p: KeState) => React.ReactNode;
type Cell = { name: string; loop?: number; act: (f: number) => (Act | null)[]; fx?: Fx; front?: Fx };

const BEATS = [30, 62, 94];
const HUG = { at: 34, until: 88, reach: 26 };
const CRANK = { at: 12, until: 108 };
const crankAt = (f: number, x: number, y: number, p: KeState, layer: 'back' | 'front') => {
  const [ax, ay] = crankAxis('R');
  const [hx, hy] = onKe(p, ...handAt(p.aR ?? 12, 'R'));
  return <Crank x={x + S * ax} y={y + S * ay} hx={hx} hy={hy} depth={crankDepth(f, CRANK)} ground={y} s={S} layer={layer} />;
};
const hit = (f: number) => BEATS.reduce((n, b) => n + (f < b ? 0 : Math.exp(-0.4 * (f - b)) * Math.cos(0.9 * (f - b))), 0);

const CELLS: Cell[] = [
  { name: 'applaud 鼓掌', act: (f) => [applaud(f, { at: 14, until: 96 })] },
  { name: 'thumbsUp 比赞', act: (f) => [thumbsUp(f, { at: 26, out: 92 })] },
  { name: 'scratchHead 挠头', act: (f) => [scratchHead(f, { at: 22, until: 94 })] },
  { name: 'wipeSweat 擦汗', loop: 60, act: (f) => [wipeSweat(f, { at: 22 })] },
  { name: 'stretch 伸懒腰', act: (f) => [stretch(f, { at: 22, hold: 40 })] },
  { name: 'countOff 数数', act: (f) => [countOff(f, { at: 30, times: 3, gap: 22 })] },
  {
    name: 'tug 往回拽',
    act: (f) => [tug(f, { at: 18, until: 98, beat: 14 })],
    fx: (f, x, y, p) => (
      <g>
        <rect x={x + 150} y={y - 110} width={16} height={110} fill="#55617f" />
        {f >= 14 && f < 98 ? <TugRope a={onKe(p, ...handAt(p.aR ?? 12, 'R'))} b={[x + 152, y - 70]} s={S} /> : <TugRope a={[x + 120, y - 4]} b={[x + 152, y - 70]} s={S} />}
      </g>
    ),
  },
  {
    name: 'crank 摇把手',
    act: (f) => [crank(f, CRANK)],
    fx: (f, x, y, p) => crankAt(f, x, y, p, 'back'),
    front: (f, x, y, p) => crankAt(f, x, y, p, 'front'),
  },
  {
    name: 'hammer 抡锤子',
    act: (f) => [hammer(f, { beats: BEATS, from: 0, until: LOOP })],
    fx: (f, x, y) => {
      const [hx, hy] = hammerHitAt('R');
      const top = y + S * hy;
      // 被砸的木桩:每一锤矮一截再弹回
      const sink = 5 * hit(f);
      return (
        <g>
          <rect x={x + S * hx - 22} y={top + sink} width={44} height={y - top - sink} fill="#b98a55" />
          <rect x={x + S * hx - 26} y={top + sink} width={52} height={8} fill="#d9b382" />
          {BEATS.map((b) => <ImpactRing key={b} f={f} at={b} x={x + S * hx} y={top} r={44} squashY={0.3} color={colors.white} />)}
          {BEATS.map((b) => <Dust key={b} f={f} at={b} x={x + S * hx} y={top} s={0.9} n={4} />)}
        </g>
      );
    },
  },
  { name: 'rummage 翻找', act: (f) => [rummage(f, { at: 12, until: 100, beat: 18 })], front: (_f, x, y) => <g transform={`translate(${x + 112} ${y})`}><Pile /></g> },
  {
    name: 'handOver 递过去',
    act: (f) => [handOver(f, { at: 30, take: 64, from: 0 })],
    fx: (f, x, y) => {
      // 对面伸过来接的手:60 帧到位,64 帧拿走
      const k = f < 64 ? clamp01((f - 48) / 12) : 1 - clamp01((f - 66) / 12);
      const hx = lerp(x + 200, x + 118, k);
      return (
        <g>
          <rect x={hx} y={y - 96} width={Math.max(0, x + 214 - hx)} height={26} fill={colors.blue} />
          {f >= 64 && f < 80 ? <g transform={`translate(${hx + 14} ${y - 96}) scale(${S})`}><Parcel /></g> : null}
        </g>
      );
    },
  },
  {
    name: 'hug 抱住',
    act: (f) => [hug(f, HUG)],
    fx: (f, x, y) => {
      // 被抱的大抱枕:抱紧时被挤窄
      const q = hugSqueeze(f, HUG);
      const w = 70 * (1 - 0.22 * q);
      const left = x + (44 + HUG.reach) * S - 6;
      return (
        <g>
          <rect x={left} y={y - 110 * (1 + 0.1 * q)} width={w} height={110 * (1 + 0.1 * q)} rx={6} fill={colors.blueSoft} />
          <rect x={left + w * 0.3} y={y - 78} width={8} height={10} fill={colors.ink} />
          <rect x={left + w * 0.7} y={y - 78} width={8} height={10} fill={colors.ink} />
        </g>
      );
    },
  },
  { name: 'juggle 抛接', act: (f) => [juggle(f, { at: 10, until: 84 })] },
  { name: 'salute 敬礼', act: (f) => [salute(f, { at: 26, out: 92 })] },
  { name: 'dustOff 拍灰', loop: 60, act: (f) => [dustOff(f, { at: 12, times: 4, gap: 8 })] },
];

export const HandsSheet: React.FC = () => {
  const g = useCurrentFrame();
  const cols = 5;
  const cw = 1920 / cols;
  const ch = 1080 / Math.ceil(CELLS.length / cols);
  return (
    <AbsoluteFill style={{ background: '#0b1020' }}>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {CELLS.map((c, i) => {
          const f = g % (c.loop ?? LOOP);
          const cx = (i % cols) * cw + cw / 2 - 30;
          const cy = Math.floor(i / cols) * ch + ch - 40;
          const p = keAct(f, { x: cx, y: cy, s: S }, autoBlink(f, i), ...c.act(f));
          return (
            <g key={c.name}>
              <rect x={(i % cols) * cw + 6} y={Math.floor(i / cols) * ch + 6} width={cw - 12} height={ch - 12} rx={14} fill="#121a33" />
              <line x1={cx - 150} x2={cx + 210} y1={cy + 2} y2={cy + 2} stroke="#2a3558" strokeWidth={2} />
              <KeShadow {...shadowOf(p)} />
              {c.fx?.(f, cx, cy, p)}
              <PixelKe {...p} />
              {c.front?.(f, cx, cy, p)}
            </g>
          );
        })}
      </svg>
      {CELLS.map((c, i) => (
        <div key={c.name} style={{ position: 'absolute', left: (i % cols) * cw + 22, top: Math.floor(i / cols) * ch + 16, color: '#c9d3f0', fontFamily: FONT_STACKS.zh, fontSize: 24, fontWeight: 700 }}>
          {c.name}
        </div>
      ))}
    </AbsoluteFill>
  );
};
