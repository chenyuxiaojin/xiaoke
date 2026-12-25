// Critter.tsx / duo.ts 用到的几个小函数(确定性:不读时钟、不用 Math.random)。来源:《日落大道》MV 的 mv/lib.ts + mv2/core.ts。

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** 阻尼弹簧(确定性):0→1 带过冲 */
const springy = (t: number, k = 9, damp = 5) => (t <= 0 ? 0 : 1 - Math.exp(-damp * t) * Math.cos(k * t));

// 确定性伪随机
export const rand = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const hex2rgb = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mixColor = (a: string, b: string, t: number) => {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

/** 手工感帧率:动画「一拍二」,12fps 步进 */
const STEP = 12;
/** 当前 12fps 步号(给抖动/噪声做种子) */
export const stepNo = (t: number) => Math.floor(t * STEP + 1e-6);

/**
 * 表情/动作的「预备—夸张—回弹」:返回身体的 sx/sy 和起跳高度 dy(本地单位,向上为负)。
 * u = 触发后秒数,k = 力度。
 */
export const emote = (u: number, k = 1) => {
  if (u < 0 || u > 1.4) return {sx: 1, sy: 1, dy: 0};
  let sy: number;
  if (u < 0.09) sy = 1 - 0.16 * k * Math.sin((u / 0.09) * (Math.PI / 2));
  else if (u < 0.2) sy = 1 - 0.16 * k + (0.16 + 0.24) * k * Math.sin(((u - 0.09) / 0.11) * (Math.PI / 2));
  else sy = 1 + 0.24 * k * (1 - springy(u - 0.2, 16, 6));
  const dy = u < 0.09 ? 0 : -Math.max(0, Math.sin(clamp((u - 0.09) / 0.36) * Math.PI)) * 22 * k;
  return {sx: 1 / Math.sqrt(sy), sy, dy};
};
