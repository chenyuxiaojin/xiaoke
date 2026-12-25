/**
 * 小克动作库(给 <PixelKe> 用):每个动作都是「帧号 → 一层属性」的纯函数,确定性、逐帧可算。
 * 用法:
 *   const p = keAct(f, { x: 960, y: 700, s: 2 },
 *     hop(f, { at: kw(12, '读取'), from: [700, 700], to: [960, 700] }),
 *     react(f, { at: kw(13, '拆'), kind: 'surprise' }),
 *     autoBlink(f, 3),
 *   );
 *   <svg ...><KeShadow {...shadowOf(p)} /><PixelKe {...p} /></svg>
 *
 * 合成规则(keAct):x / y = 后写的覆盖;dx / dy 累加;squash 相乘;lean、look 相加;aL / aR 有值就覆盖;
 *   face 合并;blink 取大;pose / phase / pop / above / hold / flip 后写的覆盖。没写的动作层(null / false)跳过。
 *   12-25 加:frontL / frontR(伸到身前的手)、legLift / legSwing、leanFeet 后写的覆盖;turn(侧脸)相加;legLen(腿长)相乘。
 *
 * 动作都按 disney-animation-rule-skill 拆成事件姿势:预备(反方向一点)→ 发力 → 超调 → 回落停稳。
 *   跳:下蹲预备 → 起跳拉长 → 弧线飞行(拉长 / 前倾)→ 落地压扁 → 回弹;压扁拉长以脚底为轴(PixelKe 已处理)。
 *   走:按走过的路程推步子(脚不打滑),起步身子先往后一靠,停步往前一冲再站稳(跟随动作)。
 *   指 / 举手:手先往下一收再甩上去,冲过头一点回落。
 * 时间一律从口播查表(timeline.ts 的 cueStart / kw),这里不写任何秒数。
 */
import React from 'react';
import type { CritterProps, Face, Pose } from '../critter/Critter';
import { rand } from '../critter/critterCore';
import { colors } from '../tokens';
import { KeMark, P, type FrontHand, type KeBodyExtra, type MarkKind } from './PixelKe';

export type KeProps = CritterProps & KeBodyExtra;
type Vec = [number, number];

/** 一层动作 */
export type Act = {
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  s?: number;
  squash?: number;
  lean?: number;
  look?: Vec;
  aL?: number;
  aR?: number;
  pose?: Pose;
  phase?: number;
  face?: Face;
  blink?: number;
  pop?: number;
  popK?: number;
  flip?: boolean;
  above?: React.ReactNode;
  holdL?: React.ReactNode;
  holdR?: React.ReactNode;
  opacity?: number;
  tearT?: number;
  /** 离地高度(世界像素,给影子用;跳起来时 > 0) */
  lift?: number;
  /** 伸到身前的手(见 PixelKe 的 FrontHand):后写的覆盖 */
  frontL?: FrontHand;
  frontR?: FrontHand;
  /** 侧过脸 -1..1:相加 */
  turn?: number;
  /** 腿长倍数:相乘 */
  legLen?: number;
  /** 四条腿各自抬高 / 前后摆(外左、内左、内右、外右):后写的覆盖 */
  legLift?: number[];
  legSwing?: number[];
  /** 歪身以歪向那侧的脚为轴:后写的覆盖 */
  leanFeet?: boolean;
};

// ───────── 基础曲线 ─────────
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const u01 = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1, d));
/** 慢进慢出 */
export const sineIO = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
/** 快出慢停(出场) */
export const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
/** 慢起快到(离场 / 下落) */
export const quadIn = (t: number) => clamp01(t) ** 2;
/** 阻尼回弹:w 从 0 起,amp 衰减振荡;用在落地、到位后的抖动(跟随动作) */
export const settle = (w: number, amp = 1, freq = 9, damp = 5) => (w < 0 ? 0 : amp * Math.exp(-damp * w) * Math.cos(freq * w));
/** 带超调的到位:0 → 1(先冲过头 over 再回落),dur 帧 */
export const overshoot = (f: number, at: number, dur = 14, over = 0.12) => {
  if (f <= at) return 0;
  const t = (f - at) / dur;
  if (t >= 1.6) return 1;
  // 前 60% 快速冲到 1 + over,后面阻尼回落到 1
  if (t < 0.6) return expoOut(t / 0.6) * (1 + over);
  return 1 + over * Math.exp(-6 * (t - 0.6)) * Math.cos(5 * (t - 0.6));
};
/** 弧线:从 a 到 b 的抛物线中间点抬高 h(Disney「弧线」:东西不走直线) */
export const arcPoint = (a: Vec, b: Vec, t: number, h: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - h * 4 * t * (1 - t)];

