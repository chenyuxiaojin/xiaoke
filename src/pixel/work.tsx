/**
 * 小克的新动作,先存在这儿(小陈 12-23:写过的动作都留着,以后再建仓库统一放):
 * 扛着走、被砸头、举起来给人看、放下、踩着一排跑过去、刹住、拍拍手收工、转身。
 * 用在第 12–21 句(src/sample/Tiles.tsx)。约定同 act.tsx:帧号 → 一层 Act,交给 keAct 合成;不带这一场的内容,换一场也能用。
 * 头上顶着东西时,东西的底边 = 脚底 y − 72 × s × 身子高矮(haulSquash / bonkSquash / hoistSquash 相乘),跟着他一起起落。
 */
import { Easing } from 'remotion';
import { poses } from '../poses';
import { type Act, clamp01, lerp, sineIO } from './act';

type Vec = [number, number];
const u01 = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1e-6, d));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** 双手举过头顶的角度 */
export const ARM_UP = 165;

// ───────── 扛着重东西一步一步挪 ─────────
export type HaulOpt = {
  /** 每一步起脚的帧 */
  steps: number[];
  /** 走完脚站在哪 */
  to: Vec;
  /** 一步多远(往左走给负数)、一步几帧 */
  len?: number;
  dur?: number;
  /** 有多沉:身子压到几成高(0.8 很沉,1 不沉),可以随时间变 */
  load?: (f: number) => number;
};
/** 走到第几步(带小数) */
export const haulStep = (f: number, { steps, dur = 10 }: HaulOpt) => steps.reduce((n, at) => n + sineIO(u01(f, at, dur)), 0);
/** 身子高矮:一直压着,每落一步再往下一沉 */
export const haulSquash = (f: number, { steps, dur = 10, load = () => 0.93 }: HaulOpt) =>
  load(f) + steps.reduce((n, at) => n + (f < at + dur - 1 ? 0 : -0.045 * Math.exp(-0.35 * (f - at - dur + 1))), 0);
export function haul(f: number, o: HaulOpt): Act {
  const { steps, to, len = 32, dur = 10 } = o;
  const n = haulStep(f, o);
  const moving = f < steps[steps.length - 1] + dur;
  return { x: to[0] - len * (steps.length - n), y: to[1], squash: haulSquash(f, o), pose: moving ? 'walk' : 'stand', phase: moving ? Math.PI * n : f * 0.5, aL: ARM_UP, aR: ARM_UP };
}

// ───────── 被砸头、举起来、放下 ─────────
/** 东西掉在头顶:一压一弹。at = 砸到那一帧 */
export const bonkSquash = (f: number, at: number, k = 1) => (f < at ? 1 : 1 - 0.13 * k * Math.exp(-0.3 * (f - at)) * Math.cos(0.8 * (f - at)));
export const bonk = (f: number, at: number, k = 1): Act | null => (f < at || f > at + 30 ? null : { squash: bonkSquash(f, at, k), face: f < at + 4 ? { eyes: 'squeeze' } : undefined });
/** 往上一举给人看:先沉一下再顶上去。at = 发力那一下 */
export const hoistSquash = (f: number, at: number) => 1 + poses(f, [[at - 7, 0], [at - 1, -0.12], [at + 4, 0.09], [at + 10, 0]]);
export const hoist = (f: number, at: number): Act => ({ squash: hoistSquash(f, at), aL: ARM_UP, aR: ARM_UP });
/** 把头上的东西放到地上:身子往后一让、往前一送,手收回来 */
export const setDown = (f: number, at: number): Act | null => {
  if (f < at - 6) return null;
  const arm = lerp(ARM_UP, 12, smooth(u01(f, at, 6)));
  return { aL: arm, aR: arm, lean: poses(f, [[at - 6, 0], [at, -5], [at + 5, 6], [at + 12, 0]]) };
};

