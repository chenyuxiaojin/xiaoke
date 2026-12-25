/**
 * 能摆动作的小克(小陈 12-20 定:小克直接用桌宠仓库 clawd-on-desk 的图,不要圆角卡通、不要水彩)。
 *   造型 = 仓库的底稿 public/clawd/clawd-static-base.svg:身子、两只手、四条腿、两只眼睛的位置、大小、颜色都从这张原图里读,
 *   这里只管把这几块按帧号摆成各种动作(走、跳、举手、压扁…)。原图里现成的整段动画用 ./ClawdClip 直接播。
 *   换表情时的眼睛样式、腮红、头顶符号是照同一种像素画法补的(底稿只有一种眼睛)。
 * 参数和共享库的 Critter 一样(x / y / s / pose / face / look / blink / pop / squash / lean / flip / aL / aR / holdL / holdR / above …),
 *   所以走位表不用改,只把 <Ke> 换成 <PixelKe>。face.mouth 不画(这个角色没有嘴),情绪靠眼睛、腮红、头顶符号和身体的弹。
 * 本地坐标:原点 = 脚底中心,向上为负;一格 = P。
 * 动作(disney-animation-rule-skill):压扁拉长都以脚底为轴;手从肩头转,举起来时伸长一点;站着有很轻的呼吸。
 */
import React from 'react';
import type { CritterProps } from '../critter/Critter';
import { clamp, emote, mixColor, rand, stepNo } from '../critter/critterCore';
import { useClawdSvg } from './ClawdClip';

/** 一格的大小(本地单位)。身子 11 格 = 88,和原来的小克差不多宽 */
export const P = 8;
/** 角色定色:身子、眼睛、腮红 */
export const KE_BODY = '#DE886D';
const BLUSH = '#f59b93';

/** 从底稿里读出每一块(单位:格)。读不到就报错,不悄悄用别的数顶上 */
const readBase = (txt: string) => {
  const doc = new DOMParser().parseFromString(txt, 'image/svg+xml');
  const box = (id: string) => {
    const el = doc.getElementById(id);
    if (!el) throw new Error(`clawd-static-base.svg 里找不到 #${id}`);
    const n = (k: string) => Number(el.getAttribute(k));
    return { x: n('x'), y: n('y'), w: n('width'), h: n('height') };
  };
  const fill = (id: string) => doc.getElementById(id)?.getAttribute('fill') ?? '';
  const torso = box('torso');
  const legs = ['outer-left-leg', 'inner-left-leg', 'inner-right-leg', 'outer-right-leg'].map(box);
  const eye = box('left-eye');
  const armR = box('right-arm');
  const mid = torso.x + torso.w / 2;
  return {
    body: fill('body-color-group') || KE_BODY,
    eye: fill('eyes-color-group') || '#000000',
    BW: torso.w * P,
    BH: torso.h * P,
    LEG_H: legs[0].h * P,
    LEG_W: legs[0].w * P,
    /** 四条腿左边缘(离身体中线) */
    LEGS: legs.map((l) => (l.x - mid) * P),
    /** 眼睛中心离身体中线、离身子顶边;眼睛宽高 */
    EYE_X: (mid - (eye.x + eye.w / 2)) * P,
    EYE_Y: (eye.y + eye.h / 2 - torso.y) * P,
    EYE_W: eye.w * P,
    EYE_H: eye.h * P,
    /** 手:长、粗、肩头离身子顶边 */
    ARM_L: armR.w * P,
    ARM_T: armR.h * P,
    ARM_Y: (armR.y + armR.h / 2 - torso.y) * P,
  };
};
let BASE: ReturnType<typeof readBase> | null = null;

