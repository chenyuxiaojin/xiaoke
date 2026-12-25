/**
 * 位移组动作(act.tsx 只加不改,新动作放这里)。用法同 act.tsx:每个函数「帧号 + 参数 → 一层 Act」,交给 keAct 合成。
 *   蹑手蹑脚 tiptoe · 倒退着走 backpedal · 滑步急停 skid · 翻跟头 somersault · 连跳 hopChain · 匍匐 crawl
 *   踩滑 slip · 原地转圈 spin · 冲刺 sprint · 飞扑 dive · 撞墙 wallBounce · 飘落 floatDown · 爬上去 climb
 *   来回踱步 pace · 跨过去 leapOver
 *   配件:Smoke 脚下冒烟 · KeTrail 残影 · Bang 撞击星 · Brolly 小伞 · groundFix 歪倒时贴地
 *   12-25 返修:用上本体的侧脸(turn)、腿长(legLen)、单腿抬 / 摆(legLift / legSwing)、伸到身前的手(frontL / frontR)、歪身脚钉地(leanFeet)。
 *   有方向的动作都把脸侧向前进方向;两只手都要看见的那几拍(举手、乱划)侧脸只转到 0.5。
 * 约定:
 *   x / y 是画面坐标(脚底);dx / dy 是他自己的单位(keAct 会乘上他的大小 s)。
 *   往左走的动作自己会转身(flip),这时 lean / look 都按「他自己的前后」写:正 = 往前。
 *   每个动作按 disney-animation-rule-skill 拆:预备(反方向)→ 发力 → 接触 / 超调 → 回落停稳;纯函数,不存帧间状态。
 */
import React from 'react';
import { rand } from '../critter/critterCore';
import { type Act, type KeProps, arcPoint, clamp01, expoOut, lerp, quadIn, settle, sineIO } from './act';
import { Bits, type FrontHand, KeMark, PixelKe } from './PixelKe';

type Vec = [number, number];
const u = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1e-6, d));
const smooth = (t: number) => t * t * (3 - 2 * t);
const dirOf = (from: Vec, to: Vec): 1 | -1 => (to[0] < from[0] ? -1 : 1);
/** 起步加速 a、收尾减速 d(都是占全程的比例)的走位:返回 [走到几成, 这一刻的速度(0..1)] */
const trap = (t: number, a: number, d: number): [number, number] => {
  const v = 1 / (1 - a / 2 - d / 2);
  if (t <= 0) return [0, 0];
  if (t >= 1) return [1, 0];
  if (t < a) return [(v * t * t) / (2 * a), t / a];
  if (t < 1 - d) return [v * (t - a / 2), 1];
  return [1 - (v * (1 - t) ** 2) / (2 * d), (1 - t) / d];
};

/** 身子歪到 lean 度、压到 squash 时,最低的那个角会陷到地面下多少:返回让它正好贴地要加的 dy(他自己的单位) */
export const groundFix = (lean: number, squash = 1) => {
  const r = (lean * Math.PI) / 180;
  const sx = 1 / Math.sqrt(squash);
  const low = (x: number, y: number) => -44 + Math.abs(x * sx * Math.sin(r)) + (y * squash + 44) * Math.cos(r);
  return -Math.max(low(44, -72), low(44, -16), low(36, 0));
};

/** 脚踩在地上时歪身子:PixelKe 是绕身子中间转的,歪了脚会陷进地里或悬空,这里把最低的那只脚垫回地面(extra = 姿势自带的歪度,跑 = 8) */
const onGround = (a: Act, extra = 0): Act => ({ ...a, dy: (a.dy ?? 0) + groundFix((a.lean ?? 0) + extra, a.squash ?? 1) });

// ───────── 1 蹑手蹑脚 ─────────
export type TiptoeOpt = { at: number; from: Vec; to: Vec; steps?: number; beat?: number; glance?: number };
export const tiptoeEnd = (o: TiptoeOpt) => o.at + (o.steps ?? 5) * (o.beat ?? 12) + (o.glance ?? 14);
/**
 * 蹑手蹑脚:at 帧起从 from 挪到 to,共 steps 小步、每步 beat 帧。
 * 先一缩 → 踮起脚尖(腿真的变长)、脸侧向前进方向 → 每步一只脚高高抬起、慢慢落下,身子跟着挪过去 →
 * 走到一半僵住回头看一眼(glance 帧,0 = 不回头)→ 走完脚跟落回、脸转回来。
 */
export function tiptoe(f: number, o: TiptoeOpt): Act {
  const { at, from, to, steps = 5, beat = 12, glance = 14 } = o;
  const flip = dirOf(from, to) < 0;
  const end = tiptoeEnd(o);
  if (f < at - 8) return { x: from[0], y: from[1], flip };
  if (f > end + 12) return { x: to[0], y: to[1], flip };
  const gAt = at + Math.ceil(steps / 2) * beat; // 迈完这一步,僵住回头
  const tau = f < gAt ? f : f < gAt + glance ? gAt : f - glance; // 把回头那几帧抠掉的钟(步子按它走)
  const gk = glance > 0 ? smooth(u(f, gAt, 4)) * (1 - smooth(u(f, gAt + glance - 4, 4))) : 0;
  const pre = f < at ? Math.sin(Math.PI * u(f, at - 8, 6)) : 0; // 预备:先往下一缩
  const up = smooth(u(f, at - 4, 5)) * (1 - smooth(u(f, end, 8))); // 踮起来
  let n = 0; // 走到第几步(带小数):脚抬起来以后身子才挪
  for (let k = 0; k < steps; k++) n += smooth(u(tau, at + (k + 0.2) * beat, beat * 0.6));
  const i = Math.max(0, Math.min(steps - 1, Math.floor((tau - at) / beat)));
  const w = clamp01((tau - at - i * beat) / beat);
  const air = smooth(u(w, 0, 0.2)) * (1 - smooth(u(w, 0.3, 0.55))); // 抬得快、落得慢
  const sink = tau > at && w > 0.85 ? Math.exp(-0.5 * (w - 0.85) * beat) : 0; // 落脚轻轻一沉
  const S = 3.5; // 脚往前探 / 留在身后多少
  const MID = [-2.5, 2.5]; // 两对脚各偏一点,前后错开时不会叠成一条腿
  const stepping = i % 2; // 这一步迈哪一对:0 = 外左 + 内右,1 = 内左 + 外右
  const sw = (pair: number) => {
    const rest = -MID[pair] / S; // 还没迈过步:脚在原位
    const v = pair === stepping ? lerp(i === 0 ? rest : -1, 1, smooth(u(w, 0.05, 0.5))) : lerp(i === 0 ? rest : 1, -1, smooth(u(w, 0.2, 0.6))); // 撑地的那对:身子挪过去,脚留在原地
    return MID[pair] + S * v;
  };
  const wob = 10 * (air - 0.4) * (stepping ? 1 : -1);
  return {
    x: lerp(from[0], to[0], n / steps),
    y: lerp(from[1], to[1], n / steps),
    flip,
    pose: 'stand',
    legLen: (1 - 0.3 * pre) * (1 + up * (0.45 + 0.07 * air - 0.08 * sink - 0.1 * gk)),
    legLift: [0, 1, 2, 3].map((j) => (j % 2 === stepping ? air * (j >= 2 ? 14 : 8) * up : 0)),
    legSwing: [0, 1, 2, 3].map((j) => sw(j % 2) * up),
    squash: 1 - 0.06 * pre - 0.04 * gk,
    lean: up * (3 - 5 * gk),
    leanFeet: true,
    turn: up * lerp(0.75, -0.85, gk),
    aL: 12 + up * (50 + wob),
    aR: 12 + up * (50 - wob),
    look: [up * lerp(3, -4, gk), 0],
    face: up > 0.3 ? { eyes: gk > 0.5 ? 'wide' : undefined, brows: 'worry' } : undefined,
  };
}

