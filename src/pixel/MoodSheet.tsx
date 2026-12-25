/**
 * 小克情绪动作样张(会动):mood.tsx 里每个动作一格,循环演。只给人看样子用,不进正片。
 * 渲:stills MoodSheet 0-110:10
 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import type { CritterProps } from '../critter/Critter';
import { FONT_STACKS } from '../tokens';
import { PixelKe } from './PixelKe';
import { type Act, Dust, KeShadow, autoBlink, keAct, shadowOf } from './act';
import { type FumeOpt, type ShiverOpt, type SulkOpt, doze, eureka, eyeRoll, fume, fumeHits, fumeTint, gasp, giggle, proud, relief, shiver, shiverTint, shy, sigh, smug, sob, sulk, sulkTurn, yawn } from './mood';

const LOOP = 120;
type Cell = {
  name: string;
  act: (f: number, x: number, y: number) => (Act | null)[];
  fx?: (f: number, x: number, y: number) => React.ReactNode;
  /** Act 带不了的属性(染色),直接摊在 <PixelKe> 上 */
  ke?: (f: number) => Partial<CritterProps>;
  /** 转身:横向压缩和背影 */
  turn?: (f: number) => { turn: number; back: boolean };
};

const FUME: FumeOpt = { at: 26, until: 96 };
const COLD: ShiverOpt = { at: 16, until: 98 };
const SULK: SulkOpt = { at: 20, until: 96 };

const CELLS: Cell[] = [
  { name: 'sigh 叹气', act: (f) => [sigh(f, { at: 34, dur: 52 })] },
  { name: 'giggle 偷笑', act: (f) => [giggle(f, { at: 16, until: 98 })] },
  { name: 'fume 生气', act: (f) => [fume(f, FUME)], ke: (f) => fumeTint(f, FUME), fx: (f, x, y) => fumeHits(FUME).map((h) => <Dust key={h} f={f} at={h} x={x} y={y} s={1.1} n={4} />) },
  { name: 'shy 害羞', act: (f) => [shy(f, { at: 14, until: 100 })] },
  { name: 'sob 哭', act: (f) => [sob(f, { at: 14, until: 98 })] },
  { name: 'yawn 打哈欠', act: (f) => [yawn(f, { at: 26, dur: 48 })] },
  { name: 'doze 打瞌睡', act: (f) => [doze(f, { at: 4, wake: 84 })] },
  { name: 'shiver 发抖', act: (f) => [shiver(f, COLD)], ke: (f) => shiverTint(f, COLD) },
  { name: 'smug 得意', act: (f) => [smug(f, { at: 20, until: 100 })] },
  { name: 'eyeRoll 翻白眼', act: (f) => [eyeRoll(f, { at: 30, dur: 50 })] },
  { name: 'relief 松一口气', act: (f) => [relief(f, { at: 40, tense: 26, dur: 50 })] },
  { name: 'eureka 恍然大悟', act: (f) => [eureka(f, { at: 40, stun: 20 })] },
  { name: 'sulk 生闷气', act: (f) => [sulk(f, SULK)], turn: (f) => sulkTurn(f, SULK) },
  { name: 'gasp 倒吸一口气', act: (f) => [gasp(f, { at: 36, dur: 44 })] },
  { name: 'proud 骄傲', act: (f) => [proud(f, { at: 20, until: 100 })] },
];

export const MoodSheet: React.FC = () => {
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
          const cy = Math.floor(i / cols) * ch + ch - 46;
          const p = keAct(f, { x: cx, y: cy, s: 1.6 }, autoBlink(f, i), ...c.act(f, cx, cy));
          const t = c.turn?.(f);
          const ke = <PixelKe {...p} {...c.ke?.(f)} back={t?.back} />;
          return (
            <g key={c.name}>
              <rect x={(i % cols) * cw + 6} y={Math.floor(i / cols) * ch + 6} width={cw - 12} height={ch - 12} rx={14} fill="#121a33" />
              <line x1={cx - 150} x2={cx + 150} y1={cy + 2} y2={cy + 2} stroke="#2a3558" strokeWidth={2} />
              <KeShadow {...shadowOf(p, cy)} />
              {c.fx?.(f, cx, cy)}
              {t ? <g transform={`translate(${p.x} 0) scale(${t.turn} 1) translate(${-p.x} 0)`}>{ke}</g> : ke}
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