/** 一张小点阵:rows 里每个字符一格,'.' 空着,别的字符按 fills 上色。原点 = 底边中点 */
export const Bits: React.FC<{ rows: string[]; c: number; fills: Record<string, string>; cx?: number; cy?: number; mid?: boolean }> = ({ rows, c, fills, cx = 0, cy = 0, mid = false }) => {
  const w = Math.max(...rows.map((r) => r.length)) * c;
  const h = rows.length * c;
  const x0 = cx - w / 2;
  const y0 = mid ? cy - h / 2 : cy - h;
  return (
    <g>
      {rows.flatMap((r, j) =>
        [...r].map((ch, i) => (ch === '.' ? null : <rect key={`${i}-${j}`} x={x0 + i * c - 0.15} y={y0 + j * c - 0.15} width={c + 0.3} height={c + 0.3} fill={fills[ch] ?? fills.X} />)),
      )}
    </g>
  );
};

const HEART = ['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'];
const STAR = ['..X..', '..X..', 'XXXXX', '..X..', '..X..'];

/** 头顶符号(像素小图标),传给 above 用;k = 0..1 弹出来 */
export type MarkKind = 'bulb' | 'question' | 'exclaim' | 'sparkle' | 'heart' | 'sweat' | 'zzz' | 'dots';
const MARKS: Record<MarkKind, { rows: string[]; fills: Record<string, string> }> = {
  bulb: { rows: ['.XXX.', 'XXWXX', 'XXXXX', '.XXX.', '.GGG.', '..G..'], fills: { X: '#ffd34d', W: '#fff6c9', G: '#8b8f99' } },
  question: { rows: ['.XXX.', 'X...X', '...X.', '..X..', '.....', '..X..'], fills: { X: '#6fb1ff' } },
  exclaim: { rows: ['X', 'X', 'X', '.', 'X'], fills: { X: '#ffc93c' } },
  sparkle: { rows: STAR, fills: { X: '#fff2b8' } },
  heart: { rows: HEART, fills: { X: '#ff4d6d' } },
  // 汗珠:上尖下圆的水滴 + 一格高光(原来 3×4 的菱形在小尺寸下读成蓝色菱形/星星)
  sweat: { rows: ['..X..', '..X..', '.XXX.', 'XWXXX', 'XXXXX', '.XXX.'], fills: { X: '#8ecbff', W: '#eaf6ff' } },
  zzz: { rows: ['XXX...', '.X....', 'XXX.XX', '....X.', '....XX'], fills: { X: '#b9c2d6' } },
  dots: { rows: ['X.X.X'], fills: { X: '#b9c2d6' } },
};
export const KeMark: React.FC<{ kind: MarkKind; k?: number; c?: number }> = ({ kind, k = 1, c = 5 }) => {
  if (k <= 0) return null;
  const m = MARKS[kind];
  // 弹出:先冲过头再落回(底边不动)
  const s = k >= 1 ? 1 : 1.25 * Math.sin((k * Math.PI) / 2) ** 0.7 - 0.25 * k;
  return (
    <g transform={`scale(${s})`}>
      <Bits rows={m.rows} c={c} fills={m.fills} />
    </g>
  );
};

/** 眼神量化到半格:像素角色的眼睛一格一格地挪,不滑 */
const snap = (v: number, step: number) => Math.sign(v) * Math.round(Math.abs(v) / step) * step;

/**
 * 可选的两个挂点(不传就和原来一模一样):跟身子一起压扁、倾斜。
 *   onHead = 戴在头顶的东西(原点 = 头顶中心);onBody = 挂在身前的东西(原点 = 脚底中心,和身子同一套本地坐标)。
 *   整体 flip 时这两样也跟着镜像,带字的东西由调用方自己再翻回来。
 *   arms = false:没有手(第 261–273 句「大模型只会想和说,动不了手」)。
 */
export type PixelKeExtra = { onHead?: React.ReactNode; onBody?: React.ReactNode; arms?: boolean };