// ───────── 2 倒退着走 ─────────
export type BackpedalOpt = { at: number; until: number; from: Vec; to: Vec; stride?: number };
/**
 * 倒退着走:at → until 从 from 退到 to,脸一直侧向退的反方向(盯着吓到他的东西)。
 * 先吓得一蹦、身子往后一仰 → 一只手掌挡在身前,脚一步一步往后倒(起步快、越退越慢)→ 停下时多仰一下再回正、脸转回来。
 */
export function backpedal(f: number, o: BackpedalOpt): Act {
  const { at, until, from, to, stride = 16 } = o;
  const flip = dirOf(from, to) > 0; // 脸朝退的反方向
  if (f < at - 6) return { x: from[0], y: from[1], flip };
  const t = u(f, at, until - at);
  const [p, v] = f < until ? trap(t, 0.12, 0.5) : [1, 0];
  const k = smooth(u(f, at - 6, 5)) * (1 - smooth(u(f, until + 4, 12))); // 往后仰、抬手、侧脸
  const jolt = Math.sin(Math.PI * u(f, at - 6, 7)); // 吓一蹦
  const w = f - until;
  const stop = w >= 0 ? Math.exp(-0.2 * w) * Math.sin(0.5 * w) : 0; // 停下:身子还在往后冲
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]) * p;
  return {
    x: lerp(from[0], to[0], p),
    y: lerp(from[1], to[1], p),
    flip,
    dy: -7 * jolt,
    pose: v > 0 ? 'walk' : 'stand',
    phase: v > 0 ? -(d / stride) * Math.PI : f * 0.3,
    lean: -4 * k - 2 * v - 5 * stop,
    leanFeet: true,
    squash: 1 + 0.07 * jolt - 0.04 * k,
    turn: 0.85 * k,
    aL: 12,
    aR: 12,
    frontR: { to: [66, -54 + 2 * Math.sin(f * 0.9)], k, hand: [9, 22] },
    look: [3 * k, 0],
    face: k > 0.4 ? { eyes: 'wide', brows: 'worry' } : undefined,
    lift: 7 * jolt,
  };
}

// ───────── 3 滑步急停 ─────────
export type SkidOpt = { at: number; brakeAt: number; stop: number; from: Vec; to: Vec };
const skidRun = (o: SkidOpt) => {
  const tr = o.brakeAt - o.at;
  const a = Math.min(6, tr / 2);
  const tl = o.stop - o.brakeAt;
  const dist = Math.abs(o.to[0] - o.from[0]);
  return { tr, a, tl, v: dist / (tr - a / 2 + tl / 2) };
};
/** 滑步急停这一刻脚底的 x(冒烟跟着它) */
export const skidX = (f: number, o: SkidOpt) => {
  const { tr, a, tl, v } = skidRun(o);
  const dir = dirOf(o.from, o.to);
  const t = Math.max(0, f - o.at);
  if (f >= o.stop) return o.to[0];
  if (t < a) return o.from[0] + (dir * v * t * t) / (2 * a);
  if (t < tr) return o.from[0] + dir * v * (t - a / 2);
  const g = f - o.brakeAt;
  return o.from[0] + dir * v * (tr - a / 2 + g - (g * g) / (2 * tl));
};
/** 滑步急停:at 起跑,brakeAt 帧刹车(脚钉住、身子猛往后仰、手乱划),一路滑到 stop 帧停在 to,再往前一栽晃回来 */
export function skid(f: number, o: SkidOpt): Act {
  const { at, brakeAt, stop, from, to } = o;
  const flip = dirOf(from, to) < 0;
  const x = skidX(f, o);
  if (f < at) return { x, y: from[1], flip };
  if (f < brakeAt) {
    return { x, y: from[1], flip, pose: 'run', phase: (Math.abs(x - from[0]) / 34) * Math.PI, lean: 4 * u(f, at, 5), turn: 0.8 * u(f, at, 3), look: [4, 0], face: { brows: 'firm' } };
  }
  const w = f - stop;
  if (w > 40) return { x, y: to[1], flip };
  if (f < stop) {
    const speed = 1 - (f - brakeAt) / (stop - brakeAt);
    const k = u(f, brakeAt, 3) * (0.35 + 0.65 * speed);
    return onGround({
      x,
      y: to[1],
      flip,
      lean: -24 * k,
      turn: 0.5, // 侧脸收到一半:两只乱划的手都看得见
      squash: 1 - 0.18 * k,
      aL: 12 + 100 * u(f, brakeAt, 3) + 22 * Math.sin(f * 1.9) * speed,
      aR: 12 + 100 * u(f, brakeAt, 3) - 22 * Math.sin(f * 1.9) * speed,
      look: [4, 2],
      face: { eyes: speed > 0.25 ? 'squeeze' : 'wide', brows: 'worry' },
    });
  }
  // 停住:惯性把身子往前一栽,再晃回来
  const arm = 12 + 100 * (1 - smooth(u(f, stop + 4, 12)));
  return onGround({ x, y: to[1], flip, lean: -8.4 * Math.exp(-0.5 * w) + 11 * Math.exp(-0.16 * w) * Math.sin(0.5 * w), squash: 1 - 0.063 * Math.exp(-0.3 * w), turn: 0.5 * (1 - smooth(u(w, 8, 14))), aL: arm, aR: arm, face: w < 10 ? { eyes: 'wide' } : undefined });
}

// ───────── 4 翻跟头 ─────────
export type SomersaultOpt = { at: number; from: Vec; to: Vec; air?: number; h?: number; turns?: number };
export const somersaultLand = (o: SomersaultOpt) => o.at + (o.air ?? 18);
/** 翻跟头:at 帧起跳,从 from 往前翻 turns 圈(默认一圈)落在 to。下蹲预备 → 蹬直 → 空中抱成一团转 → 打开落地压扁 → 举手站稳 */
export function somersault(f: number, o: SomersaultOpt): Act {
  const { at, from, to, air = 18, turns = 1 } = o;
  const flip = dirOf(from, to) < 0;
  const h = o.h ?? 70 + Math.abs(to[0] - from[0]) * 0.2;
  const crouch = 7;
  if (f < at - crouch) return { x: from[0], y: from[1], flip };
  if (f < at) {
    const c = Math.sin(u(f, at - crouch, crouch) * Math.PI * 0.5);
    return onGround({ x: from[0], y: from[1], flip, squash: 1 - 0.26 * c, lean: -7 * c, turn: 0.5 * c, aL: 12 - 12 * c, aR: 12 - 12 * c, look: [3, -2 * c], face: { brows: 'firm' } });
  }
  const land = at + air;
  if (f < land) {
    const v = (f - at) / air;
    const [x, y] = arcPoint(from, to, v, h);
    const tuck = Math.sin(Math.PI * clamp01((v - 0.12) / 0.76)); // 中段抱成一团,转得最快
    const open = (1 - smooth(u(v, 0, 0.2))) * 0.18 + smooth(u(v, 0.82, 0.18)) * 0.1; // 起跳、落地前伸直
    return {
      x,
      y,
      flip,
      pose: 'jump',
      lean: 360 * turns * smooth(u(v, 0.06, 0.84)),
      turn: 0.5,
      squash: 1 + open - 0.14 * tuck,
      aL: 12 + 140 * (1 - tuck),
      aR: 12 + 140 * (1 - tuck),
      face: { eyes: tuck > 0.5 ? 'squeeze' : undefined, brows: 'firm' },
      lift: h * 4 * v * (1 - v),
    };
  }
  const w = (f - land) / 30;
  if (w > 1.2) return { x: to[0], y: to[1], flip };
  const arm = lerp(150, 12, smooth(u(f, land + 12, 9)));
  return onGround({ x: to[0], y: to[1], flip, squash: 1 - 0.3 * Math.exp(-7 * w) * Math.cos(15 * w), lean: 6 * settle(w, 1, 11, 6), turn: 0.5 * (1 - smooth(u(w, 0.2, 0.4))), aL: arm, aR: arm, face: { eyes: w > 0.12 && w < 0.7 ? 'happy' : undefined } });
}

