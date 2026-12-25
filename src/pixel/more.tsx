/**
 * 后来陆续加的动作层(act.tsx 只加不改,新动作都放这里)。用法同 act.tsx:每个函数返回一层 Act,交给 keAct 合成。
 *   掉下来 drop · 敲 knock · 够不着 reach · 一缩 flinch · 摊手 spread · 探身看 peer · 抱头躲 duck · 蹦一下 cheer
 *   按一下 press · 耸肩 shrug · 站不稳 balance · 举手 up · 看哪儿 gaze · 换表情 feel · 被撞 jolt
 *   onKe = 他身上某一点现在在画面的哪(东西跟着他走都从这里取)
 * 方向约定:lean / look / 手臂都是小克「本地」方向。小克转身(flip)后本地 +x = 世界 −x,所以调用处按朝向换算。
 * 每个动作都是 预备 → 动作 → 跟随(disney-animation-rule-skill)。
 */
import React from 'react';
import { Easing } from 'remotion';
import { emote } from '../critter/critterCore';
import { poses } from '../poses';
import { type Act, type KeProps, bounce, clamp01, lerp, overshoot, quadIn, sineIO } from './act';
import { ARM_UP } from './work';
import { KeMark } from './PixelKe';
import { colors as C } from '../tokens';

const u = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1, d));

/** 从天上掉下来:at 帧离开 from 高度,air 帧后落在 to(越落越快);落地压扁回弹。之前不画(opacity 0) */
export function drop(f: number, o: { at: number; x: number; from: number; to: number; air?: number }): Act {
  const { at, x, from, to, air = 12 } = o;
  if (f < at) return { x, y: from, opacity: 0 };
  if (f < at + air) {
    const t = (f - at) / air;
    return { x, y: lerp(from, to, quadIn(t)), pose: 'jump', squash: 1 + 0.16 * t, aL: 150, aR: 150, face: { eyes: 'wide' }, lift: (to - lerp(from, to, quadIn(t))) / 1.75 };
  }
  const w = (f - at - air) / 30;
  if (w > 0.7) return { x, y: to };
  return { x, y: to, squash: 1 - 0.3 * Math.exp(-7 * w) * Math.cos(15 * w), aL: lerp(150, 12, clamp01(w * 5)), aR: lerp(150, 12, clamp01(w * 5)), face: { eyes: w < 0.2 ? 'squeeze' : undefined } };
}

/** 敲墙:times 下,间隔 gap 帧(≥ 9 帧,音效不被稀疏规则吃掉)。hit 帧 = at + i·gap。side = 本地哪只手 */
export function knock(f: number, o: { at: number; times?: number; gap?: number; side?: 'L' | 'R' }): Act | null {
  const { at, times = 2, gap = 10, side = 'R' } = o;
  const end = at + gap * (times - 1);
  if (f < at - 8 || f > end + 12) return null;
  const ready = Math.min(sineIO(u(f, at - 8, 5)), 1 - sineIO(u(f, end + 5, 7)));
  let hit = 0;
  for (let i = 0; i < times; i++) {
    const t = f - (at + i * gap);
    if (t >= -3 && t <= 0) hit = Math.max(hit, (t + 3) / 3);
    else if (t > 0 && t < 4) hit = Math.max(hit, 1 - t / 4);
  }
  const d = side === 'R' ? 1 : -1;
  const arm = 12 + (56 + 34 * hit) * ready;
  return { ...(side === 'R' ? { aR: arm } : { aL: arm }), lean: d * (3 + 6 * hit) * ready, dx: d * 3 * hit, squash: 1 - 0.035 * hit, face: { brows: 'firm' }, look: [d * 3 * ready, 0] };
}
export const knockHits = (at: number, times = 2, gap = 10) => Array.from({ length: times }, (_, i) => at + i * gap);

