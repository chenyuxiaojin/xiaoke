/**
 * 讲解和交流的动作(act.tsx 只加不改,新动作放这里)。用法同 act.tsx:每个函数返回一层 Act(或 null),交给 keAct 合成。
 *   讲解 explain · 摆手说不 sayNo · 嘘 hush · 托腮想 ponder · 鞠躬 bow · 击掌 highFive · 侧耳听 eavesdrop · 喊话 callOut
 *   请看 present · 捂脸 facepalm · 说悄悄话 whisper · 争辩 argue · 注意 pointUp · 等得不耐烦 tapFoot · 左右张望 lookAround
 *   小特效(像素画法):声波 SoundWaves · 拍到的火花 SlapSpark · 伸到身前的手 FrontArm
 * 方向约定同 more.tsx:dir / side 都是小克「本地」方向(+1 = 他没转身时的画面右边);转身(flip)后由调用处换算。
 * 每个动作都是 预备(反方向一点)→ 发力 → 冲过头 → 回落停稳(disney-animation-rule-skill);时间只收帧号,不带任何场景内容。
 *
 * 伸到身前的手(嘘、托腮、抱手这类):这个角色的手只会从身侧往上举,伸不到脸前。所以身侧那一小块留着当「胳膊肘」,
 *   前臂和手照原图的画法补一块同色方块 + 一圈接触阴影(原图 clawd-coffee-hand 里手压在身上时就是这么画的),挂在 holdL / holdR 上,
 *   跟着身子一起压扁、倾斜。眼睛画在手的上面,所以这些手都摆在眼睛下面或旁边,不去盖眼睛。
 *   只有捂脸要盖住眼睛:那只手挂在 above 上(above 画在最上层),它只跟这一层自己的压扁和歪身走——
 *   捂脸时别的层再叠 lean / squash,手会和脸错开一点。
 */
import React from 'react';
import { poses } from '../poses';
import { type Act, clamp01, expoOut, lerp, overshoot, quadIn } from './act';
import { Bits, KE_BODY, KeMark } from './PixelKe';

type Vec = [number, number];
type Dir = 1 | -1;
const u = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1e-6, d));
const sm = (t: number) => t * t * (3 - 2 * t);
const armOf = (side: Dir, v: number): Act => (side > 0 ? { aR: v } : { aL: v });
const holdOf = (side: Dir, node: React.ReactNode): Act => (side > 0 ? { holdR: node } : { holdL: node });

// ───────── 小特效 ─────────
/** 特效定色:声波 / 火花用的暖白;手压在身上的接触阴影(取自原图) */
const FX = '#fff2b8';
const SHADE = '#A85A3A';

const ARCS = [
  ['X.', '.X', '.X', 'X.'],
  ['X..', '.X.', '..X', '..X', '.X.', 'X..'],
  ['X...', '.X..', '..X.', '...X', '...X', '..X.', '.X..', 'X...'],
];
/**
 * 声波:三道由小到大的像素弧,一格一格往外(或往里)传。原点 = 声音出来 / 进去的那一点,dir = 弧朝哪边排。
 * f 帧号;k = 0..1 整体显隐;inward = 往里传(听);c = 一格多大;step = 几帧跳一格
 */
export const SoundWaves: React.FC<{ f: number; dir?: Dir; k?: number; inward?: boolean; c?: number; step?: number; color?: string }> = ({ f, dir = 1, k = 1, inward = false, c = 4, step = 3, color = FX }) => {
  if (k <= 0.02) return null;
  const n = ((Math.floor(f / step) % 5) + 5) % 5;
  let x = 0;
  return (
    <g opacity={Math.min(1, k)}>
      {ARCS.map((rows, i) => {
        const w = rows[0].length * c;
        const cx = dir * (x + w / 2);
        x += w + c * 1.5;
        const slot = inward ? 2 - i : i;
        if (n < slot || n > slot + 2) return null;
        const r = dir > 0 ? rows : rows.map((s) => [...s].reverse().join(''));
        return <g key={i} opacity={n === slot + 2 ? 0.45 : 1}><Bits rows={r} c={c} fills={{ X: color }} cx={cx} mid /></g>;
      })}
    </g>
  );
};