// ───────── 合成 ─────────
export function keAct(f: number, base: KeProps, ...acts: (Act | null | false | undefined)[]): KeProps & { lift: number } {
  const o: KeProps = { pose: 'stand', phase: f * 0.62, ...base };
  let dx = 0;
  let dy = 0;
  let squash = o.squash ?? 1;
  let lean = o.lean ?? 0;
  let look: Vec = o.look ?? [0, 0];
  let face: Face = { ...(o.face ?? {}) };
  let blink = o.blink ?? 0;
  let sMul = 1;
  let lift = 0;
  for (const a of acts) {
    if (!a) continue;
    if (a.x !== undefined) o.x = a.x;
    if (a.y !== undefined) o.y = a.y;
    if (a.dx) dx += a.dx;
    if (a.dy) dy += a.dy;
    if (a.s !== undefined) sMul *= a.s;
    if (a.squash !== undefined) squash *= a.squash;
    if (a.lean) lean += a.lean;
    if (a.look) look = [look[0] + a.look[0], look[1] + a.look[1]];
    if (a.aL !== undefined) o.aL = a.aL;
    if (a.aR !== undefined) o.aR = a.aR;
    if (a.pose !== undefined) o.pose = a.pose;
    if (a.phase !== undefined) o.phase = a.phase;
    if (a.face) face = { ...face, ...Object.fromEntries(Object.entries(a.face).filter(([, v]) => v !== undefined)) };
    if (a.blink !== undefined) blink = Math.max(blink, a.blink);
    if (a.pop !== undefined) o.pop = a.pop;
    if (a.popK !== undefined) o.popK = a.popK;
    if (a.flip !== undefined) o.flip = a.flip;
    if (a.above !== undefined) o.above = a.above;
    if (a.holdL !== undefined) o.holdL = a.holdL;
    if (a.holdR !== undefined) o.holdR = a.holdR;
    if (a.opacity !== undefined) o.opacity = (o.opacity ?? 1) * a.opacity;
    if (a.tearT !== undefined) o.tearT = a.tearT;
    if (a.lift) lift += a.lift;
    if (a.frontL !== undefined) o.frontL = a.frontL;
    if (a.frontR !== undefined) o.frontR = a.frontR;
    if (a.turn) o.turn = Math.max(-1, Math.min(1, (o.turn ?? 0) + a.turn));
    if (a.legLen !== undefined) o.legLen = (o.legLen ?? 1) * a.legLen;
    if (a.legLift !== undefined) o.legLift = a.legLift;
    if (a.legSwing !== undefined) o.legSwing = a.legSwing;
    if (a.leanFeet !== undefined) o.leanFeet = a.leanFeet;
  }
  const s = (o.s ?? 1) * sMul;
  return {
    ...o,
    s,
    x: o.x + dx * s,
    y: o.y + dy * s,
    squash,
    lean,
    look: [Math.max(-5, Math.min(5, look[0])), Math.max(-5, Math.min(5, look[1]))],
    face,
    blink: face.eyes && face.eyes !== 'dot' ? 0 : clamp01(blink),
    lift,
  };
}

// ───────── 常驻层:眨眼、呼吸、东张西望 ─────────
/** 自然眨眼:每 2.6–4.4 秒一次,四分之一的机会连眨两下。seed 不同的小克各眨各的 */
export function autoBlink(f: number, seed = 0): Act {
  const PERIOD = 110;
  const g = f + seed * 37;
  const n = Math.floor(g / PERIOD);
  const at = Math.floor(rand(n * 1.7 + seed) * 60) + 18;
  const t = g - n * PERIOD - at;
  const shape = (x: number) => (x < 0 || x > 4 ? 0 : [0.55, 1, 1, 0.45, 0][x]);
  const twice = rand(n * 3.3 + seed + 0.5) > 0.75;
  return { blink: Math.max(shape(t), twice ? shape(t - 7) : 0) };
}