/** 伸手去够一个正在离开的东西:at 起伸手(超调),miss 帧没够着 → 手缩回、身子一垮、眉毛下垂。local = 本地方向 */
export function reach(f: number, o: { at: number; miss: number; local: 1 | -1 }): Act | null {
  const { at, miss, local } = o;
  if (f < at - 4 || f > miss + 26) return null;
  const pre = f < at ? Math.sin(u(f, at - 4, 4) * Math.PI * 0.5) : 0;
  const out = overshoot(f, at, 10, 0.14);
  const back = sineIO(u(f, miss, 6));
  const droop = sineIO(u(f, miss + 2, 9)) * (1 - sineIO(u(f, miss + 16, 10)));
  const arm = f < at ? 12 - 8 * pre : f < miss ? 4 + 81 * out : lerp(85, 14, back);
  const k = f < miss ? clamp01(out) : 1 - back;
  return {
    ...(local > 0 ? { aR: arm } : { aL: arm }),
    lean: local * (14 * k - 2 * pre) - local * 4 * droop,
    dx: local * 4 * k,
    squash: 1 - 0.08 * droop,
    face: { eyes: f < miss + 2 ? 'wide' : undefined, brows: f < miss ? 'up' : 'worry' },
    look: [local * 4 * Math.max(k, 0.5), 3],
  };
}

/** 闭眼一缩:at 帧受到冲击,3 帧缩到最扁,10 帧回正。away = 本地往哪边躲 */
export function flinch(f: number, at: number, away: 1 | -1 = -1): Act | null {
  if (f < at - 1 || f > at + 16) return null;
  const k = f < at + 3 ? u(f, at - 1, 4) : 1 - sineIO(u(f, at + 3, 12));
  return { squash: 1 - 0.15 * k, lean: away * 8 * k, dx: away * 3 * k, face: { eyes: f < at + 8 ? 'squeeze' : undefined, brows: 'worry' } };
}

/** 摊开双手(「全部 / 所有」):at 抬起(超调),out 收回;踮脚、眼睛睁大 */
export function spread(f: number, o: { at: number; out: number }): Act | null {
  const { at, out } = o;
  if (f < at - 4 || f > out + 9) return null;
  const pre = f < at ? Math.sin(u(f, at - 4, 4) * Math.PI * 0.5) : 0;
  const k = f < out ? overshoot(f, at, 10, 0.14) : 1 - sineIO(u(f, out, 9));
  return { aL: 12 - 8 * pre + 83 * k, aR: 12 - 8 * pre + 83 * k, squash: (1 - 0.05 * pre) * (1 + 0.05 * Math.min(1, k)), face: { eyes: k > 0.5 ? 'wide' : undefined } };
}

/** 趴在边上往下看:local 方向探身,眼睛往下,身子压低、轻轻浮动 */
export function peer(f: number, o: { at: number; out?: number; local: 1 | -1 }): Act | null {
  const { at, out = Infinity, local } = o;
  const k = f < out ? sineIO(u(f, at, 8)) : 1 - sineIO(u(f, out, 8));
  if (k <= 0) return null;
  return { lean: local * 14 * k, look: [local * 3 * k, 5 * k], squash: 1 - 0.07 * k, dy: 1.2 * Math.sin((f - at) * 0.2) * k };
}

/** 抱头躲(东西往下砸):双手举过头顶带超调,压低、闭眼、冒汗、小幅发抖 */
export function duck(f: number, o: { at: number; until: number }): Act | null {
  const { at, until } = o;
  if (f < at - 3 || f > until + 10) return null;
  const k = f < until ? overshoot(f, at - 3, 9, 0.12) : 1 - sineIO(u(f, until, 10));
  const jit = Math.sin(f * 2.3) * 1.2 * Math.min(1, k);
  return {
    aL: 12 + 153 * Math.min(1.08, k),
    aR: 12 + 153 * Math.min(1.08, k),
    squash: 1 - 0.1 * Math.min(1, k),
    lean: jit,
    face: { eyes: k > 0.4 ? 'squeeze' : undefined, brows: 'worry' },
    above: <KeMark kind="sweat" k={clamp01(k * 1.4)} c={5} />,
  };
}