/** 拍到的火花:at 帧在原点炸开一圈像素小方块,往外飞、变小(击掌、捂脸那一下) */
export const SlapSpark: React.FC<{ f: number; at: number; r?: number; c?: number; color?: string }> = ({ f, at, r = 26, c = 5, color = FX }) => {
  const t = (f - at) / 7;
  if (t < 0 || t > 1) return null;
  const e = expoOut(t);
  return (
    <g>
      {Array.from({ length: 6 }, (_, i) => {
        const a = ((i * 60 + 30) * Math.PI) / 180;
        const d = r * (0.4 + 0.6 * e);
        const s = c * (1.15 - 0.9 * t);
        return <rect key={i} x={Math.cos(a) * d - s / 2} y={Math.sin(a) * d - s / 2} width={s} height={s} fill={color} />;
      })}
    </g>
  );
};

/** 手端(holdL / holdR 的原点)在身子坐标里的位置:和 PixelKe 摆手的算法一致(身子 11×7 格、手 2×2 格,一格 8) */
const tipOf = (side: Dir, ang: number): Vec => {
  const r = clamp01((ang - 12) / 150);
  const up = (r * Math.PI) / 2;
  const len = 16 + 8 * Math.sin(up) - 4.8;
  return [side * (43 - 7 * r + len * Math.cos(up)), -40 - 24 * r - len * Math.sin(up)];
};
/** 前臂多粗(比手细一圈,看得出哪块是手) */
const FORE = 11;
/** 前臂 + 手两块形状,身子坐标(原点 = 脚底中心)。先画一圈只留在身子范围里的接触阴影(下边厚一点),再画本色:胳膊和手连成一整块,外面一圈深色边 */
const armShapes = (elbow: Vec, wrist: Vec, handAt: Vec, hand: Vec, finger?: Vec) => {
  const len = Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1]);
  const rot = (Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) * 180) / Math.PI;
  const shapes = (g: number, fill: string) => (
    <g fill={fill}>
      <rect x={-g} y={-FORE / 2 - g} width={len + 2 * g} height={FORE + 2 * g} transform={`translate(${elbow[0]} ${elbow[1]}) rotate(${rot})`} />
      <rect x={handAt[0] - hand[0] / 2 - g} y={handAt[1] - hand[1] / 2 - g} width={hand[0] + 2 * g} height={hand[1] + 2 * g} />
      {finger ? <rect x={handAt[0] - finger[0] / 2 - g} y={handAt[1] - hand[1] / 2 - finger[1] - g + 1} width={finger[0] + 2 * g} height={finger[1] + 2 * g} /> : null}
    </g>
  );
  return (
    <>
      <svg x={-44} y={-72} width={88} height={56} viewBox="-44 -72 88 56" overflow="hidden">
        <g transform="translate(0 1)">{shapes(3, SHADE)}</g>
      </svg>
      {shapes(0, KE_BODY)}
    </>
  );
};
/**
 * 伸到身前的手,给 holdL / holdR 用。side = 哪只手;to = 手腕伸到身子坐标的哪一点(原点 = 脚底中心,向上为负);
 * k = 0..1 从身侧伸过去的程度;hand = 手那一块的宽高;off = 手相对手腕偏多少;finger = 手上竖起一根指头的宽高;ang = 这只手此刻的 aL / aR
 */
export const FrontArm: React.FC<{ side: Dir; to: Vec; k?: number; hand?: Vec; off?: Vec; finger?: Vec; ang?: number }> = ({ side, to, k = 1, hand = [16, 16], off = [0, 0], finger, ang = 12 }) => {
  if (k <= 0.03) return null;
  const tip = tipOf(side, ang);
  const kk = clamp01(k);
  const elbow: Vec = [tip[0] - side * 4, tip[1]];
  const wrist: Vec = [lerp(elbow[0], to[0], k), lerp(elbow[1], to[1], k)];
  const size: Vec = [lerp(16, hand[0], kk), lerp(16, hand[1], kk)];
  return <g transform={`translate(${-tip[0]} ${-tip[1]})`}>{armShapes(elbow, wrist, [wrist[0] + off[0] * kk, wrist[1] + off[1] * kk], size, finger && kk > 0.6 ? [finger[0], finger[1] * u(kk, 0.6, 0.4)] : undefined)}</g>;
};
/** 一层「手伸到身前」:哪只手、伸到哪、伸了几成。身侧那只真手按平放算(12),所以顺手把它钉在 12 */
const front = (side: Dir, to: Vec, k: number, extra: { hand?: Vec; off?: Vec; finger?: Vec } = {}): Act => ({ ...armOf(side, 12), ...holdOf(side, <FrontArm side={side} to={to} k={k} {...extra} />) });

