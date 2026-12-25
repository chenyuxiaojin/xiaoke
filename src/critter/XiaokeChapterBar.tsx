/**
 * 顶部章节进度条 + 小克在条里走(小陈 10-12:「进度条里有一个小人在走」;11-05:「小克就一个吧,不要小金了」)。
 * 来源:流程全公开 bar/ChapterBar.tsx → Claude Code Mods chapters/ChapterBar.tsx,两片各抄一份后晋升;本件 = Mods 版(只留小克、第 0 帧就在)。
 *
 * 条的样式 = cyxj-chapter-bar 定稿(bar.html,4K 数值 ÷2 = 设计单位):贴最上沿高 44;没走到 30% 黑 / 走过 60% 黑;
 * 白字没走到 60% 白 / 走过纯白,粗体 25;分段线 1.5 的 32% 白;每格宽按真实时长。
 * 小克的行为在 ./duo 的 simulateSolo(走一走、停下来想一想、小冲刺、跨章节蹦一下),按帧确定性推演,每帧查表。
 *
 * 用法:
 *   <XiaokeChapterBarLayer segs={[[0,'开场'],[570,'第一章'],…]} total={成片总帧} u={uiScale} />  叠在 Film 最上面
 *   <XiaokeChapterBar … />  单独出透明底(--scale=2 出 4K ProRes 4444)放达芬奇最上面一轨;bg 只给自查
 * segs = [起始帧, 章节名],帧 = 成片帧。hops = 小克蹦一下的帧(默认 = 第 3 段起每条分段线;想在结尾「点赞」等词上蹦就自己追加)。
 * 坐标是 1920×1080 设计单位,外面按 u 放大。颜色是定稿复刻值(同 FlowRing 的例外),不是 theme token。
 * 推演按 30fps(见 ./duo FPS)。
 */
import React, { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { INK, Ke } from './Critter';
import { simulateSolo, type DuoState } from './duo';
import { FONT_STACKS } from '../tokens';

export type ChapterSeg = readonly [startFrame: number, name: string];

export type XiaokeChapterBarProps = {
  segs: readonly ChapterSeg[];
  /** 成片总帧数 */
  total: number;
  /** 小克蹦一下的帧;不传 = 第 3 段起每条分段线 */
  hops?: number[];
  /** uiScale(4K 传 2) */
  u?: number;
  /** 关掉小克,只要条 */
  noXiaoke?: boolean;
  /** 设计画布宽:16:9 = 1920(默认),4:3 = 1440(同 ChapterCard 的 canvasW) */
  canvasW?: number;
};

const W16 = 1920;
const BAR_H = 44;
const FONT = 25;
const SIZE = 0.2; // 小克约 15 高(小陈 2026-12-15:「太抢眼了,再缩小」;原来 0.33 约 25 高会挡章节名)
const BUBBLE = SIZE / 0.33; // 气泡跟着小克一起缩
const FEET = BAR_H - 2;
const segX = (t: number, total: number, w: number) => (w * t) / total;

const Segs: React.FC<{ segs: readonly ChapterSeg[]; total: number; on: boolean; w: number }> = ({ segs, total, on, w }) => (
  <>
    {segs.map(([t, name], i) => {
      const x0 = Math.round(segX(t, total, w));
      const x1 = Math.round(segX(i + 1 < segs.length ? segs[i + 1][0] : total, total, w));
      return (
        <div
          key={`${t}-${name}`}
          style={{
            position: 'absolute',
            top: 0,
            left: x0,
            width: x1 - x0,
            height: BAR_H,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: FONT_STACKS.zh,
            fontWeight: 700,
            fontSize: FONT,
            letterSpacing: 1.5,
            whiteSpace: 'nowrap',
            boxSizing: 'border-box',
            borderRight: i < segs.length - 1 ? '1.5px solid rgba(255,255,255,.32)' : 'none',
            background: on ? 'rgba(0,0,0,.60)' : 'rgba(0,0,0,.30)',
            color: on ? '#fff' : 'rgba(255,255,255,.60)',
          }}
        >
          {name}
        </div>
      );
    })}
  </>
);

/** 脚步相位:按走过的距离算(走一步 ≈ 8px,跑一步 ≈ 16px),脚不打滑 */
const stepPhase = (d: DuoState) => (d.pose === 'run' ? (d.dist / 16) * Math.PI : (d.dist / 8) * Math.PI);

const Bubble: React.FC<{ x: number; y: number; text: string }> = ({ x, y, text }) => (
  <g transform={`translate(${x} ${y}) scale(${BUBBLE})`}>
    <rect x={0} y={-11} width={text === '…' ? 30 : 22} height={22} rx={11} fill="#fff" stroke={INK} strokeWidth={1.6} />
    <text x={text === '…' ? 15 : 11} y={6} textAnchor="middle" fontFamily={FONT_STACKS.zh} fontWeight={800} fontSize={16} fill={INK}>
      {text}
    </text>
  </g>
);

/** 条本体(canvasW 设计单位,默认 1920;透明底) */
export const XiaokeChapterBarLayer: React.FC<XiaokeChapterBarProps> = ({ segs, total, hops, u = 1, noXiaoke = false, canvasW: W = W16 }) => {
  const f = useCurrentFrame();
  const track = useMemo(
    () => (noXiaoke ? [] : simulateSolo(total, W - 36, hops ?? segs.slice(2).map(([t]) => t))),
    [noXiaoke, total, hops, segs, W],
  );
  const x = segX(f, total, W);
  const st = track.length ? track[Math.max(0, Math.min(track.length - 1, Math.round(f)))] : null;
  const blink = Math.floor(f / 3) % 31 === 0 ? 1 : 0;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: 1080, transform: `scale(${u})`, transformOrigin: '0 0', pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: BAR_H }}>
        {/* 两层各管一边,不叠:叠起来走过的部分会变成 72% 黑(30% 上再压 60%),定稿是 60% */}
        <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 0 0 ${x}px)` }}>
          <Segs segs={segs} total={total} on={false} w={W} />
        </div>
        <div style={{ position: 'absolute', inset: 0, clipPath: `inset(0 ${W - x}px 0 0)` }}>
          <Segs segs={segs} total={total} on w={W} />
        </div>
      </div>
      {st ? (
        <svg width={W} height={BAR_H + 30} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
          <Ke x={st.x} y={FEET - st.hop * 10} s={SIZE} pose={st.pose} phase={stepPhase(st)} face={st.face} flip={st.flip} look={[st.look, st.bubble === '…' ? -3 : 0]} blink={blink} />
          {st.bubble ? <Bubble x={st.x + (st.flip ? -44 : 18) * BUBBLE} y={FEET - 24 * BUBBLE} text={st.bubble} /> : null}
        </svg>
      ) : null}
    </div>
  );
};

/** 单独出的透明叠层 / 深底浅底自查用(bg 只给自查) */
export const XiaokeChapterBar: React.FC<XiaokeChapterBarProps & { bg?: string }> = ({ bg, ...p }) => (
  <AbsoluteFill style={{ background: bg }}>
    <XiaokeChapterBarLayer {...p} />
  </AbsoluteFill>
);