export const PixelKe: React.FC<CritterProps & PixelKeExtra> = (p) => {
  const baseTxt = useClawdSvg('clawd-static-base');
  if (!baseTxt) return null;
  BASE ??= readBase(baseTxt);
  const { BW, BH, LEG_H, LEG_W, LEGS, EYE_X, EYE_Y, EYE_W, EYE_H, ARM_L, ARM_T, ARM_Y } = BASE;
  const HW = BW / 2;
  const {
    x,
    y,
    s = 1,
    pose = 'stand',
    phase = 0,
    face = {},
    look = [0, 0],
    blink = 0,
    pop,
    popK = 1,
    squash = 1,
    lean = 0,
    flip = false,
    aL = 12,
    aR = 12,
    holdL,
    holdR,
    tears = 0,
    tearT = 0,
    tint,
    tintK = 0,
    opacity = 1,
    above,
    back = false,
    green = 0,
    sil = 0,
    silColor = '#2a1a33',
  } = p;
  const eyes = face.eyes ?? 'dot';
  const brows = face.brows ?? 'none';
  const blush = face.blush ?? 0;

  let body = BASE.body;
  if (tint && tintK > 0) body = mixColor(body, tint, tintK);
  if (green > 0) body = mixColor(body, '#8fbf6a', clamp(green) * 0.6);
  if (sil > 0) body = mixColor(body, silColor, sil);
  const eyeC = sil > 0.6 ? '#ffe6c4' : BASE.eye;

  // ---- 身体怎么动 ----
  const e = pop !== undefined ? emote(pop, popK) : { sx: 1, sy: 1, dy: 0 };
  let bob = e.dy;
  let rot = lean;
  let sy = e.sy * squash;
  let sx = e.sx / Math.sqrt(squash);
  let jx = 0;
  let legH = LEG_H;
  let sink = 0;
  const lift = LEGS.map(() => 0);
  const swing = LEGS.map(() => 0);
  if (pose === 'stand') {
    // 呼吸:脚不动,身子很轻地一起一伏
    const b = Math.sin(phase * 0.17);
    sy *= 1 + 0.014 * b;
    sx *= 1 - 0.008 * b;
  } else if (pose === 'walk') {
    bob += -Math.abs(Math.sin(phase)) * 3;
    rot += Math.sin(phase) * 1.6;
    LEGS.forEach((_, i) => {
      const ph = phase + (i % 2 === 0 ? 0 : Math.PI);
      lift[i] = Math.max(0, Math.sin(ph)) * P * 0.9;
      swing[i] = Math.cos(ph) * 3;
    });
  } else if (pose === 'run') {
    bob += -Math.abs(Math.sin(phase)) * 9;
    rot += 8 + Math.sin(phase * 2) * 2;
    const land = Math.pow(Math.max(0, Math.cos(phase * 2)), 6);
    sy *= 1 - land * 0.08;
    sx *= 1 + land * 0.06;
    LEGS.forEach((_, i) => {
      const ph = phase * 2 + (i % 2 === 0 ? 0 : Math.PI) + (i < 2 ? 0 : 0.6);
      lift[i] = Math.max(0, Math.sin(ph)) * P * 1.3;
      swing[i] = Math.cos(ph) * 6;
    });
  } else if (pose === 'sit') {
    legH = P * 0.5;
    sink = 0;
  } else if (pose === 'lie') {
    legH = P * 0.5;
    sy *= 0.9;
    sx *= 1.06;
    bob += Math.sin(phase * 0.3) * 0.8;
  } else if (pose === 'jump') {
    // 腾空:腿收起来一点、往两边撇
    LEGS.forEach((_, i) => {
      lift[i] = P * 0.7;
      swing[i] = (i < 2 ? -1 : 1) * 3;
    });
  } else if (pose === 'tremble') {
    jx = (rand(stepNo(phase) * 3.1) - 0.5) * 3;
    rot += (rand(stepNo(phase) * 5.3) - 0.5) * 3;
  }

  const top = -(legH + BH) + sink;
  const bot = top + BH;
  const midY = top + BH / 2;

  // ---- 眼睛 ----
  const lx = snap(look[0], 4);
  const ly = snap(look[1], 4);
  const ecx = [-EYE_X + lx, EYE_X + lx];
  const ecy = top + EYE_Y + ly;
  const bar = (cx: number, cy: number, w: number, h: number, key: React.Key, fill = eyeC) => <rect key={key} x={cx - w / 2} y={cy - h / 2} width={w} height={h} fill={fill} />;
  const c3 = (P * 2) / 3;
  const eyeNode = (() => {
    switch (eyes) {
      case 'happy':
        // ^ ^
        return ecx.map((cx, i) => <Bits key={i} rows={['XXX', 'X.X']} c={P * 0.62} fills={{ X: eyeC }} cx={cx} cy={ecy} mid />);
      case 'closed':
        return ecx.map((cx, i) => bar(cx, ecy + P * 0.5, P * 2, P * 0.55, i));
      case 'line':
        return ecx.map((cx, i) => bar(cx, ecy, P * 2, P * 0.55, i));
      case 'tiny':
        return ecx.map((cx, i) => bar(cx, ecy, P * 0.7, P * 0.7, i));
      case 'wide':
        return ecx.map((cx, i) => (
          <g key={i}>
            {bar(cx, ecy, P * 1.6, P * 2.6, 'e')}
            {bar(cx - P * 0.35, ecy - P * 0.75, P * 0.5, P * 0.5, 'h', '#ffffff')}
          </g>
        ));
      case 'squeeze':
        // > <
        return ecx.map((cx, i) => <Bits key={i} rows={i === 0 ? ['X..', '.X.', 'X..'] : ['..X', '.X.', '..X']} c={c3} fills={{ X: eyeC }} cx={cx} cy={ecy} mid />);
      case 'x':
        return ecx.map((cx, i) => <Bits key={i} rows={['X.X', '.X.', 'X.X']} c={c3} fills={{ X: eyeC }} cx={cx} cy={ecy} mid />);
      case 'heart':
        return ecx.map((cx, i) => <Bits key={i} rows={HEART} c={P * 0.5} fills={{ X: '#ff3b5c' }} cx={cx} cy={ecy} mid />);
      case 'star':
        return ecx.map((cx, i) => <Bits key={i} rows={STAR} c={P * 0.5} fills={{ X: '#ffd34d' }} cx={cx} cy={ecy} mid />);
      case 'spiral': {
        // 晕:方框里一个缺口转圈(一拍二)
        const ring: [number, number][] = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
        return ecx.map((cx, i) => {
          const gap = (stepNo(phase / 7.4) * (i ? 1 : -1) + 80) % 8;
          const rows = [0, 1, 2].map((r) => [0, 1, 2].map((col) => (ring.some(([a, b], n) => a === col && b === r && n !== gap) ? 'X' : '.')).join(''));
          return <Bits key={i} rows={rows} c={c3} fills={{ X: eyeC }} cx={cx} cy={ecy} mid />;
        });
      }
      case 'cry':
        return ecx.map((cx, i) => {
          const l = (tearT * 0.9 + i * 0.5) % 1;
          return (
            <g key={i}>
              {bar(cx, ecy, P * 2, P * 0.55, 'e')}
              {bar(cx + (i ? P * 0.6 : -P * 0.6), ecy + P * 0.8 + l * l * P * 3, P * 0.6, P * 0.9, 't', '#8ecbff')}
            </g>
          );
        });
      default: {
        const h = Math.max(P * 0.3, EYE_H * (1 - blink));
        return ecx.map((cx, i) => bar(cx, ecy, EYE_W, h, i));
      }
    }
  })();

  // 眉毛:眼睛上方一根斜条。firm / angry 往中间压,worry 往两边垂,up 抬高
  const browNode = (() => {
    if (brows === 'none') return null;
    const cfg = { firm: [12, 0], angry: [22, 0.15 * P], worry: [-18, 0], up: [0, -0.5 * P] }[brows];
    const [ang, dy] = cfg;
    const by = ecy - P * 1.75 + dy;
    return ecx.map((cx, i) => (
      <rect key={i} x={cx - P * 0.95} y={by - P * 0.22} width={P * 1.9} height={P * 0.45} fill={eyeC} transform={`rotate(${(i ? -1 : 1) * ang} ${cx} ${by})`} />
    ));
  })();

  const tearNode =
    tears > 0 && eyes !== 'cry'
      ? ecx.map((cx, i) => {
          const l = (tearT * 0.9 + i * 0.5) % 1;
          return <rect key={i} x={cx + (i ? P * 0.5 : -P * 1.1)} y={ecy + P * 1.1 + l * l * P * 3.5} width={P * 0.6} height={P * 0.9} fill="#8ecbff" opacity={clamp(tears * 2) * (1 - l)} />;
        })
      : null;

  // ---- 手 ----
  // 约定和 Critter 一样:角度 0 垂着,90 平举,170 举高。这个角色的手平时就是横着的一小块,所以 12 以下都按平放画;
  //  越往上举,手越竖,肩头也从身子侧面中间挪到上角:举到头是两块竖在头顶两角的方块(官方那个举手的样子),同时伸长一点。
  const shoulderY = top + ARM_Y;
  const arm = (side: -1 | 1, ang: number, hold?: React.ReactNode) => {
    const r = clamp((ang - 12) / 150);
    const up = r * 90;
    const len = ARM_L + P * Math.sin((r * Math.PI) / 2);
    const px = HW - 1 - (ARM_T / 2 - 1) * r;
    const py = shoulderY - (ARM_Y - ARM_T / 2) * r;
    return (
      <g key={side} transform={`translate(${side * px} ${py}) scale(${side} 1) rotate(${-up})`}>
        <rect x={-P * 0.6} y={-ARM_T / 2} width={len + P * 0.6} height={ARM_T} fill={body} />
        {hold ? <g transform={`translate(${len - P * 0.6} 0) rotate(${up}) scale(${side} 1)`}>{hold}</g> : null}
      </g>
    );
  };

  const legs = LEGS.map((lx0, i) => (
    <rect key={i} x={lx0 + swing[i]} y={bot - 1} width={LEG_W} height={Math.max(P * 0.3, legH + 1 - lift[i])} fill={body} />
  ));

  return (
    <g transform={`translate(${x + jx * s} ${y}) scale(${s * (flip ? -1 : 1)} ${s})`} opacity={opacity}>
      <g transform={`translate(0 ${bob}) rotate(${rot} 0 ${midY}) scale(${sx} ${sy})`}>
        {legs}
        <rect x={-HW} y={top} width={BW} height={BH} fill={body} />
        {p.arms === false ? null : arm(-1, aL, holdL)}
        {p.arms === false ? null : arm(1, aR, holdR)}
        {!back && blush > 0 ? (
          <g fill={BLUSH} opacity={clamp(blush) * (1 - sil)}>
            <rect x={ecx[0] - P * 2.1} y={ecy + P * 1.25} width={P * 1.5} height={P * 0.7} />
            <rect x={ecx[1] + P * 0.6} y={ecy + P * 1.25} width={P * 1.5} height={P * 0.7} />
          </g>
        ) : null}
        {back ? null : browNode}
        {back ? null : eyeNode}
        {back ? null : tearNode}
        {p.onBody ? <g>{p.onBody}</g> : null}
        {p.onHead ? <g transform={`translate(0 ${top})`}>{p.onHead}</g> : null}
      </g>
      {above ? <g transform={`translate(0 ${top - 10 + bob * 0.6})`}>{above}</g> : null}
    </g>
  );
};