// ───────── 踩着一排东西跑过去,一块一步 ─────────
export type TreadOpt = {
  /** 落在第一块上的帧、踩到最后一块的帧 */
  at: number;
  end: number;
  /** 每一块的中心,按踩的先后排;y = 块的顶面 */
  xs: number[];
  y: number;
};
const TREAD = Easing.bezier(0.3, 0.02, 0.72, 0.96);
export const treadX = (f: number, { at, end, xs }: TreadOpt) => lerp(xs[0], xs[xs.length - 1], TREAD(u01(f, at + 2, end - at - 2)));
/** 每一块被踩到的帧:给变色、冒数字、音效用 */
export const treadHits = (o: TreadOpt) => {
  const dir = Math.sign(o.xs[o.xs.length - 1] - o.xs[0]) || 1;
  return o.xs.map((x, i) => {
    if (i === 0) return o.at;
    for (let f = o.at; f <= o.end; f += 0.1) if ((treadX(f, o) - x) * dir >= -6) return f;
    return o.end;
  });
};
export function tread(f: number, o: TreadOpt): Act {
  const { at, end, xs, y } = o;
  const dir = Math.sign(xs[xs.length - 1] - xs[0]) || 1;
  const x = treadX(f, o);
  const i = Math.max(0, xs.findIndex((t) => (t - x) * dir >= 0) - 1);
  const n = i + u01(x * dir, xs[i] * dir, Math.abs(xs[i + 1] - xs[i])); // 一块一步
  const go = Math.min(1, u01(f, at, 5), (end + 3 - f) / 6);
  const swing = 34 * Math.sin(Math.PI * n);
  return { x, y, flip: dir < 0 ? true : undefined, pose: 'run', phase: Math.PI * n, lean: dir * (-8 + 10 * go), squash: 1 - 0.2 * Math.exp(-0.5 * (f - at)), aL: 40 + swing, aR: 40 - swing, look: [4, 2], face: { eyes: 'dot', brows: 'firm' } };
}
/** 跑着刹住:身子往后一仰再晃回来 */
export const brake = (f: number, at: number, dir: 1 | -1 = 1): Act | null => {
  const t = f - at;
  return t < 0 || t > 40 ? null : { lean: -dir * 9 * Math.exp(-0.22 * t) * Math.cos(0.45 * t), squash: 1 - 0.1 * Math.exp(-0.3 * t) * Math.cos(0.6 * t) };
};

// ───────── 收工、转身 ─────────
/** 拍拍手:at 到 until 之间一直拍,一下 beat 帧 */
export const clap = (f: number, { at, until, beat = 5 }: { at: number; until: number; beat?: number }): Act | null => {
  if (f < at || f > until) return null;
  const k = Math.abs(Math.sin(((f - at) * Math.PI) / beat));
  return { aL: 12 + 62 * k, aR: 12 + 62 * k, squash: 1 - 0.05 * k, face: { eyes: 'happy', blush: 0.7 } };
};
/**
 * 转身:横着压成一条再弹开。turns = [[压到最窄的帧, 转完是不是背对镜头], …]
 * 用法:<g transform={`translate(${x} 0) scale(${turn} 1) translate(${-x} 0)`}><PixelKe … back={back} /></g>
 */
export const turnTo = (f: number, turns: [number, boolean][]) =>
  turns.reduce<{ turn: number; back: boolean }>((o, [at, back]) => ({ turn: o.turn * poses(f, [[at - 3, 1], [at, 0.1], [at + 3, 1.06], [at + 5, 1]]), back: f >= at ? back : o.back }), { turn: 1, back: false });