// ───────── 5 连跳 ─────────
export type HopChainOpt = { at: number; pts: Vec[]; air?: number; rest?: number; h?: number };
/** 每一次落地的帧(给落点压一下、扬尘用) */
export const hopChainLands = (o: HopChainOpt) => o.pts.slice(1).map((_, i) => o.at + (i + 1) * (o.air ?? 11) + i * (o.rest ?? 4));
/** 连跳:at 帧第一次起跳,沿 pts 这串落点一级一级跳过去;每跳滞空 air 帧,落地蹲 rest 帧借力再起。最后一跳落稳才回弹停住 */
export function hopChain(f: number, o: HopChainOpt): Act {
  const { at, pts, air = 11, rest = 4 } = o;
  const n = pts.length - 1;
  const first = pts[0];
  const last = pts[n];
  if (n < 1 || f < at - 6) return { x: first[0], y: first[1] };
  if (f < at) {
    const c = Math.sin(u(f, at - 6, 6) * Math.PI * 0.5);
    const dir = Math.sign(pts[1][0] - first[0]);
    return { x: first[0], y: first[1], squash: 1 - 0.22 * c, lean: -dir * 5 * c, turn: dir * 0.5 * c, aL: 12 - 12 * c, aR: 12 - 12 * c, look: [dir * 2, -2 * c] };
  }
  const T = air + rest;
  const i = Math.min(n - 1, Math.floor((f - at) / T));
  const a = pts[i];
  const b = pts[i + 1];
  const dir = Math.sign(b[0] - a[0]);
  const w = f - at - i * T;
  if (w < air) {
    const v = w / air;
    const h = o.h ?? 30 + Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25 + Math.max(0, a[1] - b[1]) * 0.5;
    const [x, y] = arcPoint(a, b, v, h);
    return {
      x,
      y,
      pose: 'jump',
      squash: 1 + 0.16 * Math.abs(1 - 2 * v),
      lean: dir * 8 * Math.sin(Math.PI * v),
      turn: dir * 0.5,
      aL: 12 + 130 * Math.sin(Math.PI * Math.min(1, v * 1.4)),
      aR: 12 + 130 * Math.sin(Math.PI * Math.min(1, v * 1.4)),
      look: [dir * 3, v < 0.5 ? -3 : 3],
      lift: Math.max(0, (v < 0.5 ? a[1] : b[1]) - y),
    };
  }
  if (i < n - 1) {
    // 落在中间一级:压下去马上蹬起来,不停
    const c = Math.sin(Math.PI * ((w - air + 0.5) / rest));
    return { x: b[0], y: b[1], squash: 1 - 0.26 * c, lean: -Math.sign(pts[i + 2][0] - b[0]) * 3 * c, turn: Math.sign(pts[i + 2][0] - b[0]) * 0.5, aL: 12, aR: 12, look: [Math.sign(pts[i + 2][0] - b[0]) * 3, -2] };
  }
  const s = (w - air) / 30;
  if (s > 0.9) return { x: last[0], y: last[1] };
  return { x: last[0], y: last[1], squash: 1 - 0.28 * Math.exp(-7 * s) * Math.cos(16 * s), lean: -dir * 4 * settle(s, 1, 12, 7), turn: dir * 0.5 * (1 - smooth(u(s, 0.2, 0.4))) };
}

// ───────── 6 匍匐 ─────────
export type CrawlOpt = { at: number; until: number; from: Vec; to: Vec; beat?: number; s?: number };
/**
 * 匍匐:at 帧趴下,贴着地从 from 爬到 to,until 帧撑起来。脸侧向前进方向,一下一下爬(beat 帧一下):
 * 手抬起来往前够、按在地上 → 一把把身子拉过去(手钉在地上不滑),后腿同时往后一蹬(两条后腿轮流)→ 腿收回来,再够下一把。
 * s = 他的大小(用来把手钉在地上,不给按 1 算)。
 */
export function crawl(f: number, o: CrawlOpt): Act {
  const { at, until, from, to, beat = 10, s = 1 } = o;
  const flip = dirOf(from, to) < 0;
  if (f < at - 4) return { x: from[0], y: from[1], flip };
  const start = at + 6;
  const pulls = Math.max(1, Math.floor((until - start) / beat));
  const pullOf = (w: number) => 1 - (1 - u(w, 0.45, 0.5)) ** 2.2; // 拉:一把过去,越拉越慢
  let n = 0;
  for (let k = 0; k < pulls; k++) n += pullOf((f - start - k * beat) / beat);
  const p = n / pulls;
  const pre = f < at ? Math.sin(Math.PI * 0.5 * u(f, at - 4, 4)) : 0; // 预备:先往上一提
  const up = u(f, until, 9);
  const down = f < until ? quadIn(u(f, at, 5)) + 0.12 * Math.exp(-0.5 * Math.max(0, f - at - 5)) * (f >= at + 5 ? 1 : 0) : 1 - smooth(up) - 0.12 * Math.sin(Math.PI * up);
  const going = f >= start && f < start + pulls * beat;
  const i = going ? Math.floor((f - start) / beat) : f < start ? 0 : pulls;
  const w = going ? ((f - start) % beat) / beat : 0;
  const reach = going ? smooth(u(w, 0, 0.42)) : 0; // 手抬起来往前够
  const pull = going ? pullOf(w) : 0;
  const stretch = reach * (1 - pull); // 够出去时身子抻长,拉回来缩回去
  const sq = (1 + 0.06 * pre) * (1 - 0.24 * down) * (1 - 0.08 * stretch);
  // 手:在地上的位置按「他自己的单位、没压扁」算,再除掉趴下时横向撑开的倍数
  const stepLocal = Math.min(36, Math.abs(to[0] - from[0]) / pulls / s);
  const wide = (down > 0.5 ? 1.06 : 1) / Math.sqrt(sq);
  const tall = (down > 0.5 ? 0.9 : 1) * sq;
  const hx = (50 + stepLocal * (reach - pull)) / wide;
  const hy = -(5 + 18 * Math.sin(Math.PI * reach) * (pull > 0 ? 0 : 1)) / tall;
  // 腿:拉的时候往后蹬,下一把够的时候收回来;两条后腿轮流当主力
  const kick = going ? (w < 0.45 ? (i > 0 ? 1 - reach : 0) : pull) : f < start ? 0 : 1 - smooth(u(f, start + pulls * beat, 4));
  const main = (w < 0.45 ? i + 1 : i) % 2; // 这一下哪条后腿蹬得远
  const kA = kick * (main === 0 ? 1 : 0.3);
  const kB = kick * (main === 1 ? 1 : 0.3);
  const flat = clamp01(down);
  return {
    x: lerp(from[0], to[0], p),
    y: lerp(from[1], to[1], p),
    flip,
    pose: down > 0.5 ? 'lie' : 'stand',
    phase: f * 0.3,
    squash: sq,
    lean: (-3 * stretch + 2 * Math.sin(Math.PI * pull)) * flat,
    leanFeet: true,
    turn: 0.75 * flat,
    legLen: lerp(1, 2, flat),
    legSwing: [2 - 18 * kA, 2 - 18 * kB, 2 - 5 * kB, 2 - 5 * kA].map((v) => v * flat),
    aL: 12,
    aR: 12,
    frontR: { to: [hx, hy], k: smooth(u(down, 0.45, 0.45)), hand: [16, 10] },
    look: [3 * flat, 0],
    face: down > 0.5 ? { brows: 'firm' } : undefined,
  };
}

