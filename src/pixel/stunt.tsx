/**
 * 被外力折腾的一组动作(act.tsx 只加不改,这一组单独放这里)。用法同 act.tsx:每个函数返回一层 Act,交给 keAct 合成。
 *   顶风 windBlown · 被吹飞 blownAway · 踩空 missStep · 挂在边上 hangOn · 荡过去 swingAcross
 *   被压扁 flatten · 冻住 freeze · 触电 zap · 被吸走 sucked · 泄气 deflate
 *   鼓起来 inflate · 被弹起来 springUp · 地震 quake · 脚被粘住 stuck · 一闪 blink2
 * 配套的小道具 / 特效(都画在同一个 <svg> 里,世界坐标):
 *   WindLines 风线 · Rope 绳子 · Weight 秤砣 · IceShell 冰壳 · ZapFx 电火花+炸毛+冒烟 · SuckLines 吸力线
 *   AirPuffs 一口气 · Spring 弹簧 · QuakeGround 晃动的地面 · Goo 一滩胶 · BlinkSpark 闪光
 * 约定:纯函数,帧号 → 一层 Act;确定性、逐帧可算,不存帧间状态。参数只收时间点、起点终点、幅度方向。
 *   带 s 的参数 = 小克的大小,和 keAct 底座里的 s 填同一个数(要把手、脚钉在世界里某一点的动作才需要)。
 *   这一组都按小克面朝右(不 flip)写;方向用 dir(+1 往右)。
 * 动作按 disney-animation-rule-skill 拆:预备 → 受力 → 跟随 / 回弹;接触点(扒着的手、粘住的脚、踩着的弹簧)钉死不滑。
 */
import React from 'react';
import { rand } from '../critter/critterCore';
import { poses } from '../poses';
import { type Act, arcPoint, clamp01, expoOut, lerp, quadIn, sineIO } from './act';
import { Bits, KE_BODY, KeMark } from './PixelKe';

type Vec = [number, number];
const u = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1e-6, d));
const RAD = Math.PI / 180;
/** 小克的几个尺寸(本地单位,脚底为 0):身子转动中心、头顶、双手举到头时的手尖、举手时两手离中线 */
const MID = 44;
const TOP = 72;
const HAND = 88;
const outQuad = (t: number) => 1 - (1 - t) ** 2;
/** 歪身时把脚钉在原地要补的位移(PixelKe 的 lean 是绕身子中点转的,不补脚会滑) */
const pin = (deg: number) => ({ dx: MID * Math.sin(deg * RAD), dy: MID * (1 - Math.cos(deg * RAD)) });
/** 抖:每 every 帧换一个 −0.5..0.5 的数 */
const jit = (f: number, seed = 0, every = 1) => rand(Math.floor(f / every) * 1.37 + seed * 9.1) - 0.5;
/** 手抓着世界里一点 H 吊着、身子歪 deg 度、拉长 q 倍时,PixelKe 的 x / y 该是多少 */
const fromHands = (H: Vec, deg: number, q: number, s: number, c = 0): Vec => {
  const d = (HAND - c) * q - (MID - c);
  return [H[0] - s * d * Math.sin(deg * RAD), H[1] + s * (MID - c + d * Math.cos(deg * RAD))];
};
/** 腿原长、四条腿各自的中线、最外面那只脚的外沿(本地单位;c = LEG × (1 − legLen) 就是腿收短了多少) */
const LEG = 16;
const LEGX = [-32, -16, 16, 32];
const FOOT = 36;
/** 歪身(leanFeet)时让四只脚都还粘在地上:每条腿该再伸长多少(填进 legLift,负数 = 伸长)。sy = 这一帧的 squash */
const groundedLegs = (deg: number, sy: number) => LEGX.map((lx) => (-(FOOT - (Math.sign(deg) * lx) / Math.sqrt(sy)) * Math.tan(Math.abs(deg) * RAD)) / sy);

// ───────── 顶风 ─────────
export type WindOpt = {
  /** 风刮起来的帧、走到头的帧 */
  at: number;
  until: number;
  from: Vec;
  to: Vec;
  /** 一共挪几步(默认按 22 帧一步算) */
  steps?: number;
  /** 风多大(后仰和打滑的幅度) */
  k?: number;
};
const gustStep = (t: number) => poses(t, [[0, 0], [0.42, -0.3], [1, 1]]);
/** 顶风:at → until 从 from 挪到 to;每一步先被一阵风吹得后仰、脚往回滑一点,再埋头往前顶一步。风从 to 那边刮过来 */
export function windBlown(f: number, o: WindOpt): Act {
  const { at, until, from, to, k = 1 } = o;
  const steps = o.steps ?? Math.max(1, Math.round((until - at) / 22));
  const dir = Math.sign(to[0] - from[0]) || 1;
  const arm = (lead: number, trail: number): Act => (dir > 0 ? { aR: lead, aL: trail } : { aL: lead, aR: trail });
  if (f < at - 6) return { x: from[0], y: from[1] };
  if (f < at) {
    // 风来了:先被吹得一仰,手被掀起来
    const c = sineIO(u(f, at - 6, 6));
    const lean = -dir * 12 * k * c;
    return { x: from[0], y: from[1], lean, leanFeet: true, ...arm(12 + 48 * c, 12 + 88 * c), squash: 1 + 0.03 * c, turn: dir * 0.6 * c, face: { eyes: 'squeeze' } };
  }
  if (f >= until) {
    // 风停了:正往前顶着,一下子往前栽,晃回来站稳
    const w = f - until;
    if (w > 28) return { x: to[0], y: to[1] };
    const lean = -dir * 12 * k * Math.exp(-0.2 * w) * Math.cos(0.45 * w);
    const a = 1 - sineIO(u(f, until, 10));
    return { x: to[0], y: to[1], lean, leanFeet: true, ...arm(12 + 48 * a, 12 + 88 * a), squash: 1 + 0.03 * a, turn: dir * 0.6 * a, face: { eyes: w < 6 ? 'squeeze' : w < 16 ? 'wide' : undefined } };
  }
  const c = ((f - at) / (until - at)) * steps;
  const i = Math.floor(c);
  const t = c - i;
  const n = i + gustStep(t);
  const lean = dir * k * poses(t, [[0, -12], [0.2, -20], [0.42, -15], [0.72, 15], [1, -12]]);
  return {
    x: lerp(from[0], to[0], n / steps),
    y: lerp(from[1], to[1], n / steps),
    pose: 'walk',
    phase: n * Math.PI * 2,
    lean,
    // 歪身以歪向那侧的脚为轴(后仰压在后脚、前顶压在前脚),脸侧过去迎着风
    leanFeet: true,
    turn: dir * 0.6,
    ...arm(poses(t, [[0, 60], [0.2, 70], [0.42, 60], [0.72, 80], [1, 60]]), poses(t, [[0, 100], [0.2, 122], [0.42, 90], [0.72, 20], [1, 100]])),
    squash: poses(t, [[0, 1.03], [0.2, 1.06], [0.42, 0.98], [0.72, 0.89], [1, 1.03]]),
    look: [dir * 3, 0],
    face: t < 0.45 ? { eyes: 'squeeze', brows: 'worry' } : { eyes: 'dot', brows: 'firm' },
  };
}

/** 风线:x / y / w / h = 刮风的那块区域(左上角 + 宽高),dir = 风往哪边刮,k = 风多大(0 不画) */
export const WindLines: React.FC<{ f: number; x: number; y: number; w: number; h: number; dir?: 1 | -1; k?: number; n?: number; s?: number; color?: string }> = ({ f, x, y, w, h, dir = -1, k = 1, n = 9, s = 1, color = '#dfe8f8' }) => {
  if (k <= 0.02) return null;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const bit = i % 3 === 2; // 每三条里一颗被卷着跑的小碎屑
        const len = bit ? 6 * s : (40 + 90 * rand(i * 5.7)) * s * (0.6 + 0.4 * k);
        const sp = (16 + 18 * rand(i * 2.3)) * (0.5 + 0.5 * k) * s;
        const span = w + len;
        const run = (f * sp + rand(i * 9.1) * span) % span;
        const px = dir > 0 ? x - len + run : x + w - run;
        const py = y + h * rand(i * 3.1 + 1) + (bit ? Math.sin(f * 0.5 + i) * 10 * s : 0);
        return <rect key={i} x={px} y={py} width={len} height={(bit ? 6 : 3) * s} fill={color} opacity={Math.min(1, k) * (bit ? 0.7 : 0.2 + 0.4 * rand(i * 1.3))} />;
      })}
    </g>
  );
};