// ───────── 第 24–33 句用的(src/sample/Staff.tsx) ─────────
/** 来活了:双手一举一举地使劲。beats = 每一下使劲的帧 */
export const flex = (f: number, beats: number[], until: number): Act | null => {
  if (f < beats[0] - 5 || f > until + 8) return null;
  const k = smooth(u01(f, beats[0] - 5, 6)) * (1 - smooth(u01(f, until, 8)));
  const hit = beats.reduce((n, b) => n + (f < b ? 0 : Math.exp(-0.25 * (f - b)) * Math.cos(0.7 * (f - b))), 0);
  return { aL: 12 + (96 + 44 * hit) * k, aR: 12 + (96 + 44 * hit) * k, squash: 1 - 0.1 * hit * k, face: { eyes: 'dot', brows: 'firm' } };
};
/** 冲出去之前往后一坐,脚下原地打转。at = 冲出去那一帧 */
export const windUp = (f: number, at: number, dir: 1 | -1 = 1): Act | null => {
  if (f < at - 8 || f >= at) return null;
  const k = smooth(u01(f, at - 8, 6));
  return { dx: -dir * 10 * k, lean: -dir * 14 * k, squash: 1 - 0.2 * k, pose: 'walk', phase: f * 2.3, look: [dir * 4, 0], face: { eyes: 'dot', brows: 'firm' } };
};
/** 冲出去时身子拖成一条:这一刻最前面到了哪儿 */
export const dashX = (f: number, { at, from, to, air = 7 }: { at: number; from: number; to: number; air?: number }) => lerp(from, to, 1 - (1 - u01(f, at, air)) ** 2.2);
/** 把头上的东西朝镜头扔出去:先往下一蹲,再甩手 */
export const toss = (f: number, at: number): Act | null => {
  if (f < at - 7 || f > at + 20) return null;
  const arm = f < at ? ARM_UP : lerp(ARM_UP, 12, smooth(u01(f, at, 5)));
  return { aL: arm, aR: arm, squash: 1 + poses(f, [[at - 7, 0], [at - 1, -0.16], [at + 3, 0.12], [at + 9, 0]]) };
};

// ───────── 第 36–45 句用的(src/sample/Pack.tsx) ─────────
/** 手刀:一条胳膊慢慢举高、屏住、猛地劈下。at = 劈到那一帧;劈完手平着,正好离脚底 40 × s */
export const chop = (f: number, at: number): Act | null => {
  if (f < at - 14 || f > at + 11) return null;
  return {
    aR: poses(f, [[at - 14, 12], [at - 5, 165], [at - 2, 174], [at, 8], [at + 7, 12]]),
    squash: poses(f, [[at - 14, 1], [at - 5, 1.07], [at - 2, 1.09], [at, 0.82], [at + 5, 1.04], [at + 10, 1]]),
    lean: poses(f, [[at - 14, 0], [at - 5, -7], [at - 2, -8], [at, 8], [at + 9, 0]]),
    face: f < at - 2 ? { eyes: 'closed' } : { eyes: 'dot', brows: 'firm' },
  };
};
/** 朝上招手:来、来。两只手一起往里勾 */
export const beckon = (f: number, at: number, until: number): Act | null => {
  if (f < at || f > until) return null;
  const k = Math.min(1, (f - at) / 5, (until - f) / 4), a = 12 + (112 + 30 * Math.sin((f - at) * 0.85)) * k;
  return { aL: a, aR: a, look: [0, -5 * k], squash: 1 + 0.03 * Math.sin((f - at) * 0.85) };
};
/** 一屁股坐到地上,往后一仰再坐稳;until 帧站起来 */
export const plop = (f: number, at: number, until: number, dir: 1 | -1 = 1): Act | null => {
  if (f < at || f > until + 8) return null;
  const w = f - at, up = smooth(u01(f, until, 7));
  return { pose: up > 0.4 ? 'stand' : 'sit', dx: -dir * 26 * (1 - Math.exp(-0.3 * w)), lean: -dir * 13 * Math.exp(-0.16 * w) * Math.cos(0.4 * w) * (1 - up), squash: 1 - 0.24 * Math.exp(-0.3 * w) * Math.cos(0.6 * w) };
};