// ───────── 7 踩滑 ─────────
export type SlipOpt = { at: number; until?: number; dir?: 1 | -1 };
/** 后背着地的帧 */
export const slipHit = (o: SlipOpt) => o.at + 10;
/** 踩滑:at 帧脚往 dir 方向一溜,人往后翻、腾空、四脚朝天砸在地上蹬腿;until 帧(默认 at + 44)晃一下翻回来站稳。叠在站着或走着的位置上用,不改 x / y */
export function slip(f: number, o: SlipOpt): Act | null {
  const { at, dir = 1 } = o;
  const until = o.until ?? at + 44;
  const hit = slipHit(o);
  if (f < at || f > until + 30) return null;
  const OUT = 18; // 脚溜出去多远
  if (f < hit) {
    const t = (f - at) / 10;
    const ang = t < 0.3 ? 30 * Math.sin((Math.PI / 2) * (t / 0.3)) : lerp(30, 180, quadIn((t - 0.3) / 0.7));
    return {
      dx: dir * OUT * expoOut(t * 1.4),
      dy: groundFix(ang) - 26 * Math.sin(Math.PI * t),
      lean: -dir * ang,
      pose: 'jump',
      aL: 12 + 140 * u(t, 0, 0.25) - 104 * u(t, 0.6, 0.4), // 快着地时手摊开,不然会戳在地上把人垫起来
      aR: 12 + 140 * u(t, 0, 0.25) - 104 * u(t, 0.6, 0.4),
      face: { eyes: 'wide', brows: 'up' },
      lift: 26 * Math.sin(Math.PI * t),
    };
  }
  if (f < until) {
    const g = f - hit;
    const rock = 14 * Math.sin(Math.PI * u(f, until - 7, 7)); // 起身前先往反方向晃一下
    const ang = 180 + 7 * Math.exp(-0.25 * g) * Math.cos(0.7 * g) + rock;
    const sq = 1 - 0.22 * Math.exp(-0.35 * g) * Math.cos(0.9 * g);
    return {
      dx: dir * OUT,
      dy: groundFix(ang, sq),
      lean: -dir * ang,
      squash: sq,
      pose: 'walk', // 脚朝天乱蹬,越蹬越慢
      phase: 26 * (1 - Math.exp(-0.07 * g)),
      aL: 48 + 10 * Math.sin(g * 0.9) * Math.exp(-0.1 * g),
      aR: 48 - 10 * Math.sin(g * 0.9) * Math.exp(-0.1 * g),
      face: { eyes: g < 5 ? 'squeeze' : 'x' },
    };
  }
  const r = (f - until) / 12;
  if (r < 1) {
    const ang = 180 * (1 - smooth(r));
    return { dx: dir * OUT * (1 - smooth(r)), dy: groundFix(ang) - 20 * Math.sin(Math.PI * r), lean: -dir * ang, pose: 'jump', aL: 48, aR: 48, face: { eyes: 'squeeze' }, lift: 20 * Math.sin(Math.PI * r) };
  }
  const w = f - until - 12;
  return { squash: 1 - 0.2 * Math.exp(-0.3 * w) * Math.cos(0.7 * w), lean: -dir * 5 * Math.exp(-0.25 * w) * Math.cos(0.5 * w), aL: lerp(48, 12, u(w, 0, 6)), aR: lerp(48, 12, u(w, 0, 6)), face: w < 12 ? { brows: 'worry' } : undefined };
}

// ───────── 8 原地转圈 ─────────
export type SpinOpt = { at: number; turns?: number; dur?: number; dir?: 1 | -1; dizzy?: number };
const spinAt = (f: number, { at, turns = 3, dur = 36 }: SpinOpt) => {
  const [p, v] = trap(u(f, at, dur), 0.22, 0.4);
  return { th: 2 * Math.PI * turns * p, v };
};
/** 转完停下的帧(头上转星星从这帧起) */
export const spinEnd = (o: SpinOpt) => o.at + (o.dur ?? 36);
/**
 * 转圈时身子横着压多窄、是不是背对镜头。
 * 用法:<g transform={`translate(${x} 0) scale(${turn} 1) translate(${-x} 0)`}><PixelKe … back={back} /></g>
 */
export const spinTurn = (f: number, o: SpinOpt) => {
  const c = Math.cos(spinAt(f, o).th);
  return { turn: Math.max(0.12, Math.abs(c)), back: c < 0 };
};
/** 原地转圈:at 帧起 dur 帧里转 turns 圈(先往反方向一拧 → 越转越快手甩开 → 慢下来),停下后晕 dizzy 帧:眼睛打转、身子晃、脚下踉跄。横向压窄配 spinTurn */
export function spin(f: number, o: SpinOpt): Act | null {
  const { at, dur = 36, dir = 1, dizzy = 40 } = o;
  if (f < at - 6 || f > at + dur + dizzy) return null;
  if (f < at) {
    const c = Math.sin(u(f, at - 6, 6) * Math.PI * 0.5);
    return { squash: 1 - 0.12 * c, lean: -dir * 5 * c, look: [-dir * 4 * c, 0], aL: 12 + (dir > 0 ? 50 * c : 0), aR: 12 + (dir < 0 ? 50 * c : 0) };
  }
  const { th, v } = spinAt(f, o);
  if (f < at + dur) {
    return { squash: 1 + 0.07 * v, aL: 12 + 80 * v, aR: 12 + 80 * v, look: [dir * 5 * Math.sin(th), 0], dy: -3 * v, face: { eyes: v > 0.7 ? 'happy' : undefined } };
  }
  const w = f - at - dur;
  const k = Math.exp(-0.07 * w) * (1 - smooth(u(w, dizzy - 8, 8)));
  return {
    lean: dir * 10 * k * Math.sin(0.42 * w + 0.5),
    dx: dir * 7 * k * Math.sin(0.42 * w - 0.6), // 脚比身子晚一拍
    squash: 1 - 0.04 * k,
    aL: 12 + 55 * k,
    aR: 12 + 55 * k,
    face: w < dizzy - 8 ? { eyes: 'spiral' } : undefined,
  };
}

