/**
 * 样张:12-25 给本体加的几样(伸到身前的手、侧脸、腿长、单腿抬、歪身以脚为轴)。
 * 每格一个摆法,手和脸慢慢来回,看得出是怎么过去的。
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FONT_STACKS } from '../tokens';
import { PixelKe } from './PixelKe';
import { KeShadow, keAct, shadowOf, sineIO, type Act } from './act';

const S = 2;
const COLS = 5;
const W = 1920 / COLS;
const H = 1080 / 3;
/** 0 → 1 → 0,一个来回 90 帧,两头各停一下 */
const wave = (f: number) => {
  const t = (f % 90) / 90;
  return t < 0.35 ? sineIO(t / 0.35) : t < 0.6 ? 1 : t < 0.9 ? 1 - sineIO((t - 0.6) / 0.3) : 0;
};

const CELLS: { name: string; act: (k: number) => Act }[] = [
  { name: 'frontR 手到嘴边', act: (k) => ({ frontR: { to: [10, -30], k, hand: [10, 18] } }) },
  { name: 'frontL + frontR 身前合掌', act: (k) => ({ frontL: { to: [-7, -34], k }, frontR: { to: [7, -34], k } }) },
  { name: 'frontR 手到额头', act: (k) => ({ frontR: { to: [30, -66], k, hand: [20, 8] } }) },
  { name: 'frontR 竖一根指头', act: (k) => ({ frontR: { to: [0, -34], k, hand: [12, 14], finger: [6, 18] } }) },
  { name: '两手抱在身前', act: (k) => ({ frontL: { to: [14, -28], k, hand: [14, 12] }, frontR: { to: [-14, -24], k, hand: [14, 12] } }) },
  { name: 'turn 侧脸 → 右', act: (k) => ({ turn: k }) },
  { name: 'turn 侧脸 → 左', act: (k) => ({ turn: -k }) },
  { name: 'turn 左右来回', act: (k) => ({ turn: k * 2 - 1 }) },
  { name: 'legLen 踮脚', act: (k) => ({ legLen: 1 + 0.7 * k }) },
  { name: 'legLen 蹲低', act: (k) => ({ legLen: 1 - 0.6 * k }) },
  { name: 'legLift 抬一只脚', act: (k) => ({ legLift: [0, 0, 0, 10 * k], legSwing: [0, 0, 0, 5 * k] }) },
  { name: 'legSwing 蹬腿', act: (k) => ({ legSwing: [-6 * k, 6 * k, -6 * k, 6 * k] }) },
  { name: 'lean 老样子(绕身子中心)', act: (k) => ({ lean: 14 * k }) },
  { name: 'leanFeet 脚钉地', act: (k) => ({ lean: 14 * k, leanFeet: true }) },
  { name: '侧脸 + 手挡嘴 + 踮脚', act: (k) => ({ turn: 0.8 * k, frontR: { to: [26, -30], k, hand: [8, 20] }, legLen: 1 + 0.3 * k }) },
];

export const BodySheet: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: '#0c1020' }}>
      <svg width={1920} height={1080}>
        {CELLS.map((c, i) => {
          const x0 = (i % COLS) * W;
          const y0 = Math.floor(i / COLS) * H;
          const p = keAct(f, { x: x0 + W / 2, y: y0 + H - 70, s: S }, c.act(wave(f)));
          return (
            <g key={i}>
              <rect x={x0 + 6} y={y0 + 6} width={W - 12} height={H - 12} rx={14} fill="#121831" />
              <line x1={x0 + 30} x2={x0 + W - 30} y1={y0 + H - 70} y2={y0 + H - 70} stroke="#2a3358" strokeWidth={2} />
              <text x={x0 + 24} y={y0 + 44} fill="#dfe6ff" fontSize={24} fontWeight={700} fontFamily={FONT_STACKS.zh}>{c.name}</text>
              <KeShadow {...shadowOf(p)} />
              <PixelKe {...p} />
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