// ───────── 被吹飞 ─────────
export type BlownOpt = {
  /** 脚离地的那一帧 */
  at: number;
  from: Vec;
  /** 被卷到哪(一般在画外) */
  to: Vec;
  /** 离地前硬撑几帧、飞几帧 */
  brace?: number;
  air?: number;
  /** 飞的弧线拱多高、路上翻几圈 */
  h?: number;
  turns?: number;
  k?: number;
};
/** 被吹飞:at 之前埋头硬撑(脚被推着往后滑),最后两下撑不住被掀起来,at 起整个翻着跟头被卷到 to,到了就不画。风往 to 那边刮 */
export function blownAway(f: number, o: BlownOpt): Act {
  const { at, from, to, brace = 22, air = 22, h = 60, turns = 1.5, k = 1 } = o;
  const dir = Math.sign(to[0] - from[0]) || 1;
  const b0 = at - brace;
  if (f < b0) return { x: from[0], y: from[1] };
  if (f < at) {
    const c = u(f, b0, brace);
    const lean = dir * k * poses(f, [[b0, 0], [b0 + 6, -17], [at - 6, -21], [at - 2, -6], [at, 12]]);
    const losing = f >= at - 4;
    const up = sineIO(u(f, at - 5, 5));
    const shield = lerp(84, 150, up);
    const other = lerp(28, 150, up);
    return {
      x: from[0],
      y: from[1],
      dx: dir * 20 * c * c + jit(f, 1, 2) * 2 * c,
      lean,
      // 顶着风往后坐:压在后脚上;脸侧过去迎着风,最后被掀起来才转回来
      leanFeet: true,
      turn: -dir * 0.6 * sineIO(u(f, b0, 6)) * (1 - up),
      squash: poses(f, [[b0, 1], [b0 + 6, 0.86], [at - 3, 0.84], [at, 1.1]]),
      pose: 'walk',
      phase: -c * c * 11,
      ...(dir > 0 ? { aL: shield, aR: other } : { aR: shield, aL: other }),
      look: [-dir * 3, 0],
      face: losing ? { eyes: 'wide', brows: 'up' } : { eyes: 'squeeze', brows: 'firm' },
    };
  }
  if (f >= at + air) return { x: to[0], y: to[1], opacity: 0 };
  const t = (f - at) / air;
  const p = t ** 1.6; // 越卷越快
  const [x, y] = arcPoint(from, to, p, h);
  const sw = 2 * Math.PI * turns * p;
  const r = 30 * Math.sin(Math.PI * p);
  // 离地那一帧身子还压在前脚上歪着,头几帧把这点位移慢慢放掉(不然会跳一下)
  const p1 = pin(12 * dir * k);
  const p0 = { dx: p1.dx + dir * FOOT * (1 - Math.cos(12 * k * RAD)), dy: p1.dy - FOOT * Math.sin(Math.abs(12 * k) * RAD) };
  const hold = 1 - u(t, 0, 0.25);
  return {
    x,
    y,
    dx: dir * 20 * (1 - p) + dir * r * Math.sin(sw) + p0.dx * hold,
    dy: -r * (1 - Math.cos(sw)) + p0.dy * hold,
    lean: dir * (12 * k + 360 * turns * t ** 1.1),
    squash: 1.1 + 0.06 * Math.sin(t * 9),
    s: lerp(1, 0.7, p),
    pose: 'jump',
    aL: 135 + 30 * Math.sin(f * 1.3),
    aR: 135 + 30 * Math.cos(f * 1.3),
    face: { eyes: t < 0.25 ? 'wide' : 'spiral', brows: 'up' },
    lift: Math.max(0, from[1] - y),
  };
}

// ───────── 踩空 ─────────
export type MissOpt = {
  /** 走过边沿的那一帧 */
  at: number;
  /** 边沿:x = 地面到这儿为止,y = 地面 */
  edge: Vec;
  /** 掉下去多深(世界像素) */
  drop: number;
  dir?: 1 | -1;
  /** 走出边沿多远才停(世界像素)、悬着几帧、掉几帧 */
  out?: number;
  hang?: number;
  fall?: number;
};
/** 踩空里开始往下掉的那一帧、落到底的那一帧(扬尘、音效用) */
export const missFall = (o: MissOpt) => o.at + 6 + (o.hang ?? 22);
export const missLanded = (o: MissOpt) => missFall(o) + (o.fall ?? 9);
/** 踩空:没看路走出边沿 → 悬在半空还迈了两步 → 低头看 → 愣住冒汗 → 往上一缩,掉下去,落到 edge 下面 drop 深的地方 */
export function missStep(f: number, o: MissOpt): Act {
  const { at, edge, drop, dir = 1, out = 56, hang = 22, fall = 9 } = o;
  const v = out / 6;
  const flip = dir < 0 ? true : undefined;
  const xAt = (g: number) => edge[0] + dir * v * (Math.max(at - 10, Math.min(at + 6, g)) - at);
  const stride = (g: number) => ((v * (g - at)) / 18) * Math.PI;
  const h0 = at + 6;
  const tf = missFall(o);
  const tl = missLanded(o);
  if (f < at - 10) return { x: xAt(f), y: edge[1], flip };
  if (f < h0) return { x: xAt(f), y: edge[1], flip, pose: 'walk', phase: stride(f), look: [3, -2], lean: 2, face: { eyes: 'happy' } };
  const x = xAt(h0);
  if (f < tf) {
    const w = f - h0;
    // 悬着:还在迈步 → 停下低头 → 愣住 → 往上一缩
    if (w < 5) return { x, y: edge[1], flip, pose: 'walk', phase: stride(f), look: [3, -2], face: { eyes: 'happy' } };
    if (w < 10) return { x, y: edge[1], flip, pose: 'stand', phase: 0, look: [0, 5], face: { eyes: 'dot', brows: 'up' } };
    const c = sineIO(u(f, tf - 3, 3));
    // 愣了几帧才反应过来:四条腿在半空乱蹬(踩不着东西)
    const pan = u(f, tf - 9, 4);
    const sw = Math.sin(f * 2.4);
    return {
      x,
      y: edge[1],
      flip,
      pose: 'stand',
      phase: 0,
      legSwing: LEGX.map((_, i) => (i % 2 ? 1 : -1) * 6 * pan * sw),
      legLift: LEGX.map((_, i) => 6 * pan * Math.max(0, (i % 2 ? 1 : -1) * sw)),
      dx: jit(f, 2, 2) * 1.6,
      dy: -6 * c,
      squash: 1 + 0.08 * c,
      aL: 12 + 60 * c,
      aR: 12 + 60 * c,
      face: { eyes: c > 0.3 ? 'wide' : 'tiny', brows: 'worry' },
      above: <KeMark kind="sweat" k={u(w, 10, 4)} c={5} />,
    };
  }
  if (f < tl) {
    const t = (f - tf) / fall;
    return { x, y: edge[1] + drop * quadIn(t), flip, dy: -6 * (1 - t), pose: 'jump', squash: 1.08 + 0.2 * t, aL: lerp(72, 165, u(t, 0, 0.4)), aR: lerp(72, 165, u(t, 0, 0.4)), face: { eyes: 'wide', brows: 'up' }, look: [0, 4] };
  }
  const w = f - tl;
  if (w > 44) return { x, y: edge[1] + drop, flip };
  const arms = lerp(165, 12, sineIO(u(w, 1, 7)));
  return { x, y: edge[1] + drop, flip, squash: 1 - 0.36 * Math.exp(-0.25 * w) * Math.cos(0.5 * w), aL: arms, aR: arms, face: { eyes: w < 12 ? 'x' : w < 32 ? 'spiral' : undefined } };
}

// ───────── 挂在边上 ─────────
export type HangOpt = {
  at: number;
  until?: number;
  /** 两只手扒着的那一点(边沿上,世界坐标) */
  edge: Vec;
  s?: number;
  /** 晃多大(度) */
  sway?: number;
  /** 这一帧右手滑脱一下再抓回去(不给就不滑) */
  slip?: number;
};
/** 挂在边上:at → until 两手扒着 edge 不动,身子吊在下面像钟摆一样晃,两脚乱蹬;刚挂上时坠一下、晃得大,慢慢小下来 */
export function hangOn(f: number, o: HangOpt): Act | null {
  const { at, until = Infinity, edge, s = 1, sway = 9, slip } = o;
  if (f < at || f > until) return null;
  const w = f - at;
  const sl = slip !== undefined && f >= slip ? f - slip : -1;
  const kick = sl >= 0 ? 10 * Math.exp(-0.12 * sl) * Math.sin(0.45 * sl) : 0;
  const th = sway * (0.5 + 0.8 * Math.exp(-0.06 * w)) * Math.sin(0.2 * w) + kick;
  const ph = w * 0.42;
  // run 姿势自带的起伏、前倾、落地一压都抵掉,手才不会离开边沿
  const land = Math.pow(Math.max(0, Math.cos(ph * 2)), 6);
  const q = 1.05 + 0.1 * Math.exp(-0.2 * w) * Math.cos(0.6 * w) + 0.02 * Math.sin(0.4 * w);
  const [x, y] = fromHands(edge, th, q * (1 - 0.08 * land), s);
  const slipping = sl >= 0 && sl < 16;
  const look = w % 46 > 30;
  return {
    x,
    y: y + s * (9 * Math.abs(Math.sin(ph)) - 5),
    squash: q,
    lean: th - 8 - 2 * Math.sin(ph * 2),
    pose: 'run',
    phase: ph,
    aL: 165,
    aR: slipping ? poses(sl, [[0, 165], [3, 70], [9, 50], [13, 172], [16, 165]]) : 165,
    look: [0, look || slipping ? 5 : 0],
    face: { eyes: slipping || look ? 'wide' : 'squeeze', brows: 'worry' },
  };
}