// ───────── 9 冲刺 ─────────
export type SprintOpt = { at: number; from: Vec; to: Vec; dur: number; wind?: number };
/** 冲刺:at 帧蹬出去,dur 帧从 from 冲到 to。先往后一坐、脚下原地刨(wind 帧)→ 压低身子抻长了猛冲 → 到头往前一栽晃回来。残影配 KeTrail */
export function sprint(f: number, o: SprintOpt): Act {
  const { at, from, to, dur, wind = 8 } = o;
  const flip = dirOf(from, to) < 0;
  const sgn = flip ? -1 : 1;
  if (f < at - wind) return { x: from[0], y: from[1], flip };
  if (f < at) {
    const k = smooth(u(f, at - wind, wind * 0.7));
    return onGround({ x: from[0], y: from[1], flip, dx: -sgn * 12 * k, lean: -14 * k, squash: 1 - 0.2 * k, turn: 0.8 * k, pose: 'walk', phase: f * 2.3, look: [4, 0], face: { brows: 'firm' } });
  }
  const end = at + dur;
  const [p, v] = trap(u(f, at, dur), 0.16, 0.2);
  const x = lerp(from[0], to[0], p);
  const y = lerp(from[1], to[1], p);
  if (f < end) {
    return onGround({
      x,
      y,
      flip,
      dx: -sgn * 12 * (1 - u(f, at, 3)),
      pose: 'run',
      phase: ((Math.abs(to[0] - from[0]) * p) / 40) * Math.PI,
      lean: 7 * v - 22 * (1 - u(f, at, 2)),
      squash: 1 - 0.2 * v,
      turn: 0.8,
      aL: 12,
      aR: 12,
      look: [5, 0],
      face: { eyes: 'dot', brows: 'firm' },
    }, 8);
  }
  const w = f - end;
  if (w > 36) return { x: to[0], y: to[1], flip };
  return onGround({ x: to[0], y: to[1], flip, lean: 12 * Math.exp(-0.18 * w) * Math.cos(0.45 * w), squash: 1 - 0.12 * Math.exp(-0.3 * w) * Math.cos(0.6 * w), turn: 0.8 * (1 - smooth(u(w, 10, 14))) });
}

// ───────── 10 飞扑 ─────────
export type DiveOpt = { at: number; from: Vec; to: Vec; air?: number; slide?: number; until?: number; h?: number };
/** 肚皮拍地的帧 */
export const diveLand = (o: DiveOpt) => o.at + (o.air ?? 10);
/** 飞扑这一刻的 x(趴着滑的那段冒烟跟着它) */
export const diveX = (f: number, o: DiveOpt) => {
  const { at, from, to, air = 10, slide = 14 } = o;
  const v = (to[0] - from[0]) / (air + slide / 2);
  const t = clamp01((f - at) / air) * air;
  const g = clamp01((f - at - air) / slide) * slide;
  return from[0] + v * (t + g - (g * g) / (2 * slide));
};
/** 飞扑:at 帧蹬出去,滞空 air 帧扑向 to,肚皮拍地后趴着滑 slide 帧停在 to;给了 until 就在那帧撑起来,不给就一直趴着 */
export function dive(f: number, o: DiveOpt): Act {
  const { at, from, to, air = 10, slide = 14, until = Infinity, h = 34 } = o;
  const flip = dirOf(from, to) < 0;
  if (f < at - 6) return { x: from[0], y: from[1], flip };
  const x = diveX(f, o);
  if (f < at) {
    const c = Math.sin(u(f, at - 6, 6) * Math.PI * 0.5);
    return onGround({ x, y: from[1], flip, squash: 1 - 0.24 * c, lean: -10 * c, turn: 0.5 * c, aL: 12 - 12 * c, aR: 12 - 12 * c, look: [4, -1], face: { brows: 'firm' } });
  }
  const land = at + air;
  if (f < land) {
    const v = (f - at) / air;
    const y = lerp(from[1], to[1], v) - h * 4 * v * (1 - v);
    return {
      x,
      y,
      flip,
      pose: 'jump',
      squash: 1 - 0.36 * smooth(v), // 越飞越扁平,横着抻开
      lean: 24 * Math.sin(Math.PI * Math.min(1, v * 1.3)) + 6 * v,
      turn: 0.5,
      aL: 12 + 150 * expoOut(v * 1.6),
      aR: 12 + 150 * expoOut(v * 1.6),
      look: [5, 2 * v],
      face: { eyes: 'wide', brows: 'firm' },
      lift: h * 4 * v * (1 - v),
    };
  }
  const g = f - land;
  const up = u(f, until, 10);
  const flat = 0.54 - 0.12 * Math.exp(-g / 2.5) * Math.cos(g * 1.1);
  const sq = lerp(flat, 1, smooth(up)) + 0.08 * Math.sin(Math.PI * up);
  const arm = lerp(lerp(160, 96, smooth(u(g, slide, 10))), 12, smooth(up));
  return { x, y: to[1], flip, pose: up > 0.5 ? 'stand' : 'lie', squash: sq, lean: 6 * Math.exp(-0.3 * g), turn: 0.5 * (1 - smooth(up)), aL: arm, aR: arm, face: up > 0.6 ? undefined : { eyes: g < slide ? 'squeeze' : 'line' } };
}

// ───────── 11 撞墙 ─────────
export type WallBounceOpt = { at: number; hit: number; from: Vec; to: Vec; back?: number };
/** 撞墙:at 帧起跑,越跑越快,hit 帧在 to(贴着墙站的位置)拍在墙上压成一条;弹回去 back 远(默认 70),落地后眼冒金星晃几下才站稳 */
export function wallBounce(f: number, o: WallBounceOpt): Act {
  const { at, hit, from, to, back = 70 } = o;
  const dir = dirOf(from, to);
  const flip = dir < 0;
  if (f < at) return { x: from[0], y: from[1], flip };
  if (f < hit) {
    const p = u(f, at, hit - at) ** 1.7;
    return { x: lerp(from[0], to[0], p), y: lerp(from[1], to[1], p), flip, pose: 'run', phase: ((Math.abs(to[0] - from[0]) * p) / 34) * Math.PI, lean: 5 * p, turn: 0.8 * u(f, at, 3), look: [4, 0], face: { eyes: 'happy' } };
  }
  const stick = 3; // 贴在墙上的帧数
  const air = 9;
  const end: Vec = [to[0] - dir * back, to[1]];
  if (f < hit + stick) {
    const sq = 1 + 0.22 * (1 - (f - hit) / (stick + 1));
    // 压窄时贴墙那一侧不动
    return { x: to[0], y: to[1], flip, dx: dir * 44 * (1 - 1 / Math.sqrt(sq)), squash: sq, lean: 5, turn: 0.5, aL: 150, aR: 150, face: { eyes: 'squeeze' } };
  }
  if (f < hit + stick + air) {
    const r = (f - hit - stick) / air;
    const lift = 20 * 4 * r * (1 - r);
    return { x: lerp(to[0], end[0], 1 - (1 - r) ** 1.6), y: to[1] - lift, flip, pose: 'jump', lean: -20 * Math.sin(Math.PI * Math.min(1, r * 1.5) * 0.5) + 10 * r, squash: 1 - 0.06 * r, turn: 0.5 * (1 - r), aL: 150 - 40 * r, aR: 150 - 40 * r, face: { eyes: 'x' }, lift };
  }
  const w = f - hit - stick - air;
  if (w > 46) return { x: end[0], y: end[1], flip };
  const k = Math.exp(-0.075 * w) * (1 - smooth(u(w, 36, 10)));
  return onGround({
    x: end[0],
    y: end[1],
    flip,
    squash: 1 - 0.2 * Math.exp(-0.3 * w) * Math.cos(0.7 * w),
    lean: -10 * k * Math.cos(0.42 * w),
    dx: -dir * 6 * k * Math.sin(0.42 * w),
    aL: 12 + 98 * k,
    aR: 12 + 98 * k,
    face: w < 34 ? { eyes: 'spiral' } : undefined,
  });
}

