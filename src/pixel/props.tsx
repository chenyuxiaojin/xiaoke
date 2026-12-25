/**
 * 小克的随身道具(像素画法,和 PixelKe 同一套本地坐标:一格 = P,向上为负)。
 *   Lens  放大镜:给 holdR / holdL,原点 = 手(柄的底端),镜圈在手的上方。k = 0..1 弹出,pulse = 镜片放大一下。
 *   Hat   安全帽:给 PixelKe 的 onHead,原点 = 头顶中心。
 *   Badge 工牌:给 PixelKe 的 onBody,挂绳从头顶两侧垂下来,牌子挂在两眼下面;swing = 摆动角度(度),mirror = 小克整体翻转时把字翻回来。
 * 颜色:镜圈 / 描边用墨色,工牌顶条用品牌蓝(theme),安全帽黄是道具定色。
 */
import React from 'react';
import { colors } from '../tokens';
import { FONT_STACKS, withAlpha } from '../tokens';
import { Bits, KE_BODY, P } from './PixelKe';

const LENS_ROWS = [
  '..XXXX..',
  '.XGGWGX.',
  'XGGGGWGX',
  'XGGGGGGX',
  'XGGGGGGX',
  'XGGGGGGX',
  '.XGGGGX.',
  '..XXXX..',
  '...HH...',
  '...HH...',
  '...HH...',
];
/** 镜圈一格多大(本地单位);镜心离手多高 */
export const LENS_C = 3.4;
export const LENS_UP = (LENS_ROWS.length - 4) * LENS_C;
export const Lens: React.FC<{ k?: number; pulse?: number; tilt?: number }> = ({ k = 1, pulse = 0, tilt = 0 }) => {
  if (k <= 0) return null;
  const s = k * (1 + 0.15 * pulse);
  return (
    <g transform={`rotate(${tilt}) scale(${k})`}>
      <g transform={`translate(0 ${-LENS_UP}) scale(${s / Math.max(0.001, k)}) translate(0 ${LENS_UP})`}>
        <Bits rows={LENS_ROWS} c={LENS_C} fills={{ X: colors.ink, G: withAlpha(colors.blueSoft, 0.42), W: withAlpha(colors.white, 0.9), H: colors.ink2 }} />
      </g>
    </g>
  );
};

const HAT_ROWS = ['....YYYYY....', '..YYYYWYYYY..', '.YYYYYWYYYYY.', '.YYYYYYYYYYY.', 'BBBBBBBBBBBBB'];
export const Hat: React.FC<{ dy?: number; rot?: number }> = ({ dy = 0, rot = 0 }) => (
  <g transform={`translate(0 ${dy}) rotate(${rot} 0 -10)`}>
    <Bits rows={HAT_ROWS} c={P * 0.86} fills={{ Y: '#ffd34d', W: '#fff6c9', B: '#d9a520' }} cy={P * 0.55} />
  </g>
);