// ───────── 荡过去 ─────────
export type SwingOpt = {
  /** 脚离开起点的那一帧 */
  at: number;
  /** 绳子拴在哪 */
  pivot: Vec;
  /** 起点、落点(脚) */
  from: Vec;
  to: Vec;
  /** 荡一趟几帧、松手后飞几帧 */
  dur?: number;
  air?: number;
  s?: number;
  /** 荡到对面多高(1 = 和起点一样高) */
  reach?: number;
};
const swingGeo = (o: SwingOpt) => {
  const s = o.s ?? 1;
  const dur = o.dur ?? 32;
  const hx = o.from[0] - o.pivot[0];
  const hy = o.from[1] - HAND * s - o.pivot[1];
  const phi0 = Math.atan2(hx, hy);
  const phi1 = -phi0 * (o.reach ?? 0.9);
  const rel = o.at + dur * 0.86;
  return { s, dur, L: Math.hypot(hx, hy), phi0, phi1, rel, phiRel: lerp(phi0, phi1, sineIO(0.86)), air: o.air ?? 9 };
};
/** 荡过去里松手的那一帧、落地的那一帧 */
export const swingRelease = (o: SwingOpt) => swingGeo(o).rel;
export const swingLanded = (o: SwingOpt) => swingGeo(o).rel + swingGeo(o).air;
/** 起荡前蹲下去几成(脚踩在起点不动):at − 10 开始蹲,at − 4 蹲到底,at 蹬直 */
const swingCrouch = (f: number, o: SwingOpt) => poses(f, [[o.at - 10, 0], [o.at - 4, 1], [o.at, 0]]);
const crouchLeg = (cr: number) => 1 - 0.55 * cr;
const crouchQ = (cr: number) => 1 - 0.1 * cr;
/** 绳头这一帧在哪(画绳子用):起荡前跟着蹲下去的手,荡的时候跟着手,松手后自己晃回去慢慢停 */
export const swingRope = (f: number, o: SwingOpt): Vec => {
  const g = swingGeo(o);
  if (f < o.at) {
    const cr = swingCrouch(f, o);
    return [o.from[0], o.from[1] - g.s * (HAND - LEG * (1 - crouchLeg(cr))) * crouchQ(cr)];
  }
  const w = f - g.rel;
  const phi = w < 0 ? lerp(g.phi0, g.phi1, sineIO((f - o.at) / g.dur)) : g.phiRel * Math.exp(-0.035 * w) * Math.cos(0.17 * w);
  return [o.pivot[0] + g.L * Math.sin(phi), o.pivot[1] + g.L * Math.cos(phi)];
};
const swingBody = (f: number, o: SwingOpt) => {
  const g = swingGeo(o);
  const dir = Math.sign(o.to[0] - o.from[0]) || 1;
  const t = (f - o.at) / g.dur;
  const H = swingRope(f, o);
  // 身子绕着抓绳的手转:一蹬,脚先甩到前面(整个身子从起点平台外侧让出去)→ 过最低点时竖直 →
  //  快到对面时上身先到、脚拖在后面(从对面平台外侧上来),松手后脚才收到身子底下。前后两半是镜像的
  //  (角度是按「身子侧边不蹭到平台角」算出来的:荡到最低点前后各两成时间里才换边)
  const kick = outQuad(u(f, o.at, 6)) * (1 - sineIO(u(t, 0.32, 0.2)));
  const arrive = sineIO(u(t, 0.48, 0.2));
  const deg = -dir * 58 * (kick - arrive);
  // 腿:蹬完马上收起来,过了平台再放下;到对面再收一次
  const leg = 1 - 0.5 * Math.max(u(f, o.at, 2) * (1 - sineIO(u(t, 0.3, 0.2))), sineIO(u(t, 0.5, 0.2)));
  const q = 1 + 0.06 * Math.sin(Math.PI * clamp01(t));
  const [x, y] = fromHands(H, deg, q, g.s, LEG * (1 - leg));
  return { x, y, deg, q, leg };
};
/**
 * 荡过去:两手举起抓住绳头 → 脚踩着起点往下一蹲(绳头跟着手下去)→ at 蹬直、脚往前一甩荡出去,吊在绳上划一道弧(中间最快)
 *   → 快到头上身先到、松手飞一小段,脚收到身子底下 → 落在 to 压一下站稳。绳子用 <Rope from={pivot} to={swingRope(f, o)} /> 画。
 *   平台边沿放在 from / to 靠里那只脚的脚尖处(离脚底中心 36 × s),身子就不会穿过平台;reach 给 1 时两边一样高、最干净。
 */
export function swingAcross(f: number, o: SwingOpt): Act {
  const { at, from, to } = o;
  const g = swingGeo(o);
  const dir = Math.sign(to[0] - from[0]) || 1;
  if (f < at - 16) return { x: from[0], y: from[1] };
  if (f < at) {
    const up = lerp(12, 165, sineIO(u(f, at - 16, 6)));
    const cr = swingCrouch(f, o);
    return { x: from[0], y: from[1], legLen: crouchLeg(cr), squash: crouchQ(cr), pose: 'stand', phase: 0, aL: up, aR: up, look: [dir * 3, cr > 0.3 ? 3 : -3], face: { eyes: cr > 0.5 ? 'squeeze' : 'dot', brows: 'firm' } };
  }
  const swingLegs = (k: number): Act => ({ legLen: k, legSwing: LEGX.map(() => dir * 5 * (1 - k) * 2) });
  if (f < g.rel) {
    const b = swingBody(f, o);
    const t = (f - at) / g.dur;
    return { x: b.x, y: b.y, lean: b.deg, squash: b.q, ...swingLegs(b.leg), pose: 'stand', phase: 0, aL: 165, aR: 165, look: [dir * 3, 2], face: { eyes: t > 0.25 ? 'happy' : 'wide' } };
  }
  const tl = g.rel + g.air;
  const b = swingBody(g.rel, o);
  if (f < tl) {
    const t = (f - g.rel) / g.air;
    const [x, y] = arcPoint([b.x, b.y], to, t, 26 * g.s);
    return { x, y, lean: lerp(b.deg, 0, sineIO(t)), squash: lerp(b.q, 1.08, t), ...swingLegs(lerp(b.leg, 1, t)), pose: 'stand', phase: 0, aL: lerp(165, 120, t), aR: lerp(165, 120, t), look: [dir * 3, 4], face: { eyes: 'wide' } };
  }
  const w = f - tl;
  if (w > 32) return { x: to[0], y: to[1] };
  const arms = lerp(120, 12, sineIO(u(w, 0, 8)));
  return { x: to[0], y: to[1], squash: 1 - 0.28 * Math.exp(-0.25 * w) * Math.cos(0.5 * w), lean: dir * 7 * Math.exp(-0.2 * w) * Math.cos(0.45 * w), aL: arms, aR: arms, face: { eyes: w < 16 ? 'happy' : undefined } };
}

/** 绳子:从 from(拴的地方)到 to(绳头)一串小方块,拴的地方一个钉 */
export const Rope: React.FC<{ from: Vec; to: Vec; s?: number; color?: string }> = ({ from, to, s = 1, color = '#d8b98a' }) => {
  const L = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const n = Math.max(2, Math.round(L / (6 * s)));
  const c = 4 * s;
  return (
    <g>
      {Array.from({ length: n + 1 }, (_, i) => (
        <rect key={i} x={lerp(from[0], to[0], i / n) - c / 2} y={lerp(from[1], to[1], i / n) - c / 2} width={c} height={c} fill={i % 2 ? '#b89766' : color} />
      ))}
      <rect x={from[0] - 5 * s} y={from[1] - 5 * s} width={10 * s} height={10 * s} fill="#8b8f99" />
    </g>
  );
};

// ───────── 被压扁 ─────────
export type FlattenOpt = {
  /** 东西砸到头的那一帧 */
  at: number;
  /** 压着几帧 */
  hold?: number;
  /** 压到几成高(0.2 = 一张饼) */
  flat?: number;
};
/** 压着的东西该拿走的那一帧(再过 2 帧他弹回来) */
export const flattenUp = (o: FlattenOpt) => o.at + (o.hold ?? 30);
/** 这一帧身子的高矮(1 = 原样) */
export const flattenSquash = (f: number, o: FlattenOpt) => {
  const { at, flat = 0.2 } = o;
  const rel = flattenUp(o) + 2;
  if (f < at) return poses(f, [[at - 8, 1], [at - 3, 0.93]]);
  if (f < at + 2) return lerp(0.93, flat - 0.05, (f - at) / 2);
  if (f < rel) return flat - 0.05 * Math.exp(-0.45 * (f - at - 2)) * Math.cos(f - at - 2);
  return 1 - (1 - flat) * Math.exp(-0.26 * (f - rel)) * Math.cos(0.6 * (f - rel));
};
/** 这一帧头顶离脚底多高(本地单位,乘 s 是世界像素):压着他的东西底边放这儿 */
export const flattenTop = (f: number, o: FlattenOpt) => TOP * flattenSquash(f, o);
/** 被压扁:抬头看见、举手一挡 → at 两帧拍成一张饼(压过头一点再稳住)→ 东西拿走后弹回来冲过头,晃几下、眼冒金星 */
export function flatten(f: number, o: FlattenOpt): Act | null {
  const { at } = o;
  const rel = flattenUp(o) + 2;
  if (f < at - 8 || f > rel + 50) return null;
  const squash = flattenSquash(f, o);
  if (f < at) {
    const arms = 12 + 120 * sineIO(u(f, at - 8, 6));
    return { squash, aL: arms, aR: arms, look: [0, -5], face: { eyes: 'wide', brows: 'up' } };
  }
  if (f < rel) return { squash, aL: 12, aR: 12, face: { eyes: 'x' } };
  const w = f - rel;
  const flop = 12 + 60 * Math.exp(-0.2 * w) * Math.abs(Math.sin(0.5 * w));
  return { squash, lean: 11 * Math.exp(-0.09 * w) * Math.sin(0.42 * w), aL: flop, aR: flop, face: { eyes: w < 30 ? 'spiral' : undefined } };
}
/** 秤砣:原点 = 底边中点(世界坐标) */
export const Weight: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <Bits rows={['....XXXX....', '....X..X....', '..XXXXXXXX..', '.XXWXXXXXXX.', '.XXWXXXXXXX.', 'XXXWXXXXXXXX', 'XXXXXXXXXXXX', 'DDDDDDDDDDDD']} c={8 * s} fills={{ X: '#5b6478', W: '#9aa5bd', D: '#434a5c' }} cx={x} cy={y} />
);