// ───────── 讲解、摆手、嘘、托腮 ─────────

/** 一下重音里手的起落:先往下一收(3 帧)→ 2 帧甩上去 → 晃着落回。w = 离重音那一帧过了几帧 */
const beatHit = (w: number) => (w < -3 ? 0 : w < 0 ? -0.3 * Math.sin((Math.PI * (w + 3)) / 3) : w < 2 ? sm(w / 2) : Math.exp(-0.2 * (w - 2)) * Math.cos(0.38 * (w - 2)));

/** 讲解:两只手半举着,每个重音比划一下(左右手轮流,另一只手晚两帧小幅跟一下),身子跟着一点一点。beats = 每个重音的帧;until = 手放下的帧(默认最后一下后 14 帧);k = 幅度 */
export function explain(f: number, o: { beats: number[]; until?: number; k?: number }): Act | null {
  const { beats, k = 1 } = o;
  if (!beats.length) return null;
  const until = o.until ?? beats[beats.length - 1] + 14;
  if (f < beats[0] - 7 || f > until + 9) return null;
  const on = sm(u(f, beats[0] - 7, 5)) * (1 - sm(u(f, until, 9)));
  let r = 0;
  let l = 0;
  let dip = 0;
  let sway = 0;
  beats.forEach((b, i) => {
    const d = i % 2 === 0 ? 1 : -1;
    const main = beatHit(f - b);
    const echo = 0.35 * beatHit(f - b - 2);
    if (d > 0) (r += main), (l += echo);
    else (l += main), (r += echo);
    const w = f - b;
    if (w >= 0) (dip += Math.exp(-0.3 * w) * Math.cos(0.6 * w)), (sway += d * Math.min(1, w / 2) * Math.exp(-0.14 * w));
  });
  const sw = Math.max(-1, Math.min(1, sway));
  return { aR: 12 + (46 + 66 * k * r) * on, aL: 12 + (46 + 66 * k * l) * on, squash: 1 - 0.05 * k * dip * on, lean: 3 * k * sw * on, look: [2 * sw * on, 0] };
}

/** 摆手说不:两只手伸到身前左右摆,闭眼摇头,身子往 away 那边让。at 开始,until 收;away = 本地往哪边让;k = 幅度 */
export function sayNo(f: number, o: { at: number; until: number; away?: Dir; k?: number }): Act | null {
  const { at, until, away = -1, k = 1 } = o;
  if (f < at - 4 || f > until + 10) return null;
  const pre = f < at ? Math.sin(u(f, at - 4, 4) * Math.PI * 0.5) : 0;
  const on = f < until ? overshoot(f, at, 9, 0.12) : 1 - sm(u(f, until, 9));
  const wag = Math.sin((f - at) * 0.78) * clamp01(on) * (f < until ? 1 : 0.3);
  const y = -31 - 1.5 * Math.abs(wag);
  return {
    aL: 12,
    aR: 12,
    holdR: <FrontArm side={1} to={[22 + 12 * k * wag, y]} k={on} hand={[13, 19]} />,
    holdL: <FrontArm side={-1} to={[-22 + 12 * k * wag, y]} k={on} hand={[13, 19]} />,
    lean: away * (5 * k * on - 2.5 * pre),
    dx: away * (8 * k * on - 2 * pre),
    squash: 1 - 0.04 * clamp01(on) + 0.03 * pre,
    look: [-3.5 * wag, 0],
    face: { eyes: on > 0.5 ? 'closed' : undefined, brows: 'worry' },
  };
}

/** 嘘:一只手伸到嘴前竖起一根指头,身子先一提再压低、往 dir 那边凑近。at 开始,until 收;dir = 本地往哪边凑(0 = 正对镜头);side = 哪只手 */
export function hush(f: number, o: { at: number; until: number; dir?: Dir | 0; side?: Dir }): Act | null {
  const { at, until, dir = 1, side = 1 } = o;
  if (f < at - 5 || f > until + 10) return null;
  const q = poses(f, [[at - 5, 1], [at - 1, 1.06], [at + 4, 0.85], [at + 9, 0.9], [until, 0.9], [until + 5, 1.03], [until + 10, 1]]);
  const on = poses(f, [[at - 2, 0], [at + 4, 1.1], [at + 8, 1], [until, 1], [until + 7, 0]]);
  const held = clamp01(on) * (f < until ? 1 : 0);
  return {
    ...front(side, [side * 2, -25], on, { hand: [14, 10], finger: [7, 17] }),
    squash: q,
    lean: dir * 4 * on,
    dx: dir * 9 * on,
    dy: 0.8 * Math.sin((f - at) * 0.22) * held,
    look: [dir * 3 * held, 0],
    face: { brows: held > 0.5 ? 'firm' : undefined },
  };
}