const MINI = ['XXXXXXXXX', 'XKXXXXXKX', 'XKXXXXXKX', 'XXXXXXXXX', '.X.X.X.X.'];
/** 工牌:本地单位。挂绳上端在头顶(-72)两侧,牌子 35 × 38,顶在两眼下面 */
export const Badge: React.FC<{ swing?: number; k?: number; mirror?: boolean }> = ({ swing = 0, k = 1, mirror = false }) => {
  if (k <= 0) return null;
  const top = -72;
  const cardTop = -38;
  const W = 36;
  const H = 37;
  return (
    <g opacity={Math.min(1, k * 1.5)} transform={`rotate(${swing} 0 ${top}) translate(0 ${(1 - k) * -30})`}>
      <path d={`M-13 ${top} L${-W / 2 + 6} ${cardTop + 1} M13 ${top} L${W / 2 - 6} ${cardTop + 1}`} stroke={colors.blueStrong} strokeWidth={1.8} strokeLinecap="round" fill="none" />
      <g transform={mirror ? 'scale(-1 1)' : undefined}>
        <rect x={-W / 2} y={cardTop} width={W} height={H} rx={3.2} fill={colors.white} stroke={colors.ink} strokeWidth={1.3} />
        <path d={`M${-W / 2} ${cardTop + 12} V${cardTop + 3.2} A3.2 3.2 0 0 1 ${-W / 2 + 3.2} ${cardTop} H${W / 2 - 3.2} A3.2 3.2 0 0 1 ${W / 2} ${cardTop + 3.2} V${cardTop + 12} Z`} fill={colors.blue} stroke={colors.ink} strokeWidth={1.3} strokeLinejoin="round" />
        <text x={0} y={cardTop + 8.6} textAnchor="middle" fontFamily={FONT_STACKS.zh} fontWeight={700} fontSize={6.6} fill={colors.white}>
          AI 员工
        </text>
        <Bits rows={MINI} c={1.55} fills={{ X: KE_BODY, K: colors.ink }} cy={cardTop + 25.5} />
        <text x={0} y={cardTop + 33} textAnchor="middle" fontFamily={FONT_STACKS.mono} fontWeight={700} fontSize={5.4} fill={colors.ink2}>
          Agent
        </text>
      </g>
    </g>
  );
};

/** 键盘:原点 = 底边中点,比身子宽一圈;press = 正在按下的那几格(0..1 的节奏) */
const KEYS = ['KKKKKKKKKKKKKKK', 'KkKkKkKkKkKkKkK', 'KKkKkKkKkKkKkKK', 'KkKkkkkkkkkkKkK'];
export const Keyboard: React.FC<{ press?: number }> = ({ press = 0 }) => <g transform={`translate(0 ${1.5 * press})`}><Bits rows={KEYS} c={P * 0.95} fills={{ K: '#7f93b8', k: '#dfe8f8' }} /></g>;
/** 一页纸:给 holdL / holdR,原点 = 手 */
export const Sheet: React.FC<{ tilt?: number }> = ({ tilt = 0 }) => (
  <g transform={`rotate(${tilt})`}><Bits rows={['WWWWWW', 'WXXXXW', 'WWWWWW', 'WXXXWW', 'WWWWWW', 'WXXXXW', 'WWWWWW']} c={P * 0.62} fills={{ W: '#ffffff', X: '#9fb0cc' }} /></g>
);

/** 头带:给 onBody(原点 = 脚底中心),绑在眉毛上面;w = 飘带摆动 */
export const Headband: React.FC<{ k?: number; w?: number }> = ({ k = 1, w = 0 }) => k <= 0 ? null : (
  <g transform={`translate(0 ${-24 * (1 - k)})`} opacity={Math.min(1, k * 2)}>
    <g transform={`rotate(${w} 44 -67)`}><rect x={42} y={-70} width={22} height={5} fill="#ffffff" /><rect x={42} y={-65} width={16} height={5} fill="#e6ebf5" transform="rotate(18 42 -65)" /></g>
    <rect x={-45} y={-71} width={90} height={8} fill="#ffffff" /><rect x={-5} y={-71} width={10} height={8} fill="#e0483a" />
  </g>
);
/** 五样行李上的小图标,每个 8 × 8 格 */
export const ICONS = {
  tool: ['.XXXXX..', 'XXXXXXX.', 'XXXXXXX.', '...XX...', '...XX...', '...XX...', '...XX...', '...XX...'],
  skill: ['....XXX.', '...XXX..', '..XXX...', '.XXXXXX.', '....XXX.', '...XXX..', '..XX....', '.X......'],
  rule: ['XXXXXX..', 'X....XX.', 'X.XX..X.', 'X.....X.', 'X.XXX.X.', 'X.....X.', 'X.XXX.X.', 'XXXXXXX.'],
  memory: ['.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', '.XX..XX.', '.X....X.'],
  system: ['...XX...', '.XXXXXX.', '.XX..XX.', 'XX....XX', 'XX....XX', '.XX..XX.', '.XXXXXX.', '...XX...'],
};