// ───────── 12 飘落 ─────────
export type FloatDownOpt = { at: number; from: Vec; to: Vec; dur: number; sway?: number; swings?: number; prop?: 'umbrella' | 'none' };
export const floatLand = (o: FloatDownOpt) => o.at + o.dur;
const BROLLY = ['......H......', '....AAAAA....', '..AAAAAAAAA..', '.AAAAAAAAAAA.', 'BBBBBBBBBBBBB', 'B..B..H..B..B', '......H......', '......H......', '......H......'];
/** 像素小伞(飘落时举着):原点 = 握伞的手心,伞柄穿过手往上;k = 0..1 撑开几成 */
export const Brolly: React.FC<{ k?: number; c?: number }> = ({ k = 1, c = 7.5 }) =>
  k <= 0.02 ? null : (
    <g transform={`scale(${0.25 + 0.75 * k} ${k})`}>
      <Bits rows={BROLLY} c={c} fills={{ A: '#6fb1ff', B: '#3f7fd6', H: '#e8ecf8' }} cy={c} />
    </g>
  );
/**
 * 飘落:at 帧从 from(高处)松手,dur 帧飘到 to。一只手举着小伞(prop: 'none' = 不带伞),人吊在伞下左右荡 swings 个来回
 * (幅度 sway,越荡越小),荡到两头慢、过中间快;另一只手张着找平衡,腿垂着、比身子晚一拍跟着晃,脸朝飘过去的方向;
 * 脚尖先点地、腿一弯缓冲,站稳了才收伞放手。
 */
export function floatDown(f: number, o: FloatDownOpt): Act {
  const { at, from, to, dur, sway = 50, swings = 2, prop = 'umbrella' } = o;
  const land = at + dur;
  const brolly = (k: number) => (prop === 'umbrella' ? <Brolly k={k} /> : undefined);
  const HI = prop === 'umbrella' ? 165 : 104; // 举伞的那只手
  if (f < land) {
    const t = u(f, at, dur);
    const ph = 2 * Math.PI * swings * t;
    const amp = (1 - t) ** 0.7;
    // 往下:荡到两头几乎停住,过中间掉得快;快到地面时再慢下来
    const fall = 1 - (1 - clamp01(t + (0.55 * Math.sin(2 * ph)) / (4 * Math.PI * swings))) ** 1.35;
    const y = lerp(from[1], to[1], fall);
    const lag = 8 * amp * Math.sin(ph - 1.1); // 腿比身子晚一拍
    const paddle = (j: number) => 1.6 * Math.sin(f * 0.45 + j * 1.7); // 悬空的脚自己还在小幅蹬
    return {
      x: lerp(from[0], to[0], t) + sway * amp * Math.sin(ph),
      y,
      pose: 'stand',
      phase: 0,
      lean: -13 * amp * Math.sin(ph), // 吊在伞下:人荡到哪边,头就歪向中间
      squash: 1.03,
      legLen: 1.22,
      legSwing: [1.15, 0.9, 0.9, 1.15].map((m, j) => -lag * m + paddle(j)),
      legLift: [0, 1, 2, 3].map((j) => 1.5 + 1.5 * Math.sin(f * 0.45 + j * 1.7 + 1)),
      turn: 0.42 * Math.sqrt(amp) * Math.cos(ph),
      aL: 96 + 26 * amp * Math.sin(ph - 0.7), // 空着的手比身子晚一拍
      aR: HI,
      holdR: brolly(1),
      look: [0, 3],
      face: { eyes: 'happy', blush: 0.5 },
      lift: to[1] - y,
    };
  }
  const w = f - land;
  if (w > 32) return { x: to[0], y: to[1] };
  return {
    x: to[0],
    y: to[1],
    legLen: 1 + 0.22 * Math.exp(-0.3 * w) * Math.cos(0.55 * w), // 脚尖先点地,腿一弯再站直
    squash: 1.03 - 0.03 * u(w, 0, 4) - 0.1 * Math.exp(-0.2 * w) * Math.sin(0.6 * w),
    aL: lerp(96, 12, smooth(u(w, 4, 14))),
    aR: lerp(HI, 12, smooth(u(w, 14, 12))), // 举伞的手最后才放下
    holdR: brolly(1 - smooth(u(w, 8, 7))),
    face: w < 18 ? { eyes: 'happy', blush: 0.5 } : undefined,
  };
}

// ───────── 13 爬上去 ─────────
export type ClimbOpt = { at: number; from: Vec; to: Vec; s?: number };
/** 上了台面、站直的帧 */
export const climbTop = (o: ClimbOpt) => o.at + 40;
/**
 * 爬上去:from = 贴着台子侧面站的位置(身子侧边正好挨着台子),to = 台面上站的位置(台面要比他举起手高)。
 * 脸侧向台子。at 帧起跳 → 一只手扒住台沿吊着、腿垂着荡 → 往下一沉、使劲拉到身子过台沿,靠台子那条腿先踩上台角 →
 * 身子往前一趴挪上台面 → 站直。扒台沿的手全程钉在台沿同一个点上。前后约 at − 5 到 at + 60。
 * s = 他的大小(挪上台面那几帧用来钉手,不给按 1 算)。
 */