/** 高兴蹦一下:at 起跳(下蹲预备 → 腾空 → 落地回弹),双手举高、眯眼笑、头顶冒星;until 帧前收干净(后面紧接别的动作时用,比 celebrate 短) */
export function cheer(f: number, o: { at: number; until: number; h?: number }): Act | null {
  const { at, until, h = 40 } = o;
  if (f < at - 6 || f >= until) return null;
  const r = bounce(f, at, h, 0.9, 12);
  const arms = 12 + 150 * clamp01((f - at + 3) / 6) * clamp01((until - f) / 6);
  const mark = Math.min(clamp01((f - at) / 8), clamp01((until - f) / 5));
  return { ...r, aL: arms, aR: arms, face: { eyes: 'happy', blush: 0.8 }, above: <KeMark kind="sparkle" k={mark} c={5} /> };
}

/** 阅读光束:从小克脚下的框沿往下照到卡底的梯形(像扫描头) */
export const ReadBeam: React.FC<{ x: number; top: number; bottom: number; k: number; w0?: number; w1?: number }> = ({ x, top, bottom, k, w0 = 46, w1 = 150 }) => {
  if (k <= 0.01) return null;
  return (
    <g opacity={k}>
      <defs>
        <linearGradient id="f-read-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.blue} stopOpacity={0.55} />
          <stop offset="1" stopColor={C.blue} stopOpacity={0.04} />
        </linearGradient>
      </defs>
      <path d={`M${x - w0} ${top} L${x + w0} ${top} L${x + w1} ${bottom} L${x - w1} ${bottom} Z`} fill="url(#f-read-beam)" />
      <rect x={x - w1} y={bottom - 3} width={w1 * 2} height={4} rx={2} fill={C.blue} opacity={0.75} />
    </g>
  );
};

/** 视线:从小克眼睛到世界里一点的蓝色虚线,终点一个圆点;reach = 0..1 线头射出去的程度 */
export const SightLine: React.FC<{ from: [number, number]; to: [number, number]; k: number; reach?: number }> = ({ from, to, k, reach = 1 }) => {
  if (k <= 0.01) return null;
  const x = lerp(from[0], to[0], reach);
  const y = lerp(from[1], to[1], reach);
  return (
    <g opacity={k}>
      <line x1={from[0]} y1={from[1]} x2={x} y2={y} stroke={C.blue} strokeWidth={4} strokeDasharray="12 9" strokeLinecap="round" opacity={0.85} />
      <circle cx={x} cy={y} r={8} fill={C.blue} />
    </g>
  );
};

// ───────── 按、耸肩、站不稳 ─────────

/** 伸手按一下(下拉框、按钮):手先抬过头一点 → 按下去身子一压 → 收回。at = 按到的那一帧 */
export function press(f: number, at: number, reach = 82): Act | null {
  if (f < at - 8 || f > at + 12) return null;
  const a = poses(f, [
    [at - 8, 12],
    [at - 3, reach + 14],
    [at, reach - 22],
    [at + 4, reach - 16],
    [at + 12, 12],
  ]);
  const hit = poses(f, [
    [at - 1, 0],
    [at + 1, 1],
    [at + 7, 0],
  ]);
  return { aR: a, squash: 1 - 0.09 * hit, lean: 7 * hit - 3 * clamp01((at - f) / 5) * (f < at ? 1 : 0), look: [3, 1] };
}

/** 耸肩:两手半举、眼睛一条线、身子一提再落 */
export function shrug(f: number, at: number, dur = 16): Act | null {
  if (f < at || f > at + dur + 8) return null;
  const k = Math.min(clamp01((f - at) / 5), 1 - clamp01((f - at - dur) / 8));
  return { aL: 12 + 50 * k, aR: 12 + 50 * k, dy: -3 * k, face: { eyes: k > 0.4 ? 'line' : undefined }, squash: 1 + 0.03 * k };
}

