/**
 * 像素小克设定图(会动):表情 / 动作 / 头顶符号和手里的东西,上面浅底、下面深底各看一遍。
 * 只给人看样子用,不进正片。渲:stills KeSheet 0,40
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { blinkAt, type CritterProps } from '../critter/Critter';
import { FONT_STACKS } from '../tokens';
import { colors } from '../tokens';
import { KeMark, PixelKe, type MarkKind } from './PixelKe';

type Cell = { name: string; props: (f: number) => Partial<CritterProps>; dy?: (f: number) => number };
const loop = (f: number, n: number) => (f % n) / n;

const FACES: Cell[] = [
  { name: '平常', props: (f) => ({ blink: blinkAt(f / 30) }) },
  { name: '开心', props: () => ({ face: { eyes: 'happy', blush: 1 } }) },
  { name: '闭眼', props: () => ({ face: { eyes: 'closed' } }) },
  { name: '惊讶', props: () => ({ face: { eyes: 'wide' } }) },
  { name: '使劲', props: () => ({ face: { eyes: 'squeeze' } }) },
  { name: '无语', props: () => ({ face: { eyes: 'line' } }) },
  { name: '晕', props: (f) => ({ face: { eyes: 'spiral' }, phase: f * 0.62 }) },
  { name: '倒', props: () => ({ face: { eyes: 'x' } }) },
  { name: '爱心', props: () => ({ face: { eyes: 'heart', blush: 0.8 } }) },
  { name: '星星眼', props: () => ({ face: { eyes: 'star' } }) },
  { name: '哭', props: (f) => ({ face: { eyes: 'cry' }, tearT: f / 30 }) },
  { name: '认真', props: () => ({ face: { brows: 'firm' } }) },
];

/** 原地跳:蹲 → 腾空 → 落地压扁 */
const hop = (f: number) => {
  const u = loop(f, 48);
  const air = u > 0.2 && u < 0.7;
  const k = air ? Math.sin(((u - 0.2) / 0.5) * Math.PI) : 0;
  const squash = u < 0.2 ? 1 - 0.2 * Math.sin((u / 0.2) * Math.PI * 0.5) : air ? 1 + 0.1 * k : 1 - 0.22 * Math.max(0, 1 - (u - 0.7) / 0.12);
  return { air, y: -80 * k, squash };
};

const MOVES: Cell[] = [
  { name: '站', props: (f) => ({ blink: blinkAt(f / 30), phase: f * 0.62 }) },
  { name: '走', props: (f) => ({ pose: 'walk', phase: f * 0.62 }) },
  { name: '跑', props: (f) => ({ pose: 'run', phase: f * 0.5 }) },
  { name: '跳', props: (f) => ({ pose: hop(f).air ? 'jump' : 'stand', squash: hop(f).squash, aL: hop(f).air ? 150 : 12, aR: hop(f).air ? 150 : 12, face: hop(f).air ? { eyes: 'happy' } : {} }), dy: (f) => hop(f).y },
  { name: '弹一下', props: (f) => ({ pop: loop(f, 60) * 2, popK: 0.7, face: { eyes: 'happy', blush: 0.6 } }) },
  { name: '挥手', props: (f) => ({ aR: 140 + 22 * Math.sin(f * 0.7), face: { eyes: 'happy' } }) },
  { name: '指', props: () => ({ aR: 60, look: [5, 0] }) },
  { name: '举双手', props: () => ({ aL: 165, aR: 165, face: { eyes: 'wide' }, look: [0, -4] }) },
  { name: '推', props: () => ({ pose: 'run', phase: 0.8, aL: 90, aR: 90, lean: 4, face: { eyes: 'squeeze' } }) },
  { name: '坐', props: () => ({ pose: 'sit' }) },
  { name: '发抖', props: (f) => ({ pose: 'tremble', phase: f / 30, face: { eyes: 'wide', brows: 'worry' } }) },
  { name: '朝左', props: () => ({ flip: true, look: [5, 0] }) },
];