/** 站着发呆时偶尔看一眼左右(次要动作):每 ~3.5 秒换一个方向,眼睛一格一格挪 */
export function idleLook(f: number, seed = 0, amt = 3): Act {
  const PERIOD = 105;
  const g = f + seed * 53;
  const n = Math.floor(g / PERIOD);
  const dir = rand(n * 2.1 + seed) < 0.5 ? -1 : 1;
  const w = (g - n * PERIOD) / PERIOD;
  const k = w < 0.15 ? 0 : w < 0.25 ? (w - 0.15) / 0.1 : w < 0.65 ? 1 : w < 0.75 ? 1 - (w - 0.65) / 0.1 : 0;
  return { look: [dir * amt * k, -0.5 * k] };
}

// ───────── 位移 ─────────
export type HopOpt = {
  /** 起跳(离地)那一帧 */
  at: number;
  from: Vec;
  to: Vec;
  /** 滞空帧数 */
  air?: number;
  /** 弧线最高点比两端连线高出多少(世界像素) */
  h?: number;
  /** 下蹲预备帧数 */
  crouch?: number;
  /** 落地回弹帧数 */
  land?: number;
  /** 力度(压扁拉长、前倾的幅度) */
  k?: number;
  /** 空中手势:双手举高(默认)/ 双手往后甩 / 不管 */
  arms?: 'up' | 'back' | 'none';
};
/**
 * 跳到另一个点。返回绝对位置(x / y)。起跳前停在 from,落地后停在 to。
 * 用 hopLanded(o) 拿落地那一帧(给落点的东西「压一下回弹」、扬尘用)。
 */
export function hop(f: number, o: HopOpt): Act {
  const { at, from, to, air = 14, crouch = 6, land = 14, k = 1, arms = 'up' } = o;
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const h = o.h ?? 36 + dist * 0.28 + Math.max(0, from[1] - to[1]) * 0.4;
  const dir = to[0] === from[0] ? 0 : Math.sign(to[0] - from[0]);
  if (f < at - crouch) return { x: from[0], y: from[1] };
  if (f < at) {
    // 预备:下蹲、往反方向靠,手往下收
    const c = Math.sin(u01(f, at - crouch, crouch) * Math.PI * 0.5);
    return { x: from[0], y: from[1], squash: 1 - 0.22 * k * c, lean: -dir * 5 * k * c, aL: 12 - 12 * c, aR: 12 - 12 * c, look: [dir * 2, -2 * c] };
  }
  if (f < at + air) {
    const v = (f - at) / air;
    const [x, y] = arcPoint(from, to, v, h);
    const speed = Math.abs(1 - 2 * v);
    const arm = arms === 'up' ? 12 + 140 * Math.sin(Math.PI * Math.min(1, v * 1.4)) : arms === 'back' ? 0 : undefined;
    return {
      x,
      y,
      pose: 'jump',
      squash: 1 + 0.17 * k * speed,
      lean: dir * 9 * k * Math.sin(Math.PI * v),
      aL: arm,
      aR: arm,
      look: [dir * 3, v < 0.5 ? -3 : 3],
      lift: h * 4 * v * (1 - v),
      face: { eyes: v > 0.25 && v < 0.75 ? 'happy' : undefined },
    };
  }
  // 落地:压扁 → 回弹超调 → 停稳
  const w = (f - at - air) / 30;
  if (w > land / 30 + 0.4) return { x: to[0], y: to[1] };
  return { x: to[0], y: to[1], squash: 1 - 0.26 * k * Math.exp(-7 * w) * Math.cos(16 * w), lean: -dir * 4 * k * settle(w, 1, 12, 7) };
}
export const hopLanded = (o: HopOpt) => o.at + (o.air ?? 14);

/** 原地蹦一下(高兴、强调、踩东西):hop 的原地版,返回 dy 偏移(本地单位) */
export function bounce(f: number, at: number, h = 40, k = 1, air = 12): Act {
  const r = hop(f, { at, from: [0, 0], to: [0, 0], h, k, air, crouch: 5 });
  return { dy: r.y ?? 0, squash: r.squash, lean: r.lean, aL: r.aL, aR: r.aR, pose: r.pose, lift: r.lift, look: r.look, face: r.face };
}

/**
 * 走 / 跑过一串点:keys = [[到达帧, x, y], …](第一项是出发点和出发前停的帧)。
 * 步子按走过的路程推(stride = 一步多长,脚不打滑);往左走自动转身。
 * 起步先往后一靠(预备),停下往前一冲再回正(跟随)。
 */
