/**
 * 讲解和交流动作的样张(会动):talk.tsx 里每个动作一格,循环演。只给人看样子用,不进正片。
 * 渲:stills TalkSheet 0-119:8
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { poses } from '../poses';
import { FONT_STACKS, colors } from '../tokens';
import { PixelKe } from './PixelKe';
import { type Act, Dust, KeShadow, autoBlink, keAct, shadowOf } from './act';
import { TAP_FOOT_X, argue, bow, callOut, eavesdrop, explain, facepalm, highFive, hush, lookAround, pointUp, ponder, present, sayNo, tapFoot, tapFootHits, whisper } from './talk';

export const TALK_LOOP = 120;
const S = 1.6;
type Cell = { name: string; act: (f: number, x: number, y: number) => (Act | null)[]; fx?: (f: number, x: number, y: number) => React.ReactNode };
const Box = <g><rect x={-22} y={-44} width={44} height={44} fill={colors.blue} /><rect x={-22} y={-44} width={44} height={9} fill={colors.blueStrong} /></g>;
const TAP = { at: 14, until: 100 };

const CELLS: Cell[] = [
  { name: 'explain 讲解', act: (f) => [explain(f, { beats: [16, 30, 44, 58, 70, 84] })] },
  { name: 'sayNo 摆手说不', act: (f) => [sayNo(f, { at: 18, until: 92 })] },
  { name: 'hush 嘘', act: (f) => [hush(f, { at: 20, until: 94 })] },
  { name: 'ponder 托腮想', act: (f) => [ponder(f, { at: 16, until: 98 })] },
  { name: 'bow 鞠躬', act: (f) => [bow(f, { at: 30, hold: 34 })] },
  {
    name: 'highFive 击掌',
    act: (f) => [highFive(f, { at: 40 }), highFive(f, { at: 88 })],
    // 对面伸过来的那只手:拍到的那一帧正好碰上,弹开
    fx: (f, x, y) => [40, 88].map((at) => (f < at - 12 || f > at + 16 ? null : <rect key={at} x={x + 36 * S - 16} y={y - 88 * S - 28 + poses(f, [[at - 12, -40], [at - 3, -14], [at, 0], [at + 3, -16], [at + 16, -60]])} width={32} height={20} fill={colors.blueSoft} opacity={Math.min(1, (f - at + 12) / 4, (at + 16 - f) / 6)} />)),
  },
  { name: 'eavesdrop 侧耳听', act: (f) => [eavesdrop(f, { at: 18, until: 94 })] },
  { name: 'callOut 喊话', act: (f) => [callOut(f, { at: 32, until: 60 }), callOut(f, { at: 86, until: 106, dir: 0 })] },
  { name: 'present 请看', act: (f) => [present(f, { at: 20, until: 94 })], fx: (_f, x, y) => <g transform={`translate(${x + 138} ${y})`}>{Box}</g> },
  { name: 'facepalm 捂脸', act: (f) => [facepalm(f, { at: 26, until: 92 })] },
  { name: 'whisper 说悄悄话', act: (f) => [whisper(f, { at: 14, until: 98 })] },
  { name: 'argue 争辩', act: (f) => [argue(f, { at: 14, until: 96 })] },
  { name: 'pointUp 注意', act: (f) => [pointUp(f, { at: 24, until: 92 })] },
  { name: 'tapFoot 等得不耐烦', act: (f) => [tapFoot(f, TAP)], fx: (f, x, y) => tapFootHits(TAP).map((at) => <Dust key={at} f={f} at={at} x={x + TAP_FOOT_X * S} y={y} s={0.7} n={4} />) },
  { name: 'lookAround 左右张望', act: (f) => [lookAround(f, { at: 16, until: 96 })] },
];

export const TalkSheet: React.FC = () => {
  const g = useCurrentFrame();
  const f = g % TALK_LOOP;
  const cols = 5;
  const cw = 1920 / cols;
  const ch = 1080 / Math.ceil(CELLS.length / cols);
  return (
    <AbsoluteFill style={{ background: '#0b1020' }}>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {CELLS.map((c, i) => {
          const cx = (i % cols) * cw + cw / 2;
          const cy = Math.floor(i / cols) * ch + ch - 60;
          const p = keAct(f, { x: cx, y: cy, s: S }, autoBlink(f, i), ...c.act(f, cx, cy));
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