// ───────── 冻住 ─────────
export type FreezeOpt = {
  /** 脚下开始结冰的帧 */
  at: number;
  /** 冰爬到头顶用几帧、冻住几帧(最后 12 帧在里面挣) */
  rise?: number;
  hold?: number;
};
/** 冰壳碎掉的那一帧 */
export const freezeBreak = (o: FreezeOpt) => o.at + (o.rise ?? 24) + (o.hold ?? 30);
/** 冰爬到多高(0 脚底,1 没过头顶) */
export const freezeLevel = (f: number, o: FreezeOpt) => (f >= freezeBreak(o) ? 0 : sineIO(u(f, o.at, o.rise ?? 24)));
/** 碎之前在冰里挣的那几帧,左右晃多少(本地单位;冰壳跟着一起晃) */
const freezeShake = (f: number, o: FreezeOpt) => {
  const st = u(f, freezeBreak(o) - 12, 12);
  return f >= freezeBreak(o) ? 0 : Math.sin(f * 2.6) * 4 * st * st;
};
/** 冻住:低头看见脚下结冰 → 冰从脚往上爬,缩着手发抖,抖得越来越小 → 整个僵住瞪着眼 → 在里面挣,越晃越大 → 冰壳碎掉,手一甩,打几个哆嗦。冰用 <IceShell> 画在他上面 */
export function freeze(f: number, o: FreezeOpt): Act | null {
  const { at } = o;
  const brk = freezeBreak(o);
  if (f < at || f > brk + 34) return null;
  if (f < brk) {
    const L = freezeLevel(f, o);
    const st = u(f, brk - 12, 12);
    const shiver = (1 - L) * u(f, at, 5);
    const hug = 12 + 34 * sineIO(u(f, at + 2, 8));
    return {
      pose: 'stand',
      phase: 0,
      dx: jit(f, 3, 2) * 5 * shiver + freezeShake(f, o),
      lean: jit(f, 4, 2) * 4 * shiver,
      squash: 1 - 0.05 * sineIO(u(f, at, 8)) * (1 - st) + 0.04 * st * Math.sin(f * 1.3),
      aL: hug,
      aR: hug,
      look: [0, f < at + 7 ? 5 : 0],
      face: { eyes: f < at + 7 ? 'wide' : L < 0.62 || st > 0.25 ? 'squeeze' : 'wide', brows: f < at + 7 ? 'up' : 'worry' },
    };
  }
  const w = f - brk;
  const brr = Math.max(0, 1 - w / 24);
  const arms = poses(w, [[0, 46], [3, 128], [11, 12]]);
  return { squash: 1 + 0.2 * Math.exp(-0.3 * w) * Math.cos(0.8 * w), dx: jit(f, 5, 2) * 4 * brr, aL: arms, aR: arms, face: { eyes: w < 5 ? 'squeeze' : undefined, brows: w < 24 ? 'worry' : undefined } };
}
const ICE = '#a9dcff';
const CRACKS: Vec[][] = [
  [[-0.1, 0.95], [0.08, 0.72], [-0.12, 0.55], [0.1, 0.36], [-0.02, 0.18]],
  [[0.08, 0.72], [0.34, 0.62], [0.52, 0.7]],
  [[-0.12, 0.55], [-0.4, 0.46], [-0.58, 0.3]],
  [[0.1, 0.36], [0.42, 0.26]],
];
/** 冰壳:x / y = 小克脚底,s 和他一样大;画在小克上面。一列一列从地面往上长,挣的时候裂开,碎的时候炸成一片冰碴往下掉 */
export const IceShell: React.FC<{ f: number; o: FreezeOpt; x: number; y: number; s?: number }> = ({ f, o, x, y, s = 1 }) => {
  const brk = freezeBreak(o);
  const W = 136 * s;
  const H = 90 * s;
  if (f < o.at || f > brk + 22) return null;
  if (f >= brk) {
    const w = f - brk;
    return (
      <g>
        {Array.from({ length: 18 }, (_, i) => {
          const ox = (rand(i * 3.7) - 0.5) * W;
          const oy = -rand(i * 5.1 + 2) * H;
          const c = (8 + 12 * rand(i * 1.9)) * s * (1 - w / 30);
          const px = x + ox + ox * 0.11 * w;
          const py = y + oy + (oy + H * 0.5) * 0.05 * w - 5 * s * w + 0.42 * s * w * w;
          return <rect key={i} x={px - c / 2} y={Math.min(py, y) - c / 2} width={c} height={c} fill={i % 3 ? ICE : '#eaf6ff'} opacity={0.9 * (1 - w / 22)} transform={`rotate(${w * (20 + 30 * rand(i))} ${px} ${Math.min(py, y)})`} />;
        })}
      </g>
    );
  }
  const L = freezeLevel(f, o);
  const st = u(f, brk - 12, 12);
  const cols = 17;
  const cw = W / cols;
  return (
    <g transform={`translate(${freezeShake(f, o) * s} 0)`}>
      {Array.from({ length: cols }, (_, i) => {
        const edge = Math.min(i, cols - 1 - i);
        const full = H - (edge === 0 ? 18 : edge === 1 ? 8 : 0) * s - (rand(i * 2.9) > 0.6 ? 6 * s : 0);
        const h = Math.floor(Math.min(full, Math.max(0, L * (H + 16 * s) - rand(i * 1.9) * 16 * s)) / (4 * s)) * 4 * s;
        if (h <= 0) return null;
        const cx = x + (i - cols / 2) * cw;
        return (
          <g key={i}>
            <rect x={cx - 0.2} y={y - h} width={cw + 0.4} height={h} fill={edge === 0 ? '#d4eeff' : ICE} opacity={edge === 0 ? 0.7 : 0.5} />
            <rect x={cx - 0.2} y={y - h} width={cw + 0.4} height={4 * s} fill="#eaf6ff" opacity={0.85} />
            {i === 2 || i === 3 ? <rect x={cx} y={y - h * 0.82} width={cw * 0.6} height={h * (i === 2 ? 0.5 : 0.22)} fill="#ffffff" opacity={0.55} /> : null}
          </g>
        );
      })}
      <rect x={x - W * 0.62} y={y - 3 * s} width={W * 1.24 * L} height={5 * s} fill="#d4eeff" opacity={0.8} />
      {st > 0
        ? CRACKS.map((c, i) => {
            const n = Math.ceil(clamp01(st * 1.4 - i * 0.12) * (c.length - 1));
            if (n < 1) return null;
            return <polyline key={i} points={c.slice(0, n + 1).map(([a, b]) => `${x + a * W * 0.5},${y - b * H}`).join(' ')} fill="none" stroke="#ffffff" strokeWidth={3 * s} strokeLinejoin="miter" />;
          })
        : null}
    </g>
  );
};