export function climb(f: number, o: ClimbOpt): Act {
  const { at, from, to } = o;
  const dir = dirOf(from, to);
  const s = o.s ?? 1;
  const HANG = 66; // 吊着时脚比台面低多少(他自己的单位)
  const CHEST = 14; // 拉上去以后:身子底边刚过台面
  const TILT = 9; // 上台面时身子往后仰几度
  const wall = from[1] - to[1];
  const T = 0.85 * dir; // 脸侧向台子
  /** 四条腿的数按「靠台子那条排最后」写,台子在左边就倒过来 */
  const L = (v: number[]) => (dir > 0 ? v : [v[3], v[2], v[1], v[0]]);
  /** 扒在台沿上的那只手:台沿上的同一个点,身子怎么动它都不动(dy = 脚比台面低多少,dx = 身子往台子那边挪了多少) */
  const grip = (dy: number, k: number, dx = 0, up = 0, lean = 0): Act => {
    // 身子歪了(绕身子中心转 lean 度)手也会跟着转,这里先反着转回去,手才留在台沿上
    const a = (-lean * Math.PI) / 180;
    const tx = dir * (58 - dx);
    const ty = -dy - 8 - up + 44;
    const h: FrontHand = { to: [tx * Math.cos(a) - ty * Math.sin(a), tx * Math.sin(a) + ty * Math.cos(a) - 44], k };
    return dir > 0 ? { frontR: h } : { frontL: h };
  };
  if (f < at - 5) return { x: from[0], y: from[1] };
  if (f < at) {
    // 预备:仰头看台沿,腿一弯
    const c = Math.sin(u(f, at - 5, 5) * Math.PI * 0.5);
    return { x: from[0], y: from[1], legLen: 1 - 0.5 * c, squash: 1 - 0.1 * c, turn: T * c, aL: 12, aR: 12, look: [dir * 2, -4 * c] };
  }
  if (f < at + 6) {
    // 起跳:越往上越慢,到顶手正好搭上台沿
    const t = (f - at) / 6;
    const e = Math.sin((Math.PI / 2) * t);
    return {
      x: from[0],
      y: lerp(from[1], to[1], e),
      dy: HANG * e,
      pose: 'stand',
      phase: 0,
      squash: 1 + 0.16 * (1 - t) ** 2,
      legLen: lerp(0.5, 1.15, smooth(u(t, 0, 0.5))),
      turn: T,
      aL: 12,
      aR: 12,
      ...grip(HANG, smooth(u(t, 0.1, 0.8)), 0, 16 * (1 - e)),
      look: [dir * 2, -4],
      lift: Math.max(0, wall * e - HANG * e),
    };
  }
  if (f < at + 27) {
    // 吊住晃两下 → 往下一沉 → 使劲拉到身子过台沿,靠台子那条腿抬起来踩上台角
    const g = f - at - 6;
    const sag = 4 * (1 - Math.exp(-0.5 * g));
    const dip = 5 * Math.sin(Math.PI * u(f, at + 12, 5)); // 发力前往下一沉
    const e = smooth(u(f, at + 16, 9));
    const hook = smooth(u(f, at + 21, 5));
    const tilt = TILT * hook; // 腿踩上台角时身子往后一仰(前胸先上,屁股还挂在外面)
    const dy = lerp(HANG + sag, CHEST, e) + dip * (1 - e) + 44 * Math.sin((tilt * Math.PI) / 180);
    const strain = Math.sin(Math.PI * e);
    const shake = (rand(Math.floor(f / 2) * 1.7) - 0.5) * 2 * strain;
    const sw = 8 * Math.exp(-0.18 * g) * Math.sin(0.8 * g) * (1 - e); // 腿垂着荡
    return {
      x: from[0],
      y: to[1],
      dx: dir * shake,
      dy,
      lean: -dir * tilt,
      pose: 'stand',
      phase: 0,
      legLen: lerp(1.15, 1, e),
      legSwing: L([sw * 1.2, sw, sw * 0.9, sw * 0.8 * (1 - hook) + 12 * hook]).map((v) => v * dir),
      legLift: L([0, 0, 0, CHEST * hook]),
      turn: T,
      aL: 12,
      aR: 12,
      ...grip(dy, 1, shake, 0, -dir * tilt),
      look: [dir * 2, -4 * (1 - e)],
      face: { eyes: strain > 0.3 ? 'squeeze' : undefined, brows: 'firm' },
      lift: Math.max(0, wall - dy),
    };
  }
  const top = climbTop(o);
  if (f < top) {
    // 撑上去:前胸先上、肚皮贴着台面蹭过去,屁股跟着放平(腿都收着,不刮台角)→ 脚踩在台面上站起来,脸转回来
    const r = (f - at - 27) / (top - at - 27);
    const rise = smooth(u(r, 0.55, 0.45));
    const tilt = TILT * (1 - smooth(u(r, 0.1, 0.45)));
    const dy = CHEST * (1 - rise) + 44 * Math.sin((tilt * Math.PI) / 180);
    const x = lerp(from[0], to[0], smooth(r));
    const moved = Math.abs(x - from[0]) / s;
    const tuck = smooth(u(r, 0, 0.2));
    const foot = Math.max(0, dy); // 脚抬到正好踩在台面上
    const push = Math.sin(Math.PI * u(r, 0.3, 0.7));
    return {
      x,
      y: to[1],
      dy,
      pose: 'stand',
      phase: 0,
      lean: -dir * tilt,
      squash: 1 - 0.06 * Math.sin(Math.PI * r),
      legLift: L([foot * tuck, foot * tuck, foot * tuck, foot]),
      legSwing: L([0, 0, 0, 12 * (1 - smooth(u(r, 0, 0.3)))]).map((v) => v * dir),
      turn: T * (1 - smooth(u(r, 0.5, 0.5))),
      aL: 12 + 40 * push,
      aR: 12 + 40 * push,
      ...grip(dy, 1 - smooth(u(r, 0.05, 0.25)), moved, 0, -dir * tilt),
      look: [dir * 3, 2],
      face: { brows: 'firm' },
      lift: r < 0.3 ? Math.max(0, wall - dy) : 0,
    };
  }
  const w = f - top;
  if (w > 30) return { x: to[0], y: to[1] };
  // 站直:冲过头一点再回落
  return { x: to[0], y: to[1], squash: 1 + 0.09 * Math.exp(-0.25 * w) * Math.sin(0.7 * w), lean: dir * 3 * Math.exp(-0.25 * w) * Math.sin(0.5 * w), leanFeet: true, face: w > 5 && w < 26 ? { eyes: 'happy' } : undefined };
}

// ───────── 14 来回踱步 ─────────
export type PaceOpt = { at: number; a: Vec; b: Vec; laps?: number; leg?: number; pause?: number; stride?: number; mark?: boolean };
export const paceEnd = (o: PaceOpt) => o.at + (o.laps ?? 2) * (o.leg ?? 40) + ((o.laps ?? 2) - 1) * (o.pause ?? 14);
/**
 * 来回踱步:at 帧起在 a、b 之间走 laps 趟(默认 a → b → a),一趟 leg 帧,到头停 pause 帧转身。
 * 走的时候脸侧向前进方向、低着头;到头抬眼想一下 → 眼睛先瞟过去 → 脸从这边扫过正面转到那边(不是一下翻面),脚下倒两步;走完脸转回正面。
 * mark = 头顶冒省略号。不用 flip,方向都写在侧脸里。
 */
export function pace(f: number, o: PaceOpt): Act {
  const { at, a, b, laps = 2, leg = 40, pause = 14, stride = 20, mark = true } = o;
  const TURN = 0.75;
  const d0 = dirOf(a, b);
  if (f < at - 6) return { x: a[0], y: a[1] };
  if (f < at) {
    // 起步前:脸先转向要去的方向,头低下去
    const c = smooth(u(f, at - 6, 6));
    return { x: a[0], y: a[1], flip: false, turn: d0 * TURN * c, look: [0, 4 * c] };
  }
  const end = paceEnd(o);
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const T = leg + pause;
  const i = Math.min(laps - 1, Math.floor((f - at) / T));
  const p0 = i % 2 === 0 ? a : b;
  const p1 = i % 2 === 0 ? b : a;
  const dir = dirOf(p0, p1);
  const w = f - at - i * T;
  const k = Math.min(1, (f - at) / 8, Math.max(0, (end + 10 - f) / 8));
  const above = mark && k > 0 ? <g transform={`translate(0 ${-2 * Math.sin(f * 0.2)})`}><KeMark kind="dots" k={k} c={5} /></g> : undefined;
  if (w < leg) {
    // 走:脸朝前进方向,低着头
    const t = w / leg;
    const p = sineIO(t);
    return { x: lerp(p0[0], p1[0], p), y: lerp(p0[1], p1[1], p), flip: false, pose: 'walk', phase: ((i * dist + dist * p) / stride) * Math.PI, lean: dir * 3 * Math.sin(Math.PI * t), leanFeet: true, squash: 0.97, turn: dir * TURN, look: [dir * 2, 4], above };
  }
  if (f >= end) {
    // 走完:脸转回正面,抬眼
    const c = 1 - smooth(u(f, end, 9));
    return { x: p1[0], y: p1[1], flip: false, turn: dir * TURN * c, look: [0, -4 * k], above: f < end + 10 ? above : undefined };
  }
  // 到头:身子往前一冲停住、抬眼想 → 眼睛先瞟向回去的方向 → 脸从这边扫过正面转到那边(身子一压、脚下倒两步)
  const q = (w - leg) / pause;
  const sweep = smooth(u(q, 0.3, 0.5));
  const eyes = smooth(u(q, 0.18, 0.18));
  const tap = Math.sin(2 * Math.PI * 1.5 * u(q, 0.3, 0.5));
  return {
    x: p1[0],
    y: p1[1],
    flip: false,
    squash: 1 - 0.07 * Math.sin(Math.PI * u(q, 0.3, 0.5)),
    lean: dir * 4 * Math.exp(-7 * q),
    leanFeet: true,
    turn: dir * TURN * (1 - 2 * sweep),
    legLift: [Math.max(0, tap) * 5, Math.max(0, -tap) * 5, Math.max(0, tap) * 5, Math.max(0, -tap) * 5],
    look: [lerp(dir, -dir * 3, eyes) * (1 - sweep * 0.3), lerp(-4, 4, smooth(u(q, 0.6, 0.4)))],
    above,
  };
}