/** 托腮想:一只手托在脸下面,身子歪过去靠着、慢慢晃,眼睛往另一边的上方看,头顶三个点。at 开始,until 收;side = 哪只手托;mark = 要不要头顶的点 */
export function ponder(f: number, o: { at: number; until: number; side?: Dir; mark?: boolean }): Act | null {
  const { at, until, side = 1, mark = true } = o;
  if (f < at - 3 || f > until + 10) return null;
  const on = f < until ? overshoot(f, at, 12, 0.08) : 1 - sm(u(f, until, 9));
  const k = clamp01(on);
  const sway = Math.sin((f - at) * 0.085) * k;
  return {
    ...front(side, [side * 23, -27], on, { hand: [17, 13] }),
    squash: poses(f, [[at - 3, 1], [at, 0.95], [at + 8, 0.97], [until, 0.97], [until + 5, 1.02], [until + 10, 1]]),
    lean: side * 5 * on + 2 * sway,
    dx: side * 3 * k + 1.5 * sway,
    look: [-side * 3 * k, -4 * k],
    above: mark ? <KeMark kind="dots" k={Math.min(u(f, at + 6, 8), 1 - u(f, until - 3, 6))} c={5} /> : undefined,
  };
}

// ───────── 鞠躬、击掌 ─────────

/** 头顶那一面的颜色(鞠躬时露出来,比正面深一档) */
const TOP = '#C4735B';
/** 鞠躬:先挺直拔高,朝镜头弯下去(正面变矮、脸往下走、闭眼,头顶那一面露出来),停 hold 帧,起来略过头再站稳。at = 开始弯的帧;hold = 停几帧;k = 弯多深 */
export function bow(f: number, o: { at: number; hold?: number; k?: number }): Act | null {
  const { at, hold = 10, k = 1 } = o;
  const up = at + 7 + hold;
  if (f < at - 7 || f > up + 15) return null;
  const b = poses(f, [[at - 7, 0], [at - 1, -0.2], [at + 5, 1.08], [at + 8, 1], [up, 1], [up + 7, -0.14], [up + 14, 0]]);
  if (b <= 0) return { squash: 1 - 0.28 * b };
  // 朝镜头折下去 th 度:正面变矮(高 × cos),头顶那一面露出来(深 34 × sin)。身子不该变宽,所以整体缩一点把压扁带来的变宽抵掉(宽 = s / √squash)
  const th = (Math.min(1.1, b) * 52 * k * Math.PI) / 180;
  const q = Math.cos(th) ** (2 / 3);
  const tip = tipOf(-1, 12);
  const topH = (34 * Math.sin(th)) / Math.cos(th);
  return {
    squash: q,
    s: Math.sqrt(q),
    aL: 12,
    aR: 12,
    look: [0, 5 * clamp01(b)],
    face: { eyes: b > 0.4 ? 'closed' : undefined },
    holdL: <rect x={-44 - tip[0]} y={-72 - topH - tip[1]} width={88} height={topH + 0.5} fill={TOP} />,
  };
}

/** 击掌:手和身子先往后一收,甩上去拍(at = 拍到那一帧,手上炸一圈火花),弹开、晃两下放下。side = 哪只手;k = 力度 */
export function highFive(f: number, o: { at: number; side?: Dir; k?: number }): Act | null {
  const { at, side = 1, k = 1 } = o;
  if (f < at - 10 || f > at + 24) return null;
  const arm = f < at ? lerp(12, 168, quadIn(u(f, at - 3, 3))) : poses(f, [[at, 168], [at + 3, 122], [at + 8, 152], [at + 14, 144], [at + 24, 12]]);
  return {
    ...armOf(side, arm),
    ...holdOf(side, <g transform="translate(0 -8)"><SlapSpark f={f} at={at} /></g>),
    squash: poses(f, [[at - 10, 1], [at - 3, 1 - 0.15 * k], [at, 1 + 0.1 * k], [at + 3, 0.96], [at + 8, 1.02], [at + 14, 1]]),
    lean: side * k * poses(f, [[at - 10, 0], [at - 3, -9], [at, 9], [at + 3, -4], [at + 9, 1.5], [at + 16, 0]]),
    dy: poses(f, [[at - 3, 0], [at, -7 * k], [at + 6, 0]]),
    look: [side * 3, f < at + 10 ? -3 : 0],
    face: { eyes: f >= at && f < at + 18 ? 'happy' : undefined, blush: f >= at ? 0.6 * (1 - u(f, at + 14, 10)) : 0 },
  };
}

