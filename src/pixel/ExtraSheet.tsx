/**
 * 小克动作库样张 2(会动):throw.tsx(扔接躲)、work.tsx(干活)、more.tsx(后来加的)里的动作,每个一格,循环演。
 * 只给人看样子用,不进正片。渲:stills ExtraSheet 0-90:6
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FONT_STACKS, colors } from '../tokens';
import { PixelKe } from './PixelKe';
import { type Act, KeShadow, arcPoint, clamp01, keAct, lerp, quadIn, shadowOf } from './act';
import * as M from './more';
import * as T from './throw';
import * as W from './work';

const LOOP = 90;
const S = 1.2;
/** 头顶的高度(本地 72,见 work.tsx 开头) */
const HEAD = 72 * S;

type Cell = {
  name: string;
  act: (f: number, x: number, y: number) => (Act | null)[];
  /** 画在他身后 / 身前的东西(世界坐标) */
  fx?: (f: number, x: number, y: number) => React.ReactNode;
  /** 以脚底为轴整体转多少度(晕倒用) */
  rot?: (f: number) => number;
};

const Box: React.FC<{ x: number; y: number; w?: number; h?: number; r?: number; o?: number }> = ({ x, y, w = 30, h = 24, r = 0, o = 1 }) =>
  o <= 0 ? null : (
    <g transform={`translate(${x} ${y}) rotate(${r})`} opacity={o}>
      <rect x={-w / 2} y={-h} width={w} height={h} fill={colors.blue} />
      <rect x={-w / 2} y={-h} width={w} height={6} fill={colors.blueStrong} />
    </g>
  );
/** 东西从上面掉到 to,at 帧到 */
const fallTo = (f: number, at: number, to: number, from = to - 190) => (f >= at ? to : lerp(from, to, quadIn(clamp01((f - (at - 12)) / 12))));

const TILES = [-90, -45, 0, 45, 90];