export function travel(f: number, keys: [number, number, number][], o: { stride?: number; run?: boolean; face?: 1 | -1 } = {}): Act {
  const stride = o.stride ?? (o.run ? 34 : 18);
  if (f <= keys[0][0]) return { x: keys[0][1], y: keys[0][2], flip: o.face === -1 ? true : undefined };
  let dist = 0;
  for (let i = 1; i < keys.length; i++) {
    const [a, x0, y0] = keys[i - 1];
    const [b, x1, y1] = keys[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    const dir = Math.sign(x1 - x0) || (o.face ?? 1);
    if (f < b) {
      const t = (f - a) / Math.max(1, b - a);
      const p = sineIO(t);
      const v = (Math.PI / 2) * Math.sin(Math.PI * t); // 归一化速度(慢进慢出)
      const moving = seg > 2;
      const d = dist + seg * p;
      return {
        x: lerp(x0, x1, p),
        y: lerp(y0, y1, p),
        pose: moving ? (o.run ? 'run' : 'walk') : 'stand',
        phase: (d / stride) * Math.PI,
        flip: dir < 0,
        lean: moving ? dir * (o.run ? 4 : 2.5) * v - (t < 0.12 ? dir * 3 * Math.sin((t / 0.12) * Math.PI) : 0) : 0,
        look: [dir * 2, 0],
      };
    }
    dist += seg;
    // 刚停下:往前一冲再回正
    const nextA = keys[i + 1]?.[0] ?? Infinity;
    if (f < Math.min(nextA, b + 18) && seg > 2) {
      const w = (f - b) / 30;
      return { x: x1, y: y1, flip: dir < 0, lean: dir * 5 * settle(w, 1, 11, 6), squash: 1 - 0.05 * Math.exp(-8 * w) };
    }
  }
  const last = keys[keys.length - 1];
  const prev = keys[keys.length - 2] ?? last;
  const dir = Math.sign(last[1] - prev[1]);
  return { x: last[1], y: last[2], flip: dir < 0 ? true : o.face === -1 ? true : undefined };
}

// ───────── 手势 ─────────
type Side = 'L' | 'R' | 'both';
const armSet = (side: Side, v: number): Act => (side === 'L' ? { aL: v } : side === 'R' ? { aR: v } : { aL: v, aR: v });

/** 指 / 举手:at 帧抬起(先往下收一下再甩上去,冲过头回落),out 帧放下。angle:90 平举,150 举高 */
export function point(f: number, o: { at: number; out?: number; side?: Side; angle?: number; lean?: number }): Act | null {
  const { at, out = Infinity, side = 'R', angle = 100 } = o;
  if (f < at - 4 || f > out + 10) return null;
  let a: number;
  if (f < at) a = 12 - 10 * Math.sin(u01(f, at - 4, 4) * Math.PI * 0.5);
  else if (f < out) a = 2 + (angle - 2) * overshoot(f, at, 10, 0.14);
  else a = lerp(angle, 12, sineIO(u01(f, out, 10)));
  const k = f < out ? clamp01((f - at + 4) / 8) : 1 - u01(f, out, 10);
  const dir = side === 'L' ? -1 : 1;
  return { ...armSet(side, a), lean: (o.lean ?? 3) * dir * k, look: [dir * 3 * k, angle > 120 ? -2 * k : 0] };
}

/** 挥手:at 起 dur 帧,手举高左右摆(摆到头慢、中间快) */
export function wave(f: number, o: { at: number; dur?: number; side?: 'L' | 'R' }): Act | null {
  const { at, dur = 36, side = 'R' } = o;
  if (f < at || f > at + dur + 8) return null;
  const k = Math.min(overshoot(f, at, 8, 0.1), 1 - u01(f, at + dur, 8));
  const a = 12 + (140 + 20 * Math.sin((f - at) * 0.62)) * k;
  return { ...armSet(side, a), lean: (side === 'L' ? -1 : 1) * 2 * Math.sin((f - at) * 0.62) * k, face: { eyes: 'happy' } };
}

/** 点头:times 下,每下 9 帧;头(眼睛)往下一点、身子跟着一压 */
export function nod(f: number, at: number, times = 2): Act | null {
  const d = 9;
  if (f < at || f > at + d * times) return null;
  const t = ((f - at) % d) / d;
  const k = Math.sin(Math.PI * t);
  return { look: [0, 4 * k], squash: 1 - 0.05 * k, dy: 1.5 * k };
}

/** 摇头:times 个来回,眼睛一格格左右(像素角色不滑),身子跟着微扭 */
export function shake(f: number, at: number, times = 2): Act | null {
  const d = 10;
  if (f < at || f > at + d * times) return null;
  const k = Math.sin(((f - at) / d) * Math.PI * 2);
  const fade = 1 - u01(f, at + d * (times - 0.5), d * 0.5);
  return { look: [4 * k * fade, 0], lean: 2.5 * k * fade, face: { brows: 'worry' } };
}

/** 推重物:at → until 期间身子前倾、双手平推、腿小步蹬(看着费劲);dir = 推的方向 */
export function push(f: number, o: { at: number; until: number; dir?: 1 | -1; strain?: number }): Act | null {
  const { at, until, dir = 1, strain = 1 } = o;
  if (f < at - 6 || f > until + 12) return null;
  const k = f < until ? sineIO(u01(f, at - 6, 8)) : 1 - sineIO(u01(f, until, 12));
  const jitter = (rand(Math.floor(f / 2) * 1.37) - 0.5) * 1.6 * strain * k;
  return {
    pose: 'walk',
    phase: (f - at) * 0.28,
    flip: dir < 0,
    lean: dir * (13 * k + jitter),
    aL: 12 + 76 * k,
    aR: 12 + 80 * k,
    face: { eyes: k > 0.5 ? 'squeeze' : undefined, brows: k > 0.5 ? 'firm' : undefined },
    squash: 1 - 0.04 * k,
  };
}

/** 举过头顶扛东西:双手举高,东西挂在头顶(above 坐标原点 = 头顶中心) */
export function carry(f: number, o: { at: number; until?: number; item: React.ReactNode; lift?: number }): Act | null {
  const { at, until = Infinity, item } = o;
  if (f < at || f > until) return null;
  const k = overshoot(f, at, 10, 0.08);
  const bob = Math.sin((f - at) * 0.31) * 1.5;
  return { aL: 12 + 153 * Math.min(1, k), aR: 12 + 153 * Math.min(1, k), above: <g transform={`translate(0 ${-(o.lift ?? 4) - 10 * (1 - k) + bob})`}>{item}</g>, squash: 1 - 0.03 * k };
}

/** 打字 / 敲键盘:双手交替上下、眼睛往下看、身子随敲击轻颤 */
export function typing(f: number, o: { at: number; until: number }): Act | null {
  const { at, until } = o;
  if (f < at || f > until) return null;
  const k = Math.min(1, (f - at) / 6, (until - f) / 6);
  const l = Math.abs(Math.sin((f - at) * 0.9));
  const r = Math.abs(Math.cos((f - at) * 0.9 + 0.4));
  return { aL: 12 + (50 + 18 * l) * k, aR: 12 + (50 + 18 * r) * k, look: [1, 4 * k], squash: 1 - 0.02 * l * k, face: { brows: 'firm' } };
}

/** 盖章 / 跺一脚:小跳起来重重落下;at = 落地那一帧(给落点做震动、涟漪) */
export function stomp(f: number, at: number, k = 1): Act {
  const air = 9;
  if (f < at - air - 5) return {};
  if (f < at - air) {
    const c = Math.sin(u01(f, at - air - 5, 5) * Math.PI * 0.5);
    return { squash: 1 - 0.18 * k * c, aL: 12 + 40 * c, aR: 12 + 40 * c };
  }
  if (f < at) {
    const v = (f - (at - air)) / air;
    return { dy: -26 * k * Math.sin(Math.PI * v) * (1 - 0.3 * v), pose: 'jump', squash: 1 + 0.12 * k * (1 - v), aL: 150, aR: 150, lift: 26 * Math.sin(Math.PI * v) };
  }
  const w = (f - at) / 30;
  if (w > 0.6) return {};
  return { squash: 1 - 0.34 * k * Math.exp(-8 * w) * Math.cos(15 * w), aL: lerp(150, 12, clamp01(w * 4)), aR: lerp(150, 12, clamp01(w * 4)), face: { eyes: w < 0.25 ? 'squeeze' : undefined } };
}

/** 探头:从 hidden(藏着的偏移,本地单位)探到 0,带一点超调;out 帧缩回去 */
export function peek(f: number, o: { at: number; out?: number; hidden: Vec }): Act {
  const { at, out = Infinity, hidden } = o;
  const k = f < out ? overshoot(f, at, 12, 0.1) : 1 - quadIn(u01(f, out, 8));
  return { dx: hidden[0] * (1 - k), dy: hidden[1] * (1 - k), look: [-Math.sign(hidden[0]) * 3 * clamp01(k), 0] };
}

// ───────── 情绪 ─────────
export type Mood = 'surprise' | 'happy' | 'think' | 'idea' | 'confused' | 'proud' | 'oops' | 'love' | 'dizzy' | 'sleepy' | 'determined' | 'sad' | 'wow';
const MOOD: Record<Mood, { face: Face; mark?: MarkKind; popK: number; look?: Vec; lean?: number; squash?: number; arms?: number }> = {
  surprise: { face: { eyes: 'wide', brows: 'up' }, mark: 'exclaim', popK: 1.1 },
  happy: { face: { eyes: 'happy', blush: 0.8 }, mark: 'sparkle', popK: 0.8 },
  think: { face: { eyes: 'dot' }, mark: 'dots', popK: 0.3, look: [3, -4], lean: -3 },
  idea: { face: { eyes: 'wide' }, mark: 'bulb', popK: 0.9, look: [0, -3], arms: 150 },
  confused: { face: { eyes: 'dot', brows: 'worry' }, mark: 'question', popK: 0.5, lean: 7 },
  proud: { face: { eyes: 'happy', blush: 0.5 }, popK: 0.6, squash: 1.04 },
  oops: { face: { eyes: 'squeeze', brows: 'worry' }, mark: 'sweat', popK: 0.7 },
  love: { face: { eyes: 'heart', blush: 1 }, mark: 'heart', popK: 0.8 },
  dizzy: { face: { eyes: 'spiral' }, popK: 0.4 },
  sleepy: { face: { eyes: 'closed' }, mark: 'zzz', popK: 0.2 },
  determined: { face: { eyes: 'dot', brows: 'firm' }, popK: 0.5, lean: 2 },
  sad: { face: { eyes: 'cry', brows: 'worry' }, popK: 0.3, squash: 0.96 },
  wow: { face: { eyes: 'star', blush: 0.6 }, mark: 'sparkle', popK: 1 },
};
/** 表情反应:at 帧换脸 + 身体弹一下 + 头顶符号弹出,until 帧收掉(默认 45 帧) */
export function react(f: number, o: { at: number; kind: Mood; until?: number; mark?: boolean }): Act | null {
  const { at, kind, until = at + 45 } = o;
  if (f < at || f > until) return null;
  const m = MOOD[kind];
  const k = Math.min(1, (f - at) / 8, (until - f) / 6);
  const markK = Math.min(clamp01((f - at) / 9), clamp01((until - f) / 6));
  const arms = m.arms ? 12 + (m.arms - 12) * overshoot(f, at, 10, 0.1) * clamp01((until - f) / 8) : undefined;
  return {
    face: m.face,
    pop: (f - at) / 30,
    popK: m.popK,
    look: m.look ? [m.look[0] * k, m.look[1] * k] : undefined,
    lean: (m.lean ?? 0) * k,
    squash: m.squash ? 1 + (m.squash - 1) * k : undefined,
    aL: arms,
    aR: arms,
    tearT: kind === 'sad' ? (f - at) / 30 : undefined,
    above: m.mark && o.mark !== false ? <KeMark kind={m.mark} k={markK} c={5} /> : undefined,
  };
}

/** 庆祝:连蹦两下、双手举高、眼睛眯成笑,头顶冒星 */
export function celebrate(f: number, at: number, k = 1): Act | null {
  if (f < at - 6 || f > at + 50) return null;
  const second = f >= at + 14;
  const r = second ? bounce(f, at + 20, 30 * k, k * 0.8, 10) : bounce(f, at, 46 * k, k, 12);
  const arms = 12 + 150 * clamp01((f - at + 2) / 6) * clamp01((at + 46 - f) / 8);
  return { ...r, aL: arms, aR: arms, face: { eyes: 'happy', blush: 0.8 }, above: <KeMark kind="sparkle" k={Math.min(clamp01((f - at) / 8), clamp01((at + 50 - f) / 8))} c={5} /> };
}

/** 摔一跤 / 被撞:往 dir 方向倒、眼睛打叉,until 帧站起来 */
export function tumble(f: number, o: { at: number; until: number; dir?: 1 | -1 }): Act | null {
  const { at, until, dir = 1 } = o;
  if (f < at || f > until + 16) return null;
  const down = overshoot(f, at, 10, 0.15);
  const up = sineIO(u01(f, until, 14));
  const k = down * (1 - up);
  return { lean: dir * 62 * k, squash: 1 - 0.12 * k, face: { eyes: k > 0.6 ? 'x' : 'squeeze' }, aL: 12 + 120 * k, aR: 12 + 60 * k, dy: 4 * k };
}

/** 看向世界里的一点:按小克和目标的相对位置给眼神(像素角色眼睛只挪 ±4) */
export const lookAt = (from: Vec, target: Vec, amt = 4): Act => {
  const dx = target[0] - from[0];
  const dy = target[1] - from[1];
  const d = Math.hypot(dx, dy) || 1;
  return { look: [(dx / d) * amt, (dy / d) * amt] };
};

// ───────── 配件:影子、扬尘、冲击圈、速度线(都画在同一个 <svg> 里,世界坐标) ─────────
/** 地面影子:离地越高越小越淡(Disney「扎实感」:让角色有重量、贴地) */
export const KeShadow: React.FC<{ x: number; y: number; s?: number; lift?: number; color?: string; alpha?: number }> = ({ x, y, s = 1, lift = 0, color = colors.ink, alpha = 0.22 }) => {
  const k = 1 / (1 + lift / 90);
  return <ellipse cx={x} cy={y + 1.5 * s} rx={44 * s * k} ry={6 * s * k} fill={color} opacity={alpha * k} />;
};
/** 从 keAct 的结果里取影子参数:地面 = 脚底 y 加回离地高度 */
export const shadowOf = (p: KeProps & { lift?: number }, ground?: number) => ({ x: p.x, y: ground ?? p.y + (p.lift ?? 0) * (p.s ?? 1), s: p.s ?? 1, lift: (p.lift ?? 0) * (p.s ?? 1) });

/** 落地扬尘:at 帧在脚下炸开几颗像素方块,往两边飞、变小、变淡(像素画法) */
export const Dust: React.FC<{ f: number; at: number; x: number; y: number; s?: number; color?: string; n?: number }> = ({ f, at, x, y, s = 1, color = colors.surface, n = 6 }) => {
  const t = (f - at) / 16;
  if (t < 0 || t > 1) return null;
  const e = expoOut(t);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const sp = 0.6 + rand(i * 7.1 + at) * 0.8;
        const px = x + side * (18 + 48 * sp * e) * s;
        const py = y - (6 + 16 * rand(i * 3.3 + at)) * e * s + 10 * t * t * s;
        const c = P * (0.9 - 0.6 * t) * s * (0.7 + 0.5 * rand(i + at));
        return <rect key={i} x={px - c / 2} y={py - c / 2} width={c} height={c} fill={color} opacity={(1 - t) * 0.9} />;
      })}
    </g>
  );
};
/** 冲击圈:落点 / 点击处一圈往外扩、变淡 */
export const ImpactRing: React.FC<{ f: number; at: number; x: number; y: number; r?: number; color?: string; dur?: number; squashY?: number }> = ({ f, at, x, y, r = 60, color = colors.blue, dur = 16, squashY = 1 }) => {
  const t = (f - at) / dur;
  if (t < 0 || t > 1) return null;
  const e = expoOut(t);
  return <ellipse cx={x} cy={y} rx={r * e} ry={r * e * squashY} fill="none" stroke={color} strokeWidth={4 * (1 - t) + 0.5} opacity={1 - t} />;
};
/** 速度线:快速移动时身后拖三条线(k = 0..1 随速度) */
export const SpeedLines: React.FC<{ x: number; y: number; dir: 1 | -1; k: number; s?: number; color?: string }> = ({ x, y, dir, k, s = 1, color = colors.white }) => {
  if (k <= 0.05) return null;
  return (
    <g opacity={Math.min(1, k)}>
      {[-30, -14, 2].map((oy, i) => (
        <rect key={i} x={x - dir * (60 + i * 8) * s - (dir > 0 ? 50 * k * s : 0)} y={y + oy * s} width={50 * k * s} height={3 * s} fill={color} opacity={0.6 - i * 0.15} />
      ))}
    </g>
  );
};