// ───────── 侧耳听、喊话、请看 ─────────

/** 侧耳听:身子往 dir 那边歪过去,那一侧的手拢到耳边(晚两帧到),眼睛往另一边上方出神,声波往耳朵里传。at 开始,until 收;waves = 要不要声波 */
export function eavesdrop(f: number, o: { at: number; until: number; dir?: Dir; waves?: boolean }): Act | null {
  const { at, until, dir = 1, waves = true } = o;
  if (f < at - 4 || f > until + 10) return null;
  const pre = f < at ? Math.sin(u(f, at - 4, 4) * Math.PI * 0.5) : 0;
  const on = f < until ? overshoot(f, at, 10, 0.12) : 1 - sm(u(f, until, 9));
  const hand = f < until ? overshoot(f, at + 2, 9, 0.1) : 1 - sm(u(f, until, 7));
  const k = clamp01(on);
  return {
    ...armOf(dir, 12 + (122 + 5 * Math.sin((f - at) * 0.5)) * Math.min(1.06, hand)),
    // 手掌往外一折,拢成一个兜
    ...holdOf(dir, hand > 0.6 ? <rect x={dir > 0 ? 3 : -14} y={-12} width={11} height={8} fill={KE_BODY} /> : null),
    lean: dir * (9 * on - 3 * pre),
    dx: dir * (8 * on - 2 * pre),
    squash: 1 - 0.05 * k,
    look: [-dir * 3 * k, -2 * k],
    face: { brows: k > 0.6 ? 'up' : undefined },
    above: waves ? <g transform={`translate(${dir * 82} 18)`}><SoundWaves f={f - at} dir={dir} inward c={5} k={Math.min(u(f, at + 8, 5), 1 - u(f, until - 2, 4))} /></g> : undefined,
  };
}

/** 喊话:两只手拢到嘴边,吸气拔高、往后一仰,at 帧往 dir 那边一送喊出去(声波往外传),喊到 until 收。dir = 本地朝哪边喊(0 = 朝镜头,两边都出声波);k = 力度 */
export function callOut(f: number, o: { at: number; until?: number; dir?: Dir | 0; k?: number }): Act | null {
  const { at, until = at + 26, dir = 1, k = 1 } = o;
  if (f < at - 11 || f > until + 10) return null;
  const hands = poses(f, [[at - 11, 0], [at - 5, 1.06], [at - 2, 1], [until, 1], [until + 8, 0]]);
  const go = poses(f, [[at - 11, 0], [at - 2, -0.55], [at + 2, 1.15], [at + 6, 1], [until, 1], [until + 8, 0]]);
  const yell = f >= at && f < until ? 1 : 0;
  const wk = Math.min(u(f, at, 2), 1 - u(f, until - 3, 4));
  const wave = (d: Dir) => <g key={d} transform={`translate(${d * 66} 50)`}><SoundWaves f={f - at} dir={d} k={wk} c={5} /></g>;
  return {
    aL: 12,
    aR: 12,
    holdR: <FrontArm side={1} to={[11, -30]} k={hands} hand={[8, 19]} />,
    holdL: <FrontArm side={-1} to={[-11, -30]} k={hands} hand={[8, 19]} />,
    squash: poses(f, [[at - 11, 1], [at - 2, 1 + 0.09 * k], [at + 2, 1 - 0.1 * k], [at + 6, 0.95], [until, 0.96], [until + 5, 1.02], [until + 10, 1]]),
    lean: dir * 6 * k * go + Math.sin(f * 2.1) * 0.9 * yell,
    dx: dir * 10 * k * go,
    s: dir === 0 ? 1 + 0.06 * k * go : undefined,
    face: { eyes: f < at - 9 || f >= until ? undefined : f < at ? 'closed' : 'squeeze', brows: f >= at - 9 && f < until ? 'firm' : undefined },
    above: wk > 0 ? <g transform={`translate(${dir * 8 * k} 0)`}>{dir === 0 ? [wave(-1), wave(1)] : wave(dir)}</g> : undefined,
  };
}