const Badge = (
  <g transform="translate(0 2)">
    <rect x={-11} y={-2} width={22} height={28} fill="#fffaf0" />
    <rect x={-11} y={-2} width={22} height={7} fill={colors.blue} />
    <rect x={-5} y={9} width={10} height={7} fill="#DE886D" />
  </g>
);
const Card = (
  <g transform="translate(0 -6)">
    <rect x={-17} y={-11} width={34} height={22} fill="#ffffff" />
    <rect x={-13} y={-6} width={18} height={3} fill="#c9c9c9" />
    <rect x={-13} y={0} width={26} height={3} fill="#e2e2e2" />
  </g>
);
const mark = (kind: MarkKind) => (f: number) => ({ above: <KeMark kind={kind} k={Math.min(1, loop(f, 60) * 5)} /> });
const EXTRAS: Cell[] = [
  { name: '想到了', props: (f) => ({ ...mark('bulb')(f), face: { eyes: 'wide' } }) },
  { name: '疑问', props: mark('question') },
  { name: '注意', props: (f) => ({ ...mark('exclaim')(f), face: { eyes: 'wide' } }) },
  { name: '得意', props: (f) => ({ ...mark('sparkle')(f), face: { eyes: 'closed' } }) },
  { name: '喜欢', props: (f) => ({ ...mark('heart')(f), face: { eyes: 'happy', blush: 1 } }) },
  { name: '冒汗', props: (f) => ({ ...mark('sweat')(f), face: { brows: 'worry' } }) },
  { name: '睡', props: (f) => ({ ...mark('zzz')(f), face: { eyes: 'closed' }, pose: 'sit' }) },
  { name: '在想', props: (f) => ({ ...mark('dots')(f), look: [4, -4] }) },
  { name: '挂工牌', props: () => ({ holdR: Badge }) },
  { name: '举卡片', props: () => ({ aR: 150, holdR: Card, look: [4, -4] }) },
];

const Row: React.FC<{ cells: Cell[]; top: number; f: number; dark?: boolean; title: string }> = ({ cells, top, f, dark, title }) => (
  <div style={{ position: 'absolute', left: 0, top, width: 1920, height: 300 }}>
    <div style={{ position: 'absolute', left: 48, top: 0, fontFamily: FONT_STACKS.zh, fontWeight: 700, fontSize: 30, color: dark ? '#9aa6c4' : '#8a8a8a' }}>{title}</div>
    <svg width={1920} height={300} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
      {cells.map((c, i) => {
        const cx = 100 + i * 156;
        return (
          <g key={c.name}>
            <rect x={cx - 42} y={214} width={84} height={6} fill={dark ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.12)'} />
            <PixelKe x={cx} y={214 + (c.dy ? c.dy(f) : 0)} s={1.25} {...c.props(f)} />
          </g>
        );
      })}
    </svg>
    {cells.map((c, i) => (
      <div key={c.name} style={{ position: 'absolute', left: 100 + i * 156 - 70, top: 236, width: 140, textAlign: 'center', fontFamily: FONT_STACKS.zh, fontWeight: 500, fontSize: 26, color: dark ? '#dfe6f7' : '#333' }}>
        {c.name}
      </div>
    ))}
  </div>
);

export const KeSheet: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: '#fbfbfa' }}>
      <div style={{ position: 'absolute', left: 0, top: 716, width: 1920, height: 364, background: '#0e1526' }} />
      <Row cells={FACES} top={40} f={f} title="表情" />
      <Row cells={MOVES} top={376} f={f} title="动作" />
      <Row cells={EXTRAS} top={748} f={f} dark title="头顶符号 · 手里的东西(深色底)" />
      <svg width={1920} height={1080} style={{ position: 'absolute', left: 0, top: 0 }}>
        <PixelKe x={1750} y={1010} s={2.6} blink={blinkAt(f / 30)} phase={f * 0.62} aR={140 + 22 * Math.sin(f * 0.7)} face={{ eyes: 'happy', blush: 0.8 }} />
      </svg>
    </AbsoluteFill>
  );
};
