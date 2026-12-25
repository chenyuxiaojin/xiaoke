/**
 * 小克动作库样张(会动):act.tsx 里每个动作一格,循环演。只给人看样子用,不进正片。
 * 渲:stills ActSheet 0-90:6
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FONT_STACKS } from '../tokens';
import { colors } from '../tokens';
import { PixelKe } from './PixelKe';
import { type Act, Dust, ImpactRing, KeShadow, autoBlink, bounce, carry, celebrate, hop, hopLanded, idleLook, keAct, nod, peek, point, push, react, shadowOf, shake, stomp, travel, tumble, typing, wave } from './act';

const LOOP = 90;
type Cell = { name: string; act: (f: number, x: number, y: number) => (Act | null)[]; fx?: (f: number, x: number, y: number) => React.ReactNode };
const Box = <g><rect x={-14} y={-24} width={28} height={24} fill={colors.blue} /><rect x={-14} y={-24} width={28} height={6} fill={colors.blueStrong} /></g>;

const CELLS: Cell[] = [
  { name: 'hop 跳到另一点', act: (f, x, y) => [hop(f, { at: 20, from: [x - 70, y], to: [x + 70, y] })], fx: (f, x, y) => <Dust f={f} at={hopLanded({ at: 20, from: [0, 0], to: [0, 0] })} x={x + 70} y={y} s={1.6} /> },
  { name: 'travel 走过去', act: (f, x, y) => [travel(f, [[10, x - 90, y], [60, x + 90, y]])] },
  { name: 'travel run 跑', act: (f, x, y) => [travel(f, [[10, x - 90, y], [45, x + 90, y]], { run: true })] },
  { name: 'point 指', act: (f) => [point(f, { at: 20, out: 70, angle: 95 })] },
  { name: 'wave 挥手', act: (f) => [wave(f, { at: 15, dur: 50 })] },
  { name: 'nod 点头', act: (f) => [nod(f, 20, 3)] },
  { name: 'shake 摇头', act: (f) => [shake(f, 20, 3)] },
  { name: 'push 推', act: (f) => [push(f, { at: 15, until: 70 })], fx: (f, x, y) => <g transform={`translate(${x + 80} ${y})`}>{Box}</g> },
  { name: 'carry 扛', act: (f) => [carry(f, { at: 15, item: Box })] },
  { name: 'typing 打字', act: (f) => [typing(f, { at: 10, until: 80 })] },
  { name: 'stomp 跺脚', act: (f) => [stomp(f, 40)], fx: (f, x, y) => <ImpactRing f={f} at={40} x={x} y={y} r={90} squashY={0.25} /> },
  { name: 'celebrate 庆祝', act: (f) => [celebrate(f, 20)] },
  { name: 'react surprise', act: (f) => [react(f, { at: 20, kind: 'surprise', until: 80 })] },
  { name: 'react idea', act: (f) => [react(f, { at: 20, kind: 'idea', until: 80 })] },
  { name: 'react confused', act: (f) => [react(f, { at: 20, kind: 'confused', until: 80 })] },
  { name: 'react oops', act: (f) => [react(f, { at: 20, kind: 'oops', until: 80 })] },
  { name: 'peek 探头', act: (f) => [peek(f, { at: 20, out: 70, hidden: [0, 60] })] },
  { name: 'tumble 摔倒', act: (f) => [tumble(f, { at: 20, until: 60 })] },
  { name: 'bounce 原地蹦', act: (f) => [bounce(f, 25, 50)] },
  { name: 'idle 眨眼+张望', act: (f) => [autoBlink(f, 2), idleLook(f * 3, 1)] },
];

export const ActSheet: React.FC = () => {
  const g = useCurrentFrame();
  const f = g % LOOP;
  const cols = 5;
  const cw = 1920 / cols;
  const ch = 1080 / Math.ceil(CELLS.length / cols);
  return (
    <AbsoluteFill style={{ background: '#0b1020' }}>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {CELLS.map((c, i) => {
          const cx = (i % cols) * cw + cw / 2;
          const cy = Math.floor(i / cols) * ch + ch - 40;
          const p = keAct(f, { x: cx, y: cy, s: 1.6 }, ...c.act(f, cx, cy));
          return (
            <g key={c.name}>
              <rect x={(i % cols) * cw + 6} y={Math.floor(i / cols) * ch + 6} width={cw - 12} height={ch - 12} rx={14} fill="#121a33" />
              <line x1={cx - 150} x2={cx + 150} y1={cy + 2} y2={cy + 2} stroke="#2a3558" strokeWidth={2} />
              <KeShadow {...shadowOf(p)} />
              {c.fx?.(f, cx, cy)}
              <PixelKe {...p} />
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