/** 请看:身子往旁边让开一步、歪着,dir 那一侧的手摊开伸向旁边的东西(冲过头一点再停),眼睛先看东西、回头看一眼观众、再看东西。at 开始,until 收 */
export function present(f: number, o: { at: number; until: number; dir?: Dir }): Act | null {
  const { at, until, dir = 1 } = o;
  if (f < at - 5 || f > until + 10) return null;
  const pre = f < at ? Math.sin(u(f, at - 5, 5) * Math.PI * 0.5) : 0;
  const on = f < until ? overshoot(f, at, 11, 0.18) : 1 - sm(u(f, until, 9));
  const k = clamp01(on);
  // 回头看观众的那一眼:伸出去 16 帧后,看 12 帧
  const back = sm(u(f, at + 16, 3)) * (1 - sm(u(f, at + 28, 3)));
  const palm = clamp01((on - 0.3) / 0.5);
  return {
    ...armOf(dir, 12 + 44 * on + 3 * Math.sin((f - at) * 0.3) * k),
    ...holdOf(dir, palm > 0 ? <rect x={dir > 0 ? -1 : 1 - 15 * palm} y={-11} width={15 * palm} height={7} fill={KE_BODY} /> : null),
    lean: -dir * (5 * on - 3 * pre),
    dx: -dir * (10 * k - 3 * pre),
    squash: 1 - 0.06 * pre + 0.03 * k,
    look: [dir * 4 * k * (1 - back), 0],
    face: { eyes: back > 0.5 ? 'happy' : undefined },
  };
}

// ───────── 捂脸、说悄悄话、争辩 ─────────

/** 捂脸:手先往外一扬,at 帧啪地盖在脸上(盖住一只眼,另一只闭着),身子一震再慢慢垮下去、轻轻摇头;until 帧手拿开。side = 哪只手 */
export function facepalm(f: number, o: { at: number; until: number; side?: Dir }): Act | null {
  const { at, until, side = 1 } = o;
  if (f < at - 8 || f > until + 12) return null;
  const w = f - at;
  const swing = f < at ? poses(f, [[at - 8, 12], [at - 3, 84], [at, 12]]) : 12;
  const cover = f < at ? quadIn(u(f, at - 3, 3)) : 1 - sm(u(f, until, 8));
  const sag = sm(u(f, at + 3, 10)) * (1 - sm(u(f, until, 9)));
  const q = (f < at ? poses(f, [[at - 8, 1], [at - 3, 1.05], [at, 1]]) : 1 - 0.1 * Math.exp(-0.3 * w) * Math.cos(0.8 * w)) * (1 - 0.1 * sag);
  const lean = -side * 4 * sag + 1.3 * Math.sin(w * 0.24) * sag;
  const elbow: Vec = [side * 50, -40];
  const wrist: Vec = [lerp(elbow[0], side * 15, cover), lerp(-40, -50, cover)];
  return {
    ...armOf(side, swing),
    squash: q,
    lean,
    dy: 2 * sag,
    face: { eyes: f >= at - 1 && f < until + 4 ? 'closed' : undefined, brows: f >= at - 3 ? 'worry' : undefined },
    above:
      cover > 0.03 ? (
        // above 的原点在头顶上方 10(身子坐标 y = −82),且不跟身子压扁 / 歪:这里照这一层自己的 squash / lean 摆回身子坐标
        <g transform={`translate(0 82) rotate(${lean} 0 -44) scale(${1 / Math.sqrt(q)} ${q})`}>
          {armShapes(elbow, wrist, wrist, [lerp(16, 56, cover), lerp(16, 26, cover)])}
          <g transform={`translate(${side * 12} -51)`}><SlapSpark f={f} at={at} r={34} /></g>
        </g>
      ) : undefined,
  };
}

