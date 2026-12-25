/**
 * 小克的扔 / 接 / 躲 / 耸肩 / 连投 / 喘气 / 晕倒(第 3 章组 D 用;act.tsx 是共用件只加不改,所以单独放这里)。
 * 约定同 act.tsx:纯函数,帧号 → 一层 Act,交给 keAct 合成;确定性、逐帧可算,不存帧间状态。
 * 动作按迪士尼法则拆:预备(反方向)→ 发力 → 跟随(阻尼回正)。
 */
import type React from 'react';
import { rand } from '../critter/critterCore';
import { type Act, clamp01, lerp, overshoot, quadIn, settle, sineIO } from './act';
import { KeMark } from './PixelKe';

type Side = 'L' | 'R' | 'both';
const arms = (side: Side, v: number): Act => (side === 'L' ? { aL: v } : side === 'R' ? { aR: v } : { aL: v, aR: v });

export type TossOpt = {
  /** 出手那一帧(道具从这一帧起飞,给 rectAt 的 at 用) */
  at: number;
  side?: Side;
  /** over = 从头顶往前甩(举着的包);under = 从下往上抛(小方块) */
  style?: 'over' | 'under';
  /** 力度:越大预备越深、跟随越大;≥ 1.4 扔完往前踉跄两拍 */
  k?: number;
  /** 扔的方向(+1 往右) */
  dir?: 1 | -1;
  /** 预备帧数(默认 6–8,随力度) */
  wind?: number;
};
export const tossWind = (o: TossOpt) => o.wind ?? Math.round(6 + 2 * Math.min(1, o.k ?? 1));
export const tossRelease = (o: TossOpt) => o.at;

/** 扔:预备下蹲后仰、手往后拉 → 出手 2 帧甩手前倾拉长 → 阻尼回正 */
export function toss(f: number, o: TossOpt): Act | null {
  const { at, side = 'both', style = 'over', k = 1, dir = 1 } = o;
  const wind = tossWind(o);
  const follow = 12 + 8 * Math.max(0, k - 1);
  if (f < at - wind || f > at + follow + 10) return null;
  const back = style === 'over' ? 172 : 4;
  const fwd = style === 'over' ? 70 : 120;
  if (f < at) {
    const c = sineIO((f - (at - wind)) / wind);
    return { ...arms(side, lerp(style === 'over' ? 160 : 12, back, c)), squash: 1 - 0.14 * k * c, lean: -dir * 12 * k * c, look: [dir * 3, -2] };
  }
  if (f < at + 2) {
    const v = (f - at) / 2;
    return { ...arms(side, lerp(back, fwd, v)), squash: 1 + 0.07 * k, lean: dir * 14 * k * v, face: { eyes: 'squeeze' }, look: [dir * 4, -3] };
  }
  const w = (f - at - 2) / 30;
  const stumble = k >= 1.4 ? dir * 7 * Math.exp(-3.5 * w) * Math.sin(Math.PI * 2 * clamp01(w * 1.8)) : 0;
  return {
    ...arms(side, lerp(fwd, 12, sineIO(clamp01((f - at - 2) / 10)))),
    lean: dir * 14 * k * settle(w, 1, 9, 5) + stumble,
    squash: 1 + 0.07 * k * Math.exp(-9 * w),
    look: [dir * 4, -2],
  };
}

/** 接住落到头顶 / 手上的东西:at = 接触帧。接前双手迎上去,接触压扁下沉,手晚 2 帧往下一压再回 */
export function catchIt(f: number, o: { at: number; k?: number; hold?: number }): Act | null {
  const { at, k = 1, hold = 160 } = o;
  if (f < at - 4 || f > at + 16) return null;
  if (f < at) return { ...arms('both', lerp(hold - 10, hold + 6, (f - at + 4) / 4)), look: [0, -4] };
  const w = (f - at) / 30;
  const lag = Math.max(0, f - at - 2) / 30;
  return {
    ...arms('both', hold - 26 * k * Math.exp(-7 * lag) * Math.sin(Math.min(Math.PI, lag * 30 * 0.5))),
    squash: 1 - 0.12 * k * Math.exp(-7 * w) * Math.cos(14 * w),
    dy: 3 * k * Math.exp(-6 * w),
    look: [0, -4 * Math.exp(-5 * w)],
    face: { eyes: w < 0.12 && k >= 0.9 ? 'squeeze' : undefined },
  };
}

/** 低头躲:3 帧压扁、眯眼往上看,东西飞过去(until)后 5 帧弹回(冲过头一点) */
export function duck(f: number, o: { at: number; until: number }): Act | null {
  const { at, until } = o;
  if (f < at || f > until + 10) return null;
  const k = f < until ? sineIO((f - at) / 3) : 1 - overshoot(f, until, 6, 0.06);
  return { squash: 1 - 0.26 * k, look: [0, -4 * clamp01(k)], face: { eyes: k > 0.5 ? 'squeeze' : undefined }, aL: 12 + 30 * clamp01(k), aR: 12 + 30 * clamp01(k) };
}

/** 耸肩:手 12 → 60 → 12(dur 帧),眼睛一条线,身子微抬,头顶三个点 */
export function shrug(f: number, at: number, dur = 18): Act | null {
  if (f < at || f > at + dur + 8) return null;
  const t = clamp01((f - at) / dur);
  const k = Math.sin(Math.PI * t);
  const mk = Math.min(clamp01((f - at) / 6), 1 - clamp01((f - at - dur) / 8));
  return { aL: 12 + 50 * k, aR: 12 + 50 * k, dy: -2 * k, face: { eyes: k > 0.25 ? 'line' : undefined }, above: <KeMark kind="dots" k={mk} c={5} /> };
}