// ───────── 15 跨过去 ─────────
export type LeapOpt = { at: number; from: Vec; over: Vec; to: Vec; run?: number; air?: number; span?: number; h?: number; slide?: number };
const leapPts = (o: LeapOpt) => {
  const dir = dirOf(o.from, o.to);
  const span = o.span ?? 200;
  return { dir, t0: [o.over[0] - (dir * span) / 2, o.from[1]] as Vec, l: [o.over[0] + (dir * span) / 2, o.to[1]] as Vec };
};
export const leapTakeoff = (o: LeapOpt) => o.at + (o.run ?? 14);
export const leapLand = (o: LeapOpt) => leapTakeoff(o) + (o.air ?? 15);
/** 跨过去:at 帧从 from 助跑 run 帧,在障碍前起跳,越过 over(障碍顶上那一点),落在障碍另一边再滑一小步停在 to。span = 起跳点到落点多远;落地深蹲缓冲、张手稳住 */
export function leapOver(f: number, o: LeapOpt): Act {
  const { at, from, over, to, run = 14, air = 15, slide = 8 } = o;
  const { dir, t0, l } = leapPts(o);
  const flip = dir < 0;
  const h = o.h ?? Math.max(0, Math.min(from[1], to[1]) - over[1]) + 28;
  if (f < at) return { x: from[0], y: from[1], flip };
  const off = at + run;
  if (f < off) {
    const p = u(f, at, run) ** 1.5;
    const g = smooth(u(f, off - 3, 3)); // 最后一步踩实、往下一沉
    return { x: lerp(from[0], t0[0], p), y: from[1], flip, pose: 'run', phase: ((Math.abs(t0[0] - from[0]) * p) / 34) * Math.PI, squash: 1 - 0.2 * g, lean: -8 * g, turn: 0.8 * u(f, at, 3), aL: 12, aR: 12, look: [4, -1], face: { brows: 'firm' } };
  }
  const land = off + air;
  if (f < land) {
    const v = (f - off) / air;
    const [x, y] = arcPoint(t0, l, v, h);
    return {
      x,
      y,
      flip,
      pose: 'jump',
      squash: 1 + 0.2 * (1 - v) ** 2 + 0.1 * v * v - 0.06 * Math.sin(Math.PI * v),
      lean: lerp(13, -9, smooth(v)), // 起跳往前扑,下落时脚先伸出去
      turn: 0.5,
      aL: 12 + 140 * expoOut(v * 2),
      aR: 12 + 140 * expoOut(v * 2),
      look: [3, v < 0.5 ? -3 : 4],
      face: { eyes: v > 0.3 && v < 0.7 ? 'wide' : undefined },
      lift: Math.max(0, (v < 0.5 ? from[1] : to[1]) - y),
    };
  }
  const g = f - land;
  if (g > 44) return { x: to[0], y: to[1], flip };
  const arm = g < 4 ? lerp(152, 92, g / 4) : lerp(92, 12, smooth(u(g, 10, 10)));
  return onGround({ x: lerp(l[0], to[0], 1 - (1 - u(g, 0, slide)) ** 2), y: to[1], flip, squash: 1 - 0.32 * Math.exp(-0.24 * g) * Math.cos(0.5 * g), lean: 10 * Math.exp(-0.2 * g) * Math.cos(0.4 * g), turn: 0.5 * (1 - smooth(u(g, 10, 14))), aL: arm, aR: arm, face: g < 5 ? { eyes: 'squeeze' } : undefined });
}

// ───────── 配件(画在同一个 <svg> 里,画面坐标) ─────────
const PUFF = ['.XX.', 'XXXX', 'XXXX', '.XX.'];
/** 脚下冒烟:from → until 之间每 every 帧在 at(g)(那一帧脚底的位置)冒一团像素烟,往上飘 rise 高、变大、变淡 */
export const Smoke: React.FC<{ f: number; from: number; until: number; at: (g: number) => Vec; every?: number; s?: number; color?: string; life?: number; rise?: number }> = ({ f, from, until, at, every = 2, s = 1, color = '#d9dde8', life = 16, rise = 16 }) => {
  if (f < from || f > until + life) return null;
  const puffs: React.ReactNode[] = [];
  for (let g = from; g <= Math.min(f, until); g += every) {
    const t = (f - g) / life;
    if (t > 1) continue;
    const [x, y] = at(g);
    const r = rand(g * 3.7);
    puffs.push(
      <g key={g} opacity={(1 - t) * 0.85} transform={`translate(${x + (r - 0.5) * 18 * s} ${y - (4 + rise * t * (0.6 + r)) * s})`}>
        <Bits rows={PUFF} c={(2.2 + 3.4 * expoOut(t)) * s} fills={{ X: color }} mid />
      </g>,
    );
  }
  return <g>{puffs}</g>;
};

/** 残影:把 pose(g)(= 那一帧 keAct 算出来的他)往前倒 gap、2·gap … 帧各画一个,越早越淡;挪得不够远(min)不画 */
export const KeTrail: React.FC<{ f: number; pose: (g: number) => KeProps; n?: number; gap?: number; alpha?: number; min?: number }> = ({ f, pose, n = 3, gap = 2, alpha = 0.4, min = 14 }) => {
  const now = pose(f);
  return (
    <g>
      {Array.from({ length: n }, (_, j) => {
        const i = n - j;
        const p = pose(f - i * gap);
        if (Math.hypot(p.x - now.x, p.y - now.y) < min * i) return null;
        return <PixelKe key={i} {...p} above={undefined} opacity={alpha * (1 - i / (n + 1))} />;
      })}
    </g>
  );
};

const BANG = ['X..X..X', '.X.X.X.', '..XXX..', 'XXXXXXX', '..XXX..', '.X.X.X.', 'X..X..X'];
/** 撞击星:at 帧在 (x, y) 炸开一朵像素星,变大、变淡 */
export const Bang: React.FC<{ f: number; at: number; x: number; y: number; s?: number; color?: string }> = ({ f, at, x, y, s = 1, color = '#ffe08a' }) => {
  const t = (f - at) / 9;
  if (t < 0 || t > 1) return null;
  return (
    <g opacity={1 - t * t} transform={`translate(${x} ${y})`}>
      <Bits rows={BANG} c={(3 + 5 * expoOut(t)) * s} fills={{ X: color }} mid />
    </g>
  );
};