/** 说悄悄话:往 dir 那边凑过去,外侧那只手竖起来挡在嘴边,先回头看一眼背后、再看一眼对方,然后一点一点地说(小声波)。at 开始,until 收 */
export function whisper(f: number, o: { at: number; until: number; dir?: Dir }): Act | null {
  const { at, until, dir = 1 } = o;
  if (f < at - 4 || f > until + 10) return null;
  const pre = f < at ? Math.sin(u(f, at - 4, 4) * Math.PI * 0.5) : 0;
  const on = f < until ? overshoot(f, at, 10, 0.1) : 1 - sm(u(f, until, 9));
  const hand = f < until ? sm(u(f, at + 3, 6)) : 1 - sm(u(f, until, 6));
  const k = clamp01(on);
  // 左右看一眼:−1 = 背后那边,+1 = 对方那边
  const glance = poses(f, [[at + 9, 0], [at + 11, -1], [at + 18, -1], [at + 21, 1], [at + 27, 1], [at + 30, 0]]);
  const talk = sm(u(f, at + 30, 4)) * (f < until ? 1 : 0);
  const side = -dir as Dir;
  return {
    ...front(side, [side * 8, -30], hand, { hand: [8, 20] }),
    lean: dir * (7 * on - 3 * pre),
    dx: dir * (11 * on - 2 * pre),
    squash: 1 - 0.07 * k - 0.03 * Math.abs(Math.sin((f - at) * 0.8)) * talk,
    look: [dir * (4 * glance + 3 * talk), 0],
    face: { brows: glance < -0.5 ? 'up' : undefined },
    above: talk > 0 ? <g transform={`translate(${dir * 60} 54)`}><SoundWaves f={f - at} dir={dir} k={Math.min(talk, 1 - u(f, until - 3, 3)) * 0.8} c={3} step={4} /></g> : undefined,
  };
}

/** 争辩:两只手错开着上下挥,身子朝 dir 一冲一冲,越到后面越快、幅度越大(皱眉,冲到头时挤眼)。at 开始,until 收;k = 火气 */
export function argue(f: number, o: { at: number; until: number; dir?: Dir; k?: number }): Act | null {
  const { at, until, dir = 1, k = 1 } = o;
  if (f < at - 4 || f > until + 12) return null;
  const span = Math.max(1, until - at);
  const w = Math.min(span, Math.max(0, f - at));
  // 一下的长短从 13 帧缩到 6 帧:相位 = 2π(w/13 + c·w²)
  const c = (1 / 6 - 1 / 13) / (2 * span);
  const ph = 2 * Math.PI * (w / 13 + c * w * w);
  const on = sm(u(f, at - 2, 5)) * (1 - sm(u(f, until, 10)));
  const pre = f < at ? Math.sin(u(f, at - 4, 4) * Math.PI) : 0;
  const heat = lerp(0.6, 1.15, w / span) * k;
  const lunge = Math.max(0, Math.sin(ph)) ** 0.7;
  return {
    aR: 12 + (64 + 70 * Math.sin(ph + 0.5) * heat) * on,
    aL: 12 + (64 + 70 * Math.sin(ph + 2.9) * heat) * on,
    lean: dir * ((2 + 6 * lunge * heat) * on - 4 * pre),
    dx: dir * (10 * lunge * heat * on - 3 * pre),
    squash: 1 - 0.07 * lunge * heat * on + 0.04 * Math.max(0, -Math.sin(ph)) * on,
    look: [dir * 3 * on, 0],
    face: { brows: on > 0.3 ? 'angry' : undefined, eyes: heat > 0.9 && lunge > 0.75 && on > 0.9 ? 'squeeze' : undefined },
  };
}

// ───────── 注意、等得不耐烦、左右张望 ─────────

/** 注意:身子一蹲,一只手指向上冲上去(身子跟着拔高、过头再回落),定住,眼睛睁大,头顶一个感叹号。at 抬手,until 放下;side = 哪只手;mark = 要不要感叹号 */
export function pointUp(f: number, o: { at: number; until: number; side?: Dir; mark?: boolean }): Act | null {
  const { at, until, side = 1, mark = true } = o;
  if (f < at - 5 || f > until + 10) return null;
  const arm = f < until ? 12 + 153 * Math.min(1, overshoot(f, at, 7, 0.1)) : lerp(165, 12, sm(u(f, until, 9)));
  const finger = clamp01((arm - 125) / 30);
  const on = f >= at + 1 && f < until;
  return {
    ...armOf(side, arm),
    ...holdOf(side, finger > 0 ? <rect x={-3.5} y={-4 - 15 * finger} width={7} height={15 * finger} fill={KE_BODY} /> : null),
    squash: poses(f, [[at - 5, 1], [at - 1, 0.9], [at + 3, 1.11], [at + 8, 1.04], [until, 1.04], [until + 4, 0.98], [until + 10, 1]]),
    lean: side * poses(f, [[at - 5, 0], [at - 1, -3], [at + 4, 3], [at + 9, 1.5], [until, 1.5], [until + 8, 0]]),
    face: { eyes: on ? 'wide' : undefined, brows: on ? 'up' : undefined },
    above: mark ? <KeMark kind="exclaim" k={Math.min(u(f, at + 2, 6), 1 - u(f, until - 2, 5))} c={5} /> : undefined,
  };
}