// ───────── 触电 ─────────
export type ZapOpt = {
  /** 电到的那一帧、电几帧 */
  at: number;
  dur?: number;
};
/** 电停的那一帧(开始冒烟) */
export const zapEnd = (o: ZapOpt) => o.at + (o.dur ?? 24);
/** 触电这一帧身子的高矮、离地、左右抖、歪多少(火花和炸起来的毛跟着身子走) */
const zapBody = (f: number, o: ZapOpt) => {
  const end = zapEnd(o);
  if (f < o.at) return { squash: 1, up: 0, dx: 0, lean: 0 };
  if (f < end) return { squash: 1.22, up: 6, dx: jit(f, 1) * 8, lean: jit(f, 2) * 12 };
  const w = f - end;
  return { squash: poses(w, [[0, 1.22], [5, 0.74], [9, 0.82], [32, 0.8], [46, 1]]), up: 6 * (1 - u(w, 0, 3)), dx: 0, lean: 7 * Math.sin(0.22 * w) * Math.exp(-0.035 * w) * (1 - u(w, 36, 14)) };
};
/** 触电:at 一下子绷得笔直、离地,手脚一帧一个样地乱抖,眼睛一会儿瞪一会儿打叉 → 电停了整个软下去,晕乎乎晃一阵再缓过来。火花、炸毛、冒烟用 <ZapFx> 画在他上面 */
export function zap(f: number, o: ZapOpt): Act | null {
  const { at } = o;
  const end = zapEnd(o);
  if (f < at || f > end + 50) return null;
  const b = zapBody(f, o);
  if (f < end) {
    const n = Math.floor((f - at) / 2);
    return {
      squash: b.squash,
      dy: -b.up,
      dx: b.dx,
      lean: b.lean,
      pose: n % 2 ? 'jump' : 'stand',
      phase: 0,
      aL: n % 2 ? 150 : 95,
      aR: n % 2 ? 95 : 150,
      face: { eyes: Math.floor((f - at) / 3) % 2 ? 'x' : 'wide', brows: 'up' },
      lift: b.up,
    };
  }
  const w = f - end;
  return { squash: b.squash, dy: -b.up, lean: b.lean, aL: 12, aR: 12, face: { eyes: w < 30 ? 'spiral' : w < 44 ? 'line' : undefined } };
}
/** 触电的特效:电的时候身边几道折线火花(两帧换一批)、身上的毛一根根炸起来;电停后毛慢慢塌下去,头顶冒几团烟。x / y = 小克脚底,画在他上面 */
export const ZapFx: React.FC<{ f: number; o: ZapOpt; x: number; y: number; s?: number }> = ({ f, o, x, y, s = 1 }) => {
  const end = zapEnd(o);
  if (f < o.at || f > end + 56) return null;
  const on = f < end;
  const b = zapBody(f, o);
  const w = f - end;
  const hair = on ? Math.min(1, (f - o.at) / 2) : Math.max(0, 1 - w / 34);
  const sx = 1 / Math.sqrt(b.squash);
  const top = TOP * b.squash;
  const n = Math.floor((f - o.at) / 2);
  const cy = y - (MID + b.up) * s;
  return (
    <g>
      {hair > 0 ? (
        <g transform={`translate(${x + b.dx * s} ${y - b.up * s}) scale(${s}) rotate(${b.lean} 0 ${-MID})`}>
          {Array.from({ length: 9 }, (_, i) => {
            const hx = (i - 4) * 10.5 * sx;
            const len = (9 + 13 * rand(i * 2.7)) * hair;
            return (
              <g key={i} transform={`translate(${hx} ${-top + 1}) rotate(${(i - 4) * 9})`}>
                <rect x={-2.5} y={-len} width={5} height={len} fill={KE_BODY} />
                <rect x={-2.5} y={-len} width={5} height={len * 0.35} fill="#7a4a3c" />
              </g>
            );
          })}
          {[-1, 1].flatMap((side) =>
            [0.36, 0.58, 0.8].map((v, i) => {
              const len = (7 + 9 * rand(i * 4.3 + side)) * hair;
              return (
                <g key={`${side}${i}`} transform={`translate(${side * 44 * sx} ${-top * v - 8}) rotate(${side * (i - 1) * -14})`}>
                  <rect x={side > 0 ? 0 : -len} y={-2.5} width={len} height={5} fill={KE_BODY} />
                  <rect x={side > 0 ? len * 0.65 : -len} y={-2.5} width={len * 0.35} height={5} fill="#7a4a3c" />
                </g>
              );
            }),
          )}
        </g>
      ) : null}
      {on
        ? Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2 + rand(n * 7.3 + i) * 1.2;
            const pts = Array.from({ length: 5 }, (_, j) => {
              const r = (62 + j * 17) * s;
              const off = j === 0 ? 0 : (rand(n * 3.1 + i * 5 + j) - 0.5) * 26 * s;
              return `${x + Math.cos(a) * r * 1.15 - Math.sin(a) * off},${cy + Math.sin(a) * r * 0.85 + Math.cos(a) * off}`;
            }).join(' ');
            return (
              <g key={i}>
                <polyline points={pts} fill="none" stroke="#ffd23c" strokeWidth={6 * s} strokeLinejoin="miter" strokeLinecap="square" />
                <polyline points={pts} fill="none" stroke="#fffbe0" strokeWidth={2 * s} strokeLinejoin="miter" strokeLinecap="square" />
              </g>
            );
          })
        : Array.from({ length: 6 }, (_, i) => {
            const t = (w - i * 5) / 28;
            if (t < 0 || t > 1) return null;
            const px = x + ((rand(i * 3.9) - 0.5) * 64 + Math.sin(w * 0.2 + i) * 6) * s;
            const py = y - (top + 6 + 52 * t) * s;
            const c = (9 + 11 * t) * s;
            return (
              <g key={i} opacity={(1 - t) * 0.8}>
                <rect x={px - c / 2} y={py - c / 2} width={c} height={c} fill="#8b8f99" />
                <rect x={px + c * 0.2} y={py - c * 0.9} width={c * 0.6} height={c * 0.6} fill="#a7abb5" />
              </g>
            );
          })}
    </g>
  );
};

// ───────── 被吸走 ─────────
export type SuckOpt = {
  /** 吸力开始的帧、脚被拔离地面的帧 */
  at: number;
  go: number;
  from: Vec;
  /** 吸口在哪 */
  to: Vec;
  /** 离地后飞几帧 */
  fly?: number;
  /** 拉多长 */
  k?: number;
};
/** 被吸走:at 起身子朝吸口歪过去,脚扒着地不放,四条腿被一下一下越扯越长 → 离吸口远的脚先撑不住,一只一只啪地脱开(每脱一只身子一窜)→ 只剩最后一只脚,那条腿扯到最长 → go 这只也松了,整条嗖地缩成一个点进了吸口,之后不画 */
export function sucked(f: number, o: SuckOpt): Act {
  const { at, go, from, to, fly = 7, k = 1 } = o;
  if (f < at) return { x: from[0], y: from[1] };
  const dxT = to[0] - from[0];
  const sgn = Math.sign(dxT) || 1;
  const aim = Math.max(-75, Math.min(75, Math.atan2(dxT, -(to[1] - (from[1] - MID))) / RAD));
  const pull = (c: number) => c * (0.8 + 0.2 * Math.cos(c * Math.PI * 6)); // 一下一下地拽,三下,一下比一下狠
  const degAt = (c: number) => aim * (0.14 + 0.36 * pull(c)) * sineIO(u(c, 0, 0.15));
  // 身子只拉长一点,主要是腿被扯长;只剩最后一只脚时那条腿再被扯长一截
  const long = (c: number) => 1 + 0.28 * k * pull(c);
  const legLong = (c: number) => 1 + 1.3 * k * pull(c) + 0.7 * k * quadIn(u(c, 0.84, 0.16));
  // 离吸口远的脚先脱开:第 n 只在这个进度啪地离地(最后一只 = go)
  const LET = [0.46, 0.66, 0.84];
  const order = sgn > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
  const legsAt = (c: number, deg: number, f0: number, all = false) => {
    const sy = long(c);
    const sx = 1 / Math.sqrt(sy);
    const lift = [0, 0, 0, 0];
    order.forEach((leg, n) => {
      // 还踩着地的脚:身子歪起来多高,这条腿就再伸长多少,脚底留在地上
      const reach = ((FOOT - Math.sign(deg) * LEGX[leg] * sx) * Math.tan(Math.abs(deg) * RAD)) / sy;
      const off = all ? 1 : n < 3 ? expoOut(u(c, LET[n], 0.05)) : 0;
      // 脱开的脚:一下缩回去半截,在半空蹬
      const free = LEG * legLong(c) * 0.5 + 2 * Math.sin(f0 * 1.3 + leg * 2);
      lift[leg] = lerp(-reach, free, off);
    });
    return lift;
  };
  // 每脱开一只脚,身子朝吸口那边一窜再被剩下的脚拽住
  const jolt = (c: number) => LET.reduce((n, r) => n + (c >= r ? Math.exp(-28 * (c - r)) * Math.cos(55 * (c - r)) : 0), 0);
  if (f < go) {
    const c = u(f, at, go - at);
    const deg = degAt(c) + sgn * 5 * jolt(c);
    const gone = LET.filter((r) => c >= r).length;
    const reachArm = 96 + 40 * pull(c) + 10 * Math.sin(f * 1.1);
    const flail = 40 + 30 * Math.sin(f * 1.4);
    return {
      x: from[0],
      y: from[1],
      lean: deg,
      leanFeet: true,
      squash: long(c) * (1 + 0.04 * jolt(c)),
      legLen: legLong(c),
      legLift: legsAt(c, deg, f),
      pose: 'stand',
      phase: 0,
      // 朝吸口那侧的手被吸得举起来,另一只往回划拉
      ...(sgn > 0 ? { aR: reachArm, aL: flail } : { aL: reachArm, aR: flail }),
      turn: -sgn * 0.5 * sineIO(u(c, 0.1, 0.2)),
      look: [-sgn * 2, 3],
      face: { eyes: c < 0.18 || gone >= 3 ? 'wide' : 'squeeze', brows: gone >= 3 ? 'up' : 'worry' },
    };
  }
  if (f >= go + fly) return { x: to[0], y: to[1], s: 0.1, opacity: 0 };
  const t = (f - go) / fly;
  const e = quadIn(t);
  const deg = lerp(degAt(1), aim, t);
  return {
    x: lerp(from[0], to[0], e),
    y: lerp(from[1], to[1], e),
    lean: deg,
    leanFeet: true,
    squash: lerp(long(1), long(1) + 0.4, t),
    legLen: lerp(legLong(1), 1.2, sineIO(t * 2)),
    legLift: legsAt(1, deg, f, true).map((v) => v * (1 - sineIO(t * 2))),
    s: lerp(1, 0.1, t ** 1.3),
    pose: 'stand',
    phase: 0,
    aL: 150,
    aR: 150,
    face: { eyes: 'wide', brows: 'up' },
    lift: Math.max(0, from[1] - lerp(from[1], to[1], e)),
  };
}
/** 吸力线:一圈短线不停地往 to 里收(越近越快越短)。ang = 吸口朝哪开(度,0 朝右、90 朝下),spread = 张多宽,r = 多远就开始吸,k = 0 不画 */
export const SuckLines: React.FC<{ f: number; to: Vec; ang?: number; spread?: number; r?: number; k?: number; n?: number; s?: number; color?: string }> = ({ f, to, ang = 90, spread = 60, r = 260, k = 1, n = 10, s = 1, color = '#dfe8f8' }) => {
  if (k <= 0.02) return null;
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const a = (ang + (rand(i * 2.3) - 0.5) * spread) * RAD;
        const cyc = (f * 0.055 * (0.7 + 0.6 * rand(i * 4.1)) + rand(i * 3)) % 1;
        const d = r * (1 - cyc) ** 1.6;
        const len = 10 * s + 46 * (d / r);
        const p = (m: number) => `${to[0] + Math.cos(a) * m},${to[1] + Math.sin(a) * m}`;
        return <polyline key={i} points={`${p(d)} ${p(d + len)}`} stroke={color} strokeWidth={3 * s} strokeLinecap="square" fill="none" opacity={Math.min(1, k) * Math.sin(Math.PI * cyc) * 0.7} />;
      })}
    </g>
  );
};

