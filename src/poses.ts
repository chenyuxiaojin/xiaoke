/**
 * 事件姿势插值(帧号 → 值的纯函数,每帧独立可算)。
 * keys = [[帧, 值], …],相邻两段之间各自缓动。
 * 写「预备 → 发力 → 超调 → 回落」这种一段一段的动作,比一条弹簧曲线好控制。
 */
import { Easing } from 'remotion';

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const poses = (f: number, keys: [number, number][], ease: (t: number) => number = Easing.bezier(0.45, 0, 0.25, 1)) => {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [f1, v1] = keys[i];
    const [f0, v0] = keys[i - 1];
    if (f <= f1) return lerp(v0, v1, ease(clamp01((f - f0) / (f1 - f0))));
  }
  return keys[keys.length - 1][1];
};