const CELLS: Cell[] = [
  // ── throw.tsx ──
  {
    name: 'toss over 从头顶甩',
    act: (f) => [T.toss(f, { at: 30, style: 'over' })],
    fx: (f, x, y) => (f < 30 ? <Box x={x} y={y - HEAD - 6} /> : <Box x={arcPoint([x, y - HEAD], [x + 190, y - 30], clamp01((f - 30) / 16), 40)[0]} y={arcPoint([x, y - HEAD], [x + 190, y - 30], clamp01((f - 30) / 16), 40)[1]} r={(f - 30) * 14} o={1 - clamp01((f - 42) / 5)} />),
  },
  {
    name: 'toss under 从下往上抛',
    act: (f) => [T.toss(f, { at: 30, style: 'under' })],
    fx: (f, x, y) => (f < 30 ? null : <Box x={arcPoint([x + 40, y - 40], [x + 150, y - 30], clamp01((f - 30) / 18), 70)[0]} y={arcPoint([x + 40, y - 40], [x + 150, y - 30], clamp01((f - 30) / 18), 70)[1]} w={18} h={16} r={(f - 30) * 16} o={1 - clamp01((f - 44) / 5)} />),
  },
  { name: 'catchIt 接住', act: (f) => [T.catchIt(f, { at: 30 })], fx: (f, x, y) => <Box x={x} y={fallTo(f, 30, y - HEAD - 2)} /> },
  { name: 'duck 低头躲', act: (f) => [T.duck(f, { at: 25, until: 55 })], fx: (f, x, y) => <Box x={lerp(x + 170, x - 170, clamp01((f - 22) / 34))} y={y - 78} w={22} h={18} r={-f * 12} /> },
  { name: 'shrug 耸肩', act: (f) => [T.shrug(f, 25)] },
  { name: 'pitch 连投', act: (f) => [T.pitch(f, [20, 28, 36, 44, 52])] },
  { name: 'pant 喘气', act: (f) => [T.pant(f, 15, 60)] },
  {
    name: 'faintFall 晕倒',
    act: (f) => {
      const r = T.faintFall(f, 25);
      return [{ squash: r.squash, ...(r.arms === undefined ? {} : { aL: r.arms, aR: r.arms }), face: f >= 25 ? { eyes: 'spiral' } : undefined }];
    },
    rot: (f) => -T.faintFall(f, 25).angle,
    fx: (f, x, y) => <T.DizzyStars f={f} at={T.faintFall(f, 25).hit} cx={x} cy={y - 62} s={0.8} />,
  },
  // ── work.tsx ──
  { name: 'haul 扛着重东西挪', act: (f, x, y) => [W.haul(f, { steps: [14, 27, 40, 53], to: [x + 60, y], len: 30 })], fx: (f, x, y) => <Box x={x + 60 - 30 * (4 - W.haulStep(f, { steps: [14, 27, 40, 53], to: [x + 60, y], len: 30 }))} y={y - HEAD * W.haulSquash(f, { steps: [14, 27, 40, 53], to: [x + 60, y], len: 30 })} w={54} h={36} /> },
  { name: 'bonk 被砸头', act: (f) => [W.bonk(f, 30)], fx: (f, x, y) => <Box x={x} y={fallTo(f, 30, y - HEAD * W.bonkSquash(f, 30))} /> },
  { name: 'hoist 举起来给人看', act: (f) => [W.hoist(f, 30)], fx: (f, x, y) => <Box x={x} y={y - (HEAD + 14) * W.hoistSquash(f, 30)} w={44} h={30} /> },
  { name: 'setDown 放下', act: (f) => [f < 30 ? { aL: W.ARM_UP, aR: W.ARM_UP } : null, W.setDown(f, 30)], fx: (f, x, y) => <Box x={lerp(x, x + 62, clamp01((f - 30) / 6))} y={lerp(y - HEAD - 14, y, quadIn(clamp01((f - 30) / 6)))} w={44} h={30} /> },
  {
    name: 'tread 踩着一排跑',
    act: (f, x, y) => [W.tread(f, { at: 15, end: 60, xs: TILES.map((t) => x + t), y: y - 14 })],
    fx: (_f, x, y) => TILES.map((t) => <rect key={t} x={x + t - 19} y={y - 14} width={38} height={14} fill={colors.blueSoft} />),
  },
  { name: 'brake 刹住', act: (f) => [W.brake(f, 30)] },
  { name: 'clap 拍手收工', act: (f) => [W.clap(f, { at: 15, until: 70 })] },
  { name: 'flex 使劲', act: (f) => [W.flex(f, [20, 32, 44, 56], 70)] },
  { name: 'windUp 蓄力', act: (f) => [W.windUp(f, 55)] },
  { name: 'chop 手刀', act: (f) => [W.chop(f, 45)] },
  { name: 'beckon 招手', act: (f) => [W.beckon(f, 15, 70)] },
  { name: 'plop 一屁股坐下', act: (f) => [W.plop(f, 25, 65)] },
  // ── more.tsx ──
  { name: 'drop 掉下来', act: (f, x, y) => [M.drop(f, { at: 15, x, from: y - 180, to: y })] },
  { name: 'knock 敲', act: (f) => [M.knock(f, { at: 30, times: 3 })], fx: (_f, x, y) => <rect x={x + 62} y={y - 130} width={10} height={130} fill="#2a3558" /> },
  { name: 'reach 够不着', act: (f) => [M.reach(f, { at: 20, miss: 45, local: 1 })], fx: (f, x, y) => <Box x={x + 70 + 5 * Math.max(0, f - 20)} y={y - 70 - 1.2 * Math.max(0, f - 20)} w={20} h={16} o={1 - clamp01((f - 55) / 8)} /> },
  { name: 'flinch 一缩', act: (f) => [M.flinch(f, 30)] },
  { name: 'spread 摊手', act: (f) => [M.spread(f, { at: 20, out: 60 })] },
  { name: 'peer 探身看', act: (f) => [M.peer(f, { at: 15, out: 65, local: 1 })] },
  { name: 'duck 抱头躲', act: (f) => [M.duck(f, { at: 20, until: 60 })] },
  { name: 'cheer 蹦一下', act: (f) => [M.cheer(f, { at: 25, until: 70 })] },
  { name: 'press 按一下', act: (f) => [M.press(f, 35)], fx: (f, x, y) => <rect x={x + 56} y={y - 96 + (f >= 35 && f < 40 ? 3 : 0)} width={30} height={16} rx={4} fill={f >= 35 && f < 48 ? colors.blue : colors.blueSoft} /> },
  { name: 'shrug 耸肩(短)', act: (f) => [M.shrug(f, 25)] },
  {
    name: 'balance 站不稳',
    act: (f) => [M.balance(6 * Math.sin(f * 0.21), 1.26 * Math.cos(f * 0.21)), { dx: -28.6 * Math.cos(f * 0.21), dy: -12 }],
    fx: (f, x, y) => <rect x={x - 28.6 * Math.cos(f * 0.21) - 50} y={y - 12} width={100} height={12} rx={3} fill={colors.blueSoft} />,
  },
  { name: 'up 举手', act: (f) => [M.up(f, 20, 60)] },
  { name: 'jolt 被撞', act: (f) => [M.jolt(f, 30, 1)], fx: (f, x, y) => <Box x={f < 30 ? lerp(x - 190, x - 52, quadIn(clamp01((f - 18) / 12))) : x - 52 - 3.5 * (f - 30)} y={f < 30 ? y - 30 : y - 30 + 0.12 * (f - 30) ** 2 > y ? y : y - 30 + 0.12 * (f - 30) ** 2} w={24} h={20} o={1 - clamp01((f - 55) / 8)} /> },
];

export const ExtraSheet: React.FC = () => {
  const g = useCurrentFrame();
  const f = g % LOOP;
  const cols = 7;
  const rows = Math.ceil(CELLS.length / cols);
  const cw = 1920 / cols;
  const ch = 1080 / rows;
  return (
    <AbsoluteFill style={{ background: '#0b1020' }}>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {CELLS.map((c, i) => {
          const cx = (i % cols) * cw + cw / 2;
          const cy = Math.floor(i / cols) * ch + ch - 30;
          const p = keAct(f, { x: cx, y: cy, s: S }, ...c.act(f, cx, cy));
          return (
            <g key={c.name}>
              <rect x={(i % cols) * cw + 5} y={Math.floor(i / cols) * ch + 5} width={cw - 10} height={ch - 10} rx={12} fill="#121a33" />
              <line x1={cx - 115} x2={cx + 115} y1={cy + 2} y2={cy + 2} stroke="#2a3558" strokeWidth={2} />
              <KeShadow {...shadowOf(p)} />
              {c.fx?.(f, cx, cy)}
              <g transform={c.rot ? `rotate(${c.rot(f)} ${p.x} ${p.y})` : undefined}>
                <PixelKe {...p} />
              </g>
            </g>
          );
        })}
      </svg>
      {CELLS.map((c, i) => (
        <div key={c.name} style={{ position: 'absolute', left: (i % cols) * cw + 18, top: Math.floor(i / cols) * ch + 13, color: '#c9d3f0', fontFamily: FONT_STACKS.zh, fontSize: 19, fontWeight: 700 }}>
          {c.name}
        </div>
      ))}
    </AbsoluteFill>
  );
};