// ───────── 泄气 ─────────
export type DeflateOpt = {
  /** 第一口气漏出来的帧 */
  at: number;
  /** 漏几口、隔几帧一口 */
  puffs?: number;
  gap?: number;
  /** 这一帧重新鼓回来(不给就一直瘪着) */
  until?: number;
  /** 瘪到几成高 */
  flat?: number;
};
/** 每一口气漏出来的帧(画气、音效用) */
export const deflatePuffs = (o: DeflateOpt) => Array.from({ length: o.puffs ?? 4 }, (_, i) => o.at + i * (o.gap ?? 12));
/** 第 i 口气从哪边漏(+1 = 右边,左右轮着来) */
export const deflateSide = (i: number): 1 | -1 => (i % 2 ? -1 : 1);
/** 这一帧瘪了几成(0 原样,1 瘪到底;鼓回来时回到 0) */
export const deflateLevel = (f: number, o: DeflateOpt) => {
  const ts = deflatePuffs(o);
  const level = ts.reduce((n, t) => n + expoOut(u(f, t, 8)) / ts.length, 0);
  const up = o.until !== undefined ? poses(f, [[o.until, 0], [o.until + 5, 1.14], [o.until + 9, 0.95], [o.until + 14, 1]]) : 0;
  return { level, up, D: level * (1 - up) };
};
/** 瘪到底时整个人缩到几成大(只缩一点,瘪了还认得出是他) */
const DEFLATE_S = 0.14;
/**
 * 第 i 口气的漏气口在哪(本地单位,相对脚底中心:[往右多少, 往上多少];乘 s 加到小克的 x / y 上就是世界坐标)。
 *   口子在身子侧边、手下面一点,跟着他变矮变小。样张里 <AirPuffs> 就放这儿
 */
export const deflateHole = (i: number, o: DeflateOpt): Vec => {
  const t = deflatePuffs(o)[i];
  const { D } = deflateLevel(t + 2, o);
  const flat = o.flat ?? 0.7;
  const q = 1 - (1 - flat) * D;
  const sc = 1 - DEFLATE_S * D;
  return [deflateSide(i) * 44 * sc / Math.sqrt(q), 30 * q * sc];
};
/** 泄气:先微微一鼓 → 一口一口从身子侧边往外漏(左右轮着),每漏一口矮一截、被那口气顶得往另一边一窜一歪,手脚软下来,眼睛从瞪圆到一条线到闭上 → 瘪成矮墩墩、腿也软了的一团(还认得出是他);until 帧噗地鼓回原样 */
export function deflate(f: number, o: DeflateOpt): Act | null {
  const { at, until, flat = 0.7 } = o;
  const ts = deflatePuffs(o);
  if (f < at - 4 || (until !== undefined && f > until + 20)) return null;
  const { level, up, D } = deflateLevel(f, o);
  const pre = f < at ? Math.sin(Math.PI * 0.5 * u(f, at - 4, 4)) : Math.max(0, 1 - (f - at) / 3);
  // 每一口:头 2 帧被顶出去,再晃回来(往漏气口的反方向)
  const kick = ts.reduce((n, t, i) => n - deflateSide(i) * (f < t ? 0 : Math.exp(-0.28 * (f - t)) * Math.sin(Math.min(Math.PI / 2, (f - t) * 0.8) + Math.max(0, f - t - 2) * 0.5)), 0);
  const live = 1 - clamp01(up);
  const last = ts[ts.length - 1];
  const limp = clamp01(D);
  return {
    squash: (1 - (1 - flat) * D) * (1 + 0.05 * pre),
    s: 1 - DEFLATE_S * D,
    dx: 14 * kick * live,
    lean: 8 * kick * live,
    leanFeet: true,
    legLen: 1 - 0.4 * limp,
    aL: 12,
    aR: 12,
    look: [0, 3 * limp],
    face: D < 0.04 ? undefined : { eyes: f < at + 7 ? 'wide' : f > last + 5 && up <= 0 ? 'closed' : up > 0 ? 'wide' : 'line', brows: 'worry' },
  };
}
/** 一口气:at 帧从 (x, y) 朝 dir 喷出几颗小方块,越飞越慢、变大、变淡。k = 多大一口 */
export const AirPuffs: React.FC<{ f: number; at: number; x: number; y: number; dir?: 1 | -1; k?: number; s?: number; color?: string }> = ({ f, at, x, y, dir = 1, k = 1, s = 1, color = '#dfe8f8' }) => {
  const t = (f - at) / (12 + 6 * k);
  if (t < 0 || t > 1) return null;
  const e = expoOut(t);
  // 刚喷出来的头几帧:漏气口上一道直直的气柱,马上散成几团
  const jet = 1 - u(t, 0, 0.3);
  const jl = (16 + 46 * k * u(t, 0, 0.12)) * s;
  return (
    <g>
      {jet > 0 ? <rect x={dir > 0 ? x : x - jl} y={y - 4 * s * k} width={jl} height={8 * s * k} fill={color} opacity={0.9 * jet} /> : null}
      {Array.from({ length: 3 + Math.round(2 * k) }, (_, i) => {
        const sp = 0.5 + rand(i * 6.3 + at);
        const px = x + dir * (14 + 64 * k * sp) * e * s;
        const py = y + (rand(i * 2.9 + at) - 0.5) * 30 * k * e * s - 12 * t * s;
        const c = (7 + 12 * t) * s * (0.7 + 0.6 * rand(i + at)) * (0.7 + 0.3 * k);
        return <rect key={i} x={px - c / 2} y={py - c / 2} width={c} height={c} fill={color} opacity={(1 - t) * 0.85} />;
      })}
    </g>
  );
};

// ───────── 鼓起来 ─────────
export type InflateOpt = {
  /** 开始吸第一口气的帧 */
  at: number;
  /** 吸几口、隔几帧一口、憋几帧 */
  gulps?: number;
  gap?: number;
  hold?: number;
  /** 朝哪边吐 */
  dir?: 1 | -1;
  /** 胀多大 */
  k?: number;
};
/** 憋不住吐掉的那一帧(画那口气、音效用) */
export const inflateBlow = (o: InflateOpt) => o.at + (o.gulps ?? 3) * (o.gap ?? 9) + (o.hold ?? 20);
/** 这一帧胀到几成(0 原样,1 最圆;吐掉时会瘪过头一点) */
const inflateLevel = (f: number, o: InflateOpt) => {
  const { at, gulps = 3, gap = 9 } = o;
  const tb = inflateBlow(o);
  if (f >= tb) return poses(f, [[tb, 1], [tb + 3, -0.18], [tb + 8, 0.06], [tb + 14, 0]]);
  let b = 0;
  for (let i = 0; i < gulps; i++) {
    const w = f - (at + i * gap);
    if (w > 0) b += (1 - Math.exp(-0.55 * w) * Math.cos(0.9 * w)) / gulps;
  }
  return Math.min(1.08, b);
};
/** 鼓起来:先一缩 → 一口一口吸气,每吸一口大一圈、脚尖踮起来,脸憋红 → 憋着直抖,越抖越厉害 → 噗地吐掉,瘪过头、被自己那口气顶得往后一退,喘两下回原样 */
export function inflate(f: number, o: InflateOpt): Act | null {
  const { at, gulps = 3, gap = 9, dir = 1, k = 1 } = o;
  const tb = inflateBlow(o);
  if (f < at - 5 || f > tb + 30) return null;
  const B = inflateLevel(f, o);
  const full = clamp01(B);
  const pre = Math.sin(Math.PI * u(f, at - 5, 7));
  const base: Act = { s: 1 + 0.42 * k * B, squash: (1 + 0.22 * B) * (1 - 0.07 * pre), aL: 12 + 55 * full, aR: 12 + 55 * full, dy: -5 * full, lift: 5 * full };
  if (f < tb) {
    const holdAt = at + (gulps - 1) * gap + 6;
    const g = u(f, holdAt, tb - holdAt);
    return { ...base, dx: jit(f, 5) * 5 * g, lean: jit(f, 6) * 5 * g, face: { eyes: f < holdAt ? 'closed' : 'squeeze', brows: f < holdAt ? undefined : 'firm', blush: clamp01(B * 1.2) } };
  }
  const w = f - tb;
  const kick = Math.exp(-0.16 * w) * Math.cos(0.42 * w) * u(f, tb, 2);
  return { ...base, dx: -dir * 14 * kick, lean: -dir * 9 * kick, face: { eyes: w < 6 ? 'x' : w < 22 ? 'line' : undefined, blush: clamp01(1 - w / 16) } };
}