export type TapFootOpt = {
  /** 开始抱手的帧、放下的帧 */
  at: number;
  until: number;
  /** 脚几帧点一下 */
  beat?: number;
  /** 本地往哪边瞥 */
  dir?: Dir;
};
/** 脚每一下点到地的帧(给音效、扬尘用) */
export const tapFootHits = ({ at, until, beat = 10 }: TapFootOpt) => {
  const hits: number[] = [];
  for (let t = at + 6 + beat; t <= until; t += beat) hits.push(t);
  return hits;
};
/** 等得不耐烦:两只手抱在身前,脚一下一下点地(抬起来停一下、啪地落下),每三下往 dir 那边往下瞥一眼(像看表),皱着眉 */
export function tapFoot(f: number, o: TapFootOpt): Act | null {
  const { at, until, beat = 10, dir = 1 } = o;
  if (f < at - 4 || f > until + 10) return null;
  const on = f < until ? overshoot(f, at - 2, 10, 0.08) : 1 - sm(u(f, until, 8));
  const k = clamp01(on);
  const tapping = f >= at + 6 && f < until;
  const n = Math.floor((f - at - 6) / beat);
  const t = (f - at - 6 - n * beat) / beat;
  // 一下:前半拍抬起来,停一下,最后两成猛地落下
  const lift = tapping ? (t < 0.45 ? sm(t / 0.45) : t < 0.8 ? 1 : 1 - quadIn((t - 0.8) / 0.2)) : 0;
  const peek = tapping && n % 3 === 2 ? Math.sin(Math.PI * t) ** 0.4 : 0;
  return {
    aL: 12,
    aR: 12,
    holdR: <FrontArm side={1} to={[-15, -24]} k={on} hand={[14, 11]} />,
    holdL: <FrontArm side={-1} to={[15, -29]} k={on} hand={[14, 11]} />,
    // 脚:借走路的姿势,相位只在 0–0.95 之间来回(抬一组脚、身子跟着轻轻一颠),不往前走
    ...(tapping ? { pose: 'walk' as const, phase: 0.95 * lift } : {}),
    squash: 1 - 0.03 * k,
    look: [dir * 4 * peek, 3 * peek],
    face: { brows: k > 0.5 ? 'firm' : undefined, eyes: k > 0.5 && peek < 0.3 ? 'line' : undefined },
  };
}

/** 左右张望:一蹲再踮起脚拔高,一只手搭在眉毛上,身子和眼睛先往 side 那边探、停住,再甩到另一边,每 beat 帧换一边。at 开始,until 收 */
export function lookAround(f: number, o: { at: number; until: number; beat?: number; side?: Dir }): Act | null {
  const { at, until, beat = 18, side = 1 } = o;
  if (f < at - 5 || f > until + 10) return null;
  const on = sm(u(f, at, 6)) * (1 - sm(u(f, until, 8)));
  const hand = f < until ? overshoot(f, at + 1, 9, 0.08) : 1 - sm(u(f, until, 7));
  const n = Math.max(0, Math.floor((f - at) / beat));
  const t = (f - at - n * beat) / beat;
  const to = side * (n % 2 === 0 ? 1 : -1);
  const from = n === 0 ? 0 : -to;
  // 换边:三成时间甩过去(冲过头一点),剩下的停住看
  const go = t < 0.3 ? sm(t / 0.3) * 1.1 : 1 + 0.1 * Math.exp(-9 * (t - 0.3)) * Math.cos(14 * (t - 0.3));
  const v = lerp(from, to, f < at ? 0 : go) * on;
  return {
    ...front(side, [side * 36, -63], hand, { hand: [38, 9], off: [-side * 14, 0] }),
    squash: poses(f, [[at - 5, 1], [at - 1, 0.92], [at + 5, 1.11], [at + 10, 1.07], [until, 1.07], [until + 4, 0.97], [until + 10, 1]]) * (1 - 0.035 * (1 - Math.abs(v)) * on) + 0.01 * Math.sin(f * 0.9) * on,
    lean: 4 * v,
    dx: 9 * v,
    look: [4 * v, 0],
  };
}
