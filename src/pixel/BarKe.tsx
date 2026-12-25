/**
 * 顶部章节条里走的那只小克,换成新造型(PixelKe)。条本身、小克怎么走(走一走、停下想一想、跨章节蹦一下)都还是共享库的:
 * 条 = critter/XiaokeChapterBar 的 XiaokeChapterBarLayer(关掉它自带的旧小克),走法 = duo 的 simulateSolo。这里的尺寸数字照那份抄,要改两边一起改。
 */
import React, { useMemo } from 'react';
import { useCurrentFrame } from 'remotion';
import { simulateSolo, type DuoState } from '../critter/duo';
import { PixelKe } from './PixelKe';
import { FONT_STACKS } from '../tokens';

const W = 1920;
const BAR_H = 44;
const SIZE = 0.2;
const FEET = BAR_H - 2;
const INK = '#2a2120';
const stepPhase = (d: DuoState) => (d.pose === 'run' ? (d.dist / 16) * Math.PI : (d.dist / 8) * Math.PI);

export const BarKe: React.FC<{ segs: readonly (readonly [number, string])[]; total: number; u?: number; font?: string }> = ({ segs, total, u = 1, font = FONT_STACKS.zh }) => {
  const f = useCurrentFrame();
  const track = useMemo(() => simulateSolo(total, W - 36, segs.slice(2).map(([t]) => t)), [total, segs]);
  const st = track[Math.max(0, Math.min(track.length - 1, Math.round(f)))];
  if (!st) return null;
  const k = SIZE / 0.33;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: 1080, transform: `scale(${u})`, transformOrigin: '0 0', pointerEvents: 'none' }}>
      <svg width={W} height={BAR_H + 30} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        <PixelKe x={st.x} y={FEET - st.hop * 10} s={SIZE} pose={st.pose} phase={stepPhase(st)} face={st.face} flip={st.flip} look={[st.look, st.bubble === '…' ? -3 : 0]} blink={Math.floor(f / 3) % 31 === 0 ? 1 : 0} />
        {st.bubble ? (
          <g transform={`translate(${st.x + (st.flip ? -44 : 18) * k} ${FEET - 24 * k}) scale(${k})`}>
            <rect x={0} y={-11} width={st.bubble === '…' ? 30 : 22} height={22} rx={11} fill="#fff" stroke={INK} strokeWidth={1.6} />
            <text x={st.bubble === '…' ? 15 : 11} y={6} textAnchor="middle" fontFamily={font} fontWeight={800} fontSize={16} fill={INK}>
              {st.bubble}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
};