// ───────── 被弹起来 ─────────
export type SpringOpt = {
  /** 弹出去(脚离开弹簧)的那一帧 */
  at: number;
  /** 弹簧底座中点(地面) */
  x: number;
  y: number;
  /** 弹多高(世界像素)、在天上几帧、压到底用几帧 */
  h?: number;
  air?: number;
  load?: number;
  s?: number;
};
const SPRING_REST = 34;
const SPRING_MIN = 9;
/** 弹簧不受力时多高(世界像素):小克踩上来时脚落在 y − 这个数;他最晚 at − load 那一帧要落到上面 */
export const springRest = (o: SpringOpt) => SPRING_REST * (o.s ?? 1);
const springTimes = (o: SpringOpt) => {
  const air = o.air ?? 26;
  const t1 = o.at + air;
  const ta = t1 + Math.PI / 0.7;
  return { air, load: o.load ?? 10, t1, ta, t2: ta + Math.round(air * 0.42) };
};
/** 弹簧顶面这一帧多高(世界像素):被踩下去、弹开后自己颤、他落回来再压一下 */
const springTop = (f: number, o: SpringOpt) => {
  const s = o.s ?? 1;
  const R = SPRING_REST * s;
  const m = SPRING_MIN * s;
  const { load, t1, t2 } = springTimes(o);
  const c0 = f < o.at ? (m - R) * poses(f, [[o.at - load, 0], [o.at - 2, 1]], outQuad) : (m - R) * Math.exp(-0.32 * (f - o.at)) * Math.cos(0.85 * (f - o.at));
  const c1 = f < t1 ? 0 : -(R - m) * 0.85 * Math.exp(-0.22 * (f - t1)) * Math.sin(0.7 * (f - t1));
  const c2 = f < t2 ? 0 : -(R - m) * 0.4 * Math.exp(-0.25 * (f - t2)) * Math.sin(0.7 * (f - t2));
  return Math.max(m * 0.7, R + c0 + c1 + c2);
};
/** 弹簧和他这一帧的状态:top = 弹簧多高,feet = 他的脚离地多高(都是世界像素)。画弹簧用 <Spring h={springState(f, o).top} /> */
export const springState = (f: number, o: SpringOpt) => {
  const { air, t1, ta, t2 } = springTimes(o);
  const h = o.h ?? 220;
  const top = springTop(f, o);
  let feet = top;
  if (f >= o.at && f < t1) {
    const t = (f - o.at) / air;
    // 上去快(四成时间),顶上慢,下来越落越快
    const rise = t < 0.4 ? 1 - (1 - t / 0.4) ** 2.2 : 1 - ((t - 0.4) / 0.6) ** 2;
    feet = lerp(springTop(o.at, o), springTop(t1, o), t) + h * rise;
  } else if (f >= ta && f < t2) {
    const t = (f - ta) / (t2 - ta);
    feet = lerp(springTop(ta, o), springTop(t2, o), t) + h * 0.2 * 4 * t * (1 - t);
  }
  return { top, feet };
};
/** 被弹起来:站在弹簧上把它压到底(自己也压扁,瞪着眼往下看)→ at 嗖地拉长弹上天,手晚一拍甩上去,顶上飘一下 → 落回弹簧再压一次、小弹一下 → 跟着弹簧颤几下停稳 */
export function springUp(f: number, o: SpringOpt): Act {
  const { at, x } = o;
  const s = o.s ?? 1;
  const { air, load, t1, ta, t2 } = springTimes(o);
  const { feet } = springState(f, o);
  const base: Act = { x, y: o.y - feet, lift: feet / s };
  if (f < at - load) return base;
  if (f < at) {
    const c = outQuad(u(f, at - load, load - 2));
    return { ...base, squash: 1 - 0.3 * c, look: [0, 5], face: { eyes: c < 0.7 ? 'wide' : 'tiny', brows: 'up' } };
  }
  if (f < t1) {
    const t = (f - at) / air;
    const arms = lerp(12, 165, sineIO(u(t, 0.12, 0.33)));
    return {
      ...base,
      pose: 'jump',
      squash: t < 0.4 ? lerp(1.34, 1, u(t, 0, 0.4)) : 1 + 0.14 * u(t, 0.5, 0.5),
      lean: 5 * Math.sin(2 * Math.PI * t),
      aL: arms,
      aR: arms,
      look: [0, t < 0.4 ? -4 : 4],
      face: { eyes: t > 0.3 && t < 0.65 ? 'happy' : 'wide' },
    };
  }
  if (f < ta) {
    const w = f - t1;
    const arms = lerp(165, 60, u(w, 0, 4));
    return { ...base, squash: 1 - 0.3 * Math.sin(0.7 * w) * Math.exp(-0.1 * w), aL: arms, aR: arms, face: { eyes: 'squeeze' } };
  }
  if (f < t2) {
    const t = (f - ta) / (t2 - ta);
    return { ...base, pose: 'jump', squash: 1 + 0.08 * Math.abs(1 - 2 * t), aL: 60 + 50 * Math.sin(Math.PI * t), aR: 60 + 50 * Math.sin(Math.PI * t), face: { eyes: 'happy' } };
  }
  const w = f - t2;
  const arms = lerp(60, 12, sineIO(u(w, 0, 8)));
  return { ...base, squash: 1 - 0.16 * Math.exp(-0.25 * w) * Math.sin(0.7 * w), aL: arms, aR: arms, face: { eyes: w < 12 ? 'happy' : undefined } };
}
/** 弹簧:x / y = 底座中点(地面),h = 现在多高(世界像素) */
export const Spring: React.FC<{ x: number; y: number; h: number; s?: number; color?: string }> = ({ x, y, h, s = 1, color = '#aab4cc' }) => {
  const pl = 5 * s;
  const n = 6;
  const pts = Array.from({ length: n + 1 }, (_, i) => `${x + (i === 0 || i === n ? 0 : i % 2 ? -20 : 20) * s},${lerp(y - pl, y - h + pl, i / n)}`).join(' ');
  return (
    <g>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={5 * s} strokeLinejoin="miter" strokeLinecap="square" />
      <rect x={x - 32 * s} y={y - pl} width={64 * s} height={pl} fill="#7f8aa6" />
      <rect x={x - 30 * s} y={y - h} width={60 * s} height={pl} fill="#e0483a" />
    </g>
  );
};