/** 站在会动的东西上:速度 v(像素/帧)变化时身子往反方向倒、两手张开保持平衡 */
export function balance(v: number, dv: number, k = 1): Act {
  const lean = Math.max(-14, Math.min(14, -dv * 1.6 * k));
  const arms = Math.min(1, Math.abs(v) / 6) * k;
  return { lean, aL: 12 + 88 * arms, aR: 12 + 88 * arms };
}

// ───────── 举手、看、换表情、被撞;他身上的点 ─────────

const u0 = (f: number, at: number, d: number) => Math.min(1, Math.max(0, (f - at) / d));
const EASE = Easing.bezier(0.45, 0, 0.18, 1);

/** 砸一下的余震(大小、快慢);甩一下的余晃。w = 距离那一下过了几帧 */
export const thud = (w: number, k = 0.1) => (w < 0 ? 0 : k * Math.exp(-0.3 * w) * Math.cos(0.7 * w));
export const ring = (w: number, amp: number, damp = 0.11, freq = 0.42) => (w < 0 ? 0 : amp * Math.exp(-damp * w) * Math.sin(freq * w));

/** 从 from 举到 to(两只手,或只举一只) */
export const up = (f: number, from: number, to: number, side: 'both' | 'R' | 'L' = 'both'): Act | null => {
  if (f < from || f > to + 6) return null;
  const a = lerp(12, ARM_UP, EASE(u0(f, from, 5)) * (1 - EASE(u0(f, to, 6))));
  return side === 'both' ? { aL: a, aR: a } : side === 'R' ? { aR: a } : { aL: a };
};
/** a 到 b 这段眼睛看 look 那边 */
export const gaze = (f: number, a: number, b: number, look: [number, number]): Act | null => (f < a || f >= b ? null : { look });
/** a 到 b 这段换一张脸(可以顺手带别的属性) */
export const feel = (f: number, a: number, b: number, face: NonNullable<Act['face']>, extra: Act = {}): Act | null => (f < a || f >= b ? null : { face, ...extra });
/** 被撞一下:身子往 dir 那边一歪再回来 */
export const jolt = (f: number, at: number, dir: number, k = 1): Act | null => (f < at || f > at + 18 ? null : { lean: 10 * k * dir * Math.exp(-0.26 * (f - at)) * Math.cos(0.5 * (f - at)), squash: 1 - 0.1 * k * Math.exp(-0.3 * (f - at)) * Math.cos(0.7 * (f - at)), face: f < at + 5 ? { eyes: 'squeeze' } : undefined });

/** keAct 合成出来的那份属性(带 lift) */
export type KeState = KeProps & { lift: number };
const sgn = (p: KeState) => (p.flip ? -1 : 1);
/** 他身上本地坐标 (lx, ly) 这一点,现在在画面的哪:压扁、歪身、弹一下都算进去 */
export const onKe = (p: KeState, lx: number, ly: number): [number, number] => {
  const e = p.pop !== undefined ? emote(p.pop, p.popK ?? 1) : { sx: 1, sy: 1, dy: 0 }, q = p.squash ?? 1;
  const breath = !p.pose || p.pose === 'stand' ? 1 + 0.014 * Math.sin((p.phase ?? 0) * 0.17) : 1;
  // 12-25:认得本体新加的腿长(身子跟着升降)和歪身以脚为轴;这两样不用时算出来和原来一样
  const legUp = 16 * ((p.legLen ?? 1) - 1);
  const r = ((p.lean ?? 0) * Math.PI) / 180, s = p.s ?? 1;
  const feet = !!p.leanFeet && r !== 0;
  const px = feet ? Math.sign(r) * 36 : 0, py = feet ? 0 : -(44 + legUp);
  const X = (lx * e.sx) / Math.sqrt(q) - px, Y = (ly - legUp) * e.sy * q * breath - py;
  return [p.x + sgn(p) * s * (px + X * Math.cos(r) - Y * Math.sin(r)), p.y + s * (py + X * Math.sin(r) + Y * Math.cos(r) + e.dy)];
};
/** 身子歪了多少度(画面上的方向) */
export const tiltOf = (p: KeState) => sgn(p) * (p.lean ?? 0);