/** 连投:times 里每个时刻按 toss(under)扔一次,左右手交替;间隔越短预备越短,平均间隔 < 4 帧时手忙脚乱(抖 + 冒汗) */
export function pitch(f: number, times: number[], o: { k?: number; dir?: 1 | -1 } = {}): Act | null {
  if (!times.length) return null;
  let idx = -1;
  for (let i = 0; i < times.length; i++) {
    const gap = i ? times[i] - times[i - 1] : 99;
    const wind = gap < 6 ? 3 : 6;
    if (f >= times[i] - wind) idx = i;
    else break;
  }
  if (idx < 0) return null;
  const gap = idx ? times[idx] - times[idx - 1] : 99;
  const r = toss(f, { at: times[idx], side: idx % 2 ? 'L' : 'R', style: 'under', k: o.k ?? 0.7, dir: o.dir ?? 1, wind: gap < 6 ? 3 : 6 });
  // 最近 4 下的平均间隔
  const j = Math.max(0, idx - 3);
  const avg = idx > j ? (times[idx] - times[j]) / (idx - j) : 99;
  const busy = avg < 4 && f < times[times.length - 1] + 8;
  if (!busy) return r;
  const shake = (rand(Math.floor(f) * 1.91) - 0.5) * 3;
  return { ...(r ?? {}), lean: (r?.lean ?? 0) + shake, above: <KeMark kind="sweat" k={1} c={5} /> };
}

/** 喘气:压扁 1 ↔ 0.94(周期 8 帧),手垂着,眼睛一条线,dur 帧内衰减 */
export function pant(f: number, at: number, dur = 30): Act | null {
  if (f < at || f > at + dur) return null;
  const fade = 1 - (f - at) / dur;
  const k = 0.5 - 0.5 * Math.cos(((f - at) / 8) * 2 * Math.PI);
  return { squash: 1 - 0.06 * k * fade, aL: 18, aR: 18, face: { eyes: fade > 0.3 ? 'line' : undefined }, above: <KeMark kind="sweat" k={clamp01(fade * 2)} c={5} /> };
}

/**
 * 向后晕倒的角度(度):at 起 10 帧 quadIn 倒到 88,触地回弹停在 82。
 * 用法:<g transform={`rotate(${faintAngle(f, at) * dir} ${x} ${y})`}> 包住 PixelKe(以脚底为轴整体转,lean 是绕身子中点转的,不能用)。
 */
export function faintAngle(f: number, at: number): number {
  if (f < at) return 0;
  const t = (f - at) / 10;
  if (t < 1) return 88 * quadIn(t);
  const w = (f - at - 10) / 30;
  return 82 + 6 * settle(w, 1, 13, 6);
}

/**
 * 晕倒(短版,章卡前约 18 帧内演完;这个角色又宽又矮,侧倒 90° 会立成一块竖条,所以演成「被压扁」):
 * at 起左右晃 4 帧(一个来回)→ 6 帧 quadIn 一屁股瘫平(压扁到 0.42、往后歪一点、两手摊开)→
 * hit 帧触地:压过头到 0.34 再弹回、两次衰减,约 hit+6 停稳。
 * angle 单位度(调用方以脚底为轴转:rotate(angle * dir));squash 乘到 PixelKe 的 squash 上;arms 给 aL / aR。
 */
export function faintFall(f: number, at: number): { angle: number; squash: number; arms?: number; hit: number } {
  const hit = at + 10;
  const FLAT = 0.42;
  if (f < at) return { angle: 0, squash: 1, hit };
  if (f < at + 4) return { angle: 9 * Math.sin((Math.PI * (f - at)) / 2) * (1 - (f - at) / 6), squash: 1, hit };
  if (f < hit) {
    const t = quadIn((f - at - 4) / 6);
    return { angle: 8 * t, squash: 1 - (1 - FLAT) * t, arms: 12 + 80 * t, hit };
  }
  const g = f - hit;
  return { angle: 8 - 3 * Math.exp(-g / 3) * Math.cos(g * 1.2), squash: FLAT - 0.08 * Math.exp(-g / 2.5) * Math.cos(g * 1.1), arms: 92 + 8 * Math.exp(-g / 3) * Math.cos(g * 1.3), hit };
}

/** 晕倒后头上转圈的三颗小星(cx, cy = 圈心,世界坐标);at 起弹出,前半圈大、后半圈小(有前后) */
export const DizzyStars: React.FC<{ f: number; at: number; cx: number; cy: number; r?: number; s?: number }> = ({ f, at, cx, cy, r = 36, s = 1 }) => {
  if (f < at) return null;
  const k = clamp01((f - at) / 4);
  return (
    <g>
      {[0, 1, 2].map((i) => {
        const a = (f - at) * 0.34 + (i * 2 * Math.PI) / 3;
        const front = Math.sin(a) > 0;
        return (
          <g key={i} transform={`translate(${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r * 0.35}) scale(${s * (front ? 1 : 0.72)})`} opacity={front ? 1 : 0.75}>
            <KeMark kind="sparkle" k={k} c={4} />
          </g>
        );
      })}
    </g>
  );
};