// ───────── 地震 ─────────
export type QuakeOpt = {
  at: number;
  until: number;
  /** 晃多凶 */
  k?: number;
  s?: number;
};
const quakeEnv = (f: number, o: QuakeOpt) => Math.min(u(f, o.at, 6), 1 - u(f, o.until - 8, 8));
/** 地面这一帧晃到哪(世界像素):地面、地上别的东西都加上它 */
export const quakeShift = (f: number, o: QuakeOpt): Vec => {
  const e = quakeEnv(f, o) * (o.k ?? 1);
  return [e * (7 * Math.sin(f * 1.7) + 4 * Math.sin(f * 2.9 + 1)), e * 3 * Math.sin(f * 2.3)];
};
/** 地震:at → until 地面乱晃,脚跟着地面走,身子慢半拍东倒西歪(往哪边倒,另一边的手就举高找平衡),两脚倒腾着找站的地方;停了还晕着晃几下 */
export function quake(f: number, o: QuakeOpt): Act | null {
  const { at, until, k = 1, s = 1 } = o;
  if (f < at || f > until + 26) return null;
  const e = quakeEnv(f, o);
  const [gx, gy] = quakeShift(f, o);
  const w = f - at;
  const after = f - until;
  const deg = e * k * (13 * Math.sin(0.31 * w) + 5 * Math.sin(0.83 * w + 2)) - gx * 0.6 + (after > 0 ? 6 * Math.exp(-0.15 * after) * Math.sin(0.5 * after) : 0);
  const p = pin(deg);
  const armK = Math.min(u(f, at, 5), 1 - u(f, until, 10));
  const tilt = Math.max(-60, Math.min(60, deg * 3));
  return {
    dx: gx / s + p.dx,
    dy: gy / s + p.dy,
    lean: deg,
    pose: e > 0.2 ? 'walk' : 'stand',
    phase: w * 0.36,
    squash: 1 - 0.05 * Math.abs(Math.sin(f * 1.15)) * e,
    aL: 12 + (73 + tilt) * armK,
    aR: 12 + (73 - tilt) * armK,
    look: [Math.sign(deg) * 2, 2],
    face: after > 0 ? { eyes: 'spiral' } : { eyes: Math.abs(deg) > 11 ? 'squeeze' : 'wide', brows: 'worry' },
  };
}
/** 晃动的地面:一条地面线跟着 quakeShift 晃,上面几颗小石子被颠起来。x = 中点,y = 地面,w = 多宽 */
export const QuakeGround: React.FC<{ f: number; o: QuakeOpt; x: number; y: number; w: number; s?: number; color?: string }> = ({ f, o, x, y, w, s = 1, color = '#56648f' }) => {
  const [gx, gy] = quakeShift(f, o);
  const e = quakeEnv(f, o);
  return (
    <g transform={`translate(${gx} ${gy})`}>
      <rect x={x - w / 2} y={y} width={w} height={4 * s} fill={color} />
      {Array.from({ length: 7 }, (_, i) => {
        const c = (5 + 4 * rand(i * 2.1)) * s;
        const hop = Math.abs(Math.sin(f * (0.7 + 0.4 * rand(i)) + i * 2)) * (6 + 14 * rand(i * 5.3)) * e * s;
        return <rect key={i} x={x + (rand(i * 7.7) - 0.5) * w * 0.92 - c / 2} y={y - c - hop} width={c} height={c} fill={color} />;
      })}
    </g>
  );
};

// ───────── 脚被粘住 ─────────
export type StuckOpt = {
  /** 第一下开始拔的帧 */
  at: number;
  /** 拔几下、隔几帧一下(最后一下拔到头,绷不住弹回去) */
  pulls?: number;
  gap?: number;
  /** 想往哪边走 */
  dir?: 1 | -1;
  /** 拉多长 */
  k?: number;
};
/** 啪地弹回去的那一帧 */
export const stuckSnap = (o: StuckOpt) => o.at + (o.pulls ?? 3) * (o.gap ?? 22);
/** 这一帧拔到几成(负的 = 往下一蹲蓄力) */
const stuckPull = (f: number, o: StuckOpt) => {
  const { at, pulls = 3, gap = 22 } = o;
  if (f < at || f >= stuckSnap(o)) return 0;
  const i = Math.min(pulls - 1, Math.floor((f - at) / gap));
  const t = (f - at - i * gap) / gap;
  const A = 0.3 + (0.7 * (i + 1)) / pulls;
  return A * (i === pulls - 1 ? poses(t, [[0, 0], [0.15, -0.12], [0.6, 1], [1, 1.04]]) : poses(t, [[0, 0], [0.15, -0.12], [0.55, 1], [0.72, 0.95], [1, 0]]));
};
/** 脚被粘住:往下一蹲、朝 dir 使劲一拔,四只脚纹丝不动、腿被扯得老长(身子也拉长一点);松劲回来低头看脚 → 再拔,一下比一下长 → 最后一下绷到头直抖,啪地弹回去压成扁的,来回晃几下,眼冒金星 */
export function stuck(f: number, o: StuckOpt): Act | null {
  const { at, dir = 1, k = 1 } = o;
  const ts = stuckSnap(o);
  if (f < at || f > ts + 40) return null;
  if (f < ts) {
    const E = stuckPull(f, o);
    const hard = Math.max(0, E);
    const deg = dir * (26 * hard + jit(f, 7) * 3 * (hard > 0.9 ? 1 : 0));
    const lead = 12 + 100 * hard;
    const trail = 12 + 50 * hard;
    // 身子只拉长一点,主要是粘住的腿被扯长;四只脚都留在胶里(歪起来的那侧腿伸得更长)
    const sq = 1 + 0.22 * k * hard + 0.6 * Math.min(0, E);
    return {
      squash: sq,
      legLen: Math.max(0.4, 1 + 1.5 * k * hard + 2 * Math.min(0, E)),
      lean: deg,
      leanFeet: true,
      legLift: groundedLegs(deg, sq),
      ...(dir > 0 ? { aR: lead, aL: trail } : { aL: lead, aR: trail }),
      look: hard > 0.25 ? [dir * 3, -2] : [0, 5],
      face: hard > 0.25 ? { eyes: 'squeeze', brows: 'firm' } : { eyes: 'dot', brows: 'worry' },
    };
  }
  const w = f - ts;
  const back = 1.04 * k * Math.exp(-0.35 * w) * Math.cos(0.95 * w);
  const deg = dir * 27 * Math.exp(-0.3 * w) * Math.cos(0.8 * w);
  const sq = 1 + 0.22 * back - 0.2 * Math.exp(-0.3 * w) * Math.sin(Math.min(Math.PI, 0.9 * w));
  return { squash: sq, legLen: Math.max(0.35, 1 + 1.5 * back), lean: deg, leanFeet: true, legLift: groundedLegs(deg, sq), aL: 12 + 40 * Math.exp(-0.3 * w), aR: 12 + 40 * Math.exp(-0.3 * w), face: { eyes: w < 10 ? 'x' : w < 30 ? 'spiral' : undefined } };
}
/** 一滩胶:x / y = 小克脚底;画在小克上面,盖住脚 */
export const Goo: React.FC<{ x: number; y: number; s?: number; color?: string }> = ({ x, y, s = 1, color = '#8bd450' }) => (
  <Bits rows={['....XXXXXXX.XX.....', '..XXWWXXXXXXXXXX...', '.XXXXXXXXXXXXXXXXX.', 'XXXXXXXXXXXXXXXXXXX']} c={6 * s} fills={{ X: color, W: '#d9f7a6' }} cx={x} cy={y + 9 * s} />
);

// ───────── 一闪 ─────────
export type Blink2Opt = {
  /** 开始收成一条线的帧 */
  at: number;
  from: Vec;
  to: Vec;
  /** 中间消失几帧 */
  gap?: number;
};
/** 一闪里消失的那一帧、在另一头冒出来的那一帧(闪光、音效用) */
export const blink2Out = (o: Blink2Opt) => o.at + 4;
export const blink2In = (o: Blink2Opt) => o.at + 4 + (o.gap ?? 6);
/** 收成竖线:k = 0 原样,1 = 一条比人还高的细线(宽 5%) */
const sliver = (k: number): Act => ({ squash: Math.exp(Math.log(10) * k), s: Math.exp(Math.log(0.16) * k) });
/** 一闪:先往下一矮 → 三帧收成一条竖线,没了 → 隔 gap 帧在 to 从一条竖线弹开,冲过头矮胖一下再站稳 */
export function blink2(f: number, o: Blink2Opt): Act {
  const { at, from, to } = o;
  const out = blink2Out(o);
  const tin = blink2In(o);
  if (f < at - 5) return { x: from[0], y: from[1] };
  if (f < at) return { x: from[0], y: from[1], squash: 1 - 0.14 * Math.sin(Math.PI * 0.5 * u(f, at - 5, 5)), face: { eyes: 'closed' } };
  if (f < out) {
    const k = u(f, at, 3);
    const a = sliver(quadIn(k));
    return { x: from[0], y: from[1], s: a.s, squash: (a.squash ?? 1) * (1 - 0.14 * (1 - k)), face: { eyes: 'closed' } };
  }
  if (f < tin) return { x: to[0], y: to[1], opacity: 0 };
  const w = f - tin;
  if (w < 3) return { x: to[0], y: to[1], ...sliver(1 - expoOut(u(w, 0, 4))), face: { eyes: 'closed' } };
  const v = w - 3;
  if (v > 30) return { x: to[0], y: to[1] };
  return { x: to[0], y: to[1], squash: 1 - 0.2 * Math.exp(-0.28 * v) * Math.sin(0.8 * v), aL: 12 + 50 * Math.exp(-0.3 * v), aR: 12 + 50 * Math.exp(-0.3 * v), face: { eyes: v < 8 ? 'wide' : undefined } };
}
/** 闪光:at 帧在 (x, y) 一横一竖亮一下,横的往外张、竖的往里收。y 给身子中间的高度 */
export const BlinkSpark: React.FC<{ f: number; at: number; x: number; y: number; s?: number; color?: string }> = ({ f, at, x, y, s = 1, color = '#eaf6ff' }) => {
  const t = (f - at) / 8;
  if (t < 0 || t > 1) return null;
  const w = 100 * s * Math.sin(Math.PI * Math.sqrt(t));
  const h = 150 * s * (1 - t) ** 2;
  const c = 14 * s * (1 - t);
  return (
    <g opacity={1 - t * t}>
      <rect x={x - w / 2} y={y - 2 * s} width={w} height={4 * s} fill={color} />
      <rect x={x - 2 * s} y={y - h / 2} width={4 * s} height={h} fill={color} />
      <rect x={x - c / 2} y={y - c / 2} width={c} height={c} fill="#ffffff" />
    </g>
  );
};
