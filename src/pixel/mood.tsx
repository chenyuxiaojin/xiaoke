/**
 * 小克的情绪动作(15 个)。用法同 act.tsx:每个函数「帧号 f + 参数 → 一层 Act(或 null)」,交给 keAct 合成;每帧独立可算,不存帧间状态。
 *   叹气 sigh · 偷笑 giggle · 生气 fume · 害羞 shy · 哭 sob · 打哈欠 yawn · 打瞌睡 doze · 发抖 shiver
 *   得意 smug · 翻白眼 eyeRoll · 松一口气 relief · 恍然大悟 eureka · 生闷气 sulk · 倒吸一口气 gasp · 骄傲 proud
 * 参数只收时间点(帧号)和幅度方向;方向(dir / away / side)都是小克「本地」方向,小克转身(flip)后调用处自己换算。
 * 每个动作按 disney-animation-rule-skill 拆成 预备(反方向一点)→ 发力 → 冲过头 → 回落;身子高矮都以脚底为轴,脚不离原地(跺脚、蹦起来除外)。
 * 12-25 用上本体的新本事:捂嘴、捂眼、拍嘴、擦汗都是真的把手伸到身前(frontL / frontR);歪身一律脚钉地、另一侧的腿伸长够着地(feet());踮脚、腿软用腿长(legLen);躲开视线用侧脸(turn)。
 * 特效(那口气、火苗、眼泪、星星…)用 Bits 像素画法画,挂在 above 上:原点 = 头顶中心往上 10,向下为正,眼睛在 (±24, 34),脚底在 82。
 * Act 带不了的东西单独给(样张 MoodSheet.tsx 里有用法):
 *   fumeTint / shiverTint → 身子染色,摊在 <PixelKe {...p} {...fumeTint(f, o)} /> 上;
 *   sulkTurn → 转身和背影,用法同 work.tsx 的 turnTo。
 */
import React from 'react';
import { rand } from '../critter/critterCore';
import { poses } from '../poses';
import { type Act, bounce, clamp01, lerp, overshoot, sineIO } from './act';
import { Bits, type FrontHand, KE_BODY, KeMark, P } from './PixelKe';
import { turnTo } from './work';

type Vec = [number, number];
const u = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1, d));
const stepOf = (f: number, n: number) => Math.floor(f / n);
/** 站着时头顶、眼睛离脚底多高(本地单位) */
const HEAD = 72;
const EYE_H = 48;
/** above 不跟着身子压扁:身子高矮是 q 时,把贴在头上(h = HEAD)或脸上(h = EYE_H)的东西挪到位 */
const ride = (q: number, node: React.ReactNode, h = HEAD) => <g transform={`translate(0 ${h * (1 - q)})`}>{node}</g>;
/** above 也不跟着歪身:动作用了 leanFeet(歪向那侧的脚钉在地上)时,把贴在头上脸上的东西绕同一只脚转过去。foot = 脚底在 above 坐标里多低(站着 82,坐着 70) */
/**
 * 歪身、脚不离地:歪向那侧的脚钉住当轴(leanFeet),另一侧的几条腿伸长到刚好够着地(不然那边的脚会悬空)。
 * rot = 歪多少度(+ = 本地右边),q = 这一帧身子高矮。摊在动作返回的那一层里:{ ...feet(rot, q) }
 */
const feet = (rot: number, q = 1): Act => ({
  lean: rot,
  leanFeet: true,
  legLift: [-32, -16, 16, 32].map((c) => (-Math.abs(Math.sign(rot) * 36 - c) * Math.tan((Math.abs(rot) * Math.PI) / 180)) / q),
});
/** 伸到身前的手到位几成:a 帧起甩过去、d 帧冲过头 over、再 4 帧落稳在 1 */
const reach = (f: number, a: number, d = 4, over = 0.12) => poses(f, [[a, 0], [a + d, 1 + over], [a + d + 4, 1]]);
const tilt = (rot: number, node: React.ReactNode, foot = 82) => <g transform={`rotate(${rot} ${Math.sign(rot) * 36} ${foot})`}>{node}</g>;

// ───────── 特效色(小克自己的色用 KE_BODY) ─────────
const BREATH = '#eaf1ff';
const TEAR = '#8ecbff';
const TEAR_HI = '#eaf6ff';
const FIRE = { R: '#e8452c', O: '#ff8a2a', Y: '#ffd34d' };
const ANGRY = '#ff4d4d';
const GOLD = '#ffd34d';
const PALE = '#fff2b8';
const COLD = '#9fc4ff';

// ───────── 像素特效 ─────────

/** 一口气:t = 0..1,从 from 飘到 to(above 坐标),先是一小团、鼓成一朵、最后散开变淡 */
export const BreathPuff: React.FC<{ t: number; from: Vec; to: Vec; color?: string }> = ({ t, from, to, color = BREATH }) => {
  if (t <= 0 || t >= 1) return null;
  const e = 1 - (1 - t) ** 2;
  const rows = t < 0.3 ? ['.X.', 'XXX', '.X.'] : t < 0.7 ? ['.XX.', 'XXXX', '.XX.'] : ['X..X', '....', '.X..'];
  return (
    <g opacity={1 - t * t}>
      <Bits rows={rows} c={4.5} fills={{ X: color }} cx={lerp(from[0], to[0], e)} cy={lerp(from[1], to[1], e)} mid />
    </g>
  );
};

const FLAME_A = ['...R...', '...RR..', '..RRR..', '..ROR.R', 'R.ROORR', 'RRROORR', 'RROYORR', 'ROOYYOR', 'ROYYYOR', '.ROYOR.'];
const FLAME_B = FLAME_A.map((r) => [...r].reverse().join(''));
/** 头顶的火苗:k = 0..1 烧多旺(底边不动往上长),三帧换一次形状 */
export const Flame: React.FC<{ f: number; k: number; c?: number }> = ({ f, k, c = 4.5 }) => {
  if (k <= 0.02) return null;
  const lick = stepOf(f, 3) % 2;
  return (
    <g transform={`scale(${0.7 + 0.3 * k} ${k * (lick ? 1 : 0.9)})`}>
      <Bits rows={lick ? FLAME_A : FLAME_B} c={c} fills={FIRE} />
    </g>
  );
};

/** 青筋(漫画里生气的那个井字):k = 0..1 弹出来,pulse = 鼓一下 */
export const AngerVein: React.FC<{ k: number; pulse?: number; c?: number }> = ({ k, pulse = 0, c = 4 }) => {
  if (k <= 0.02) return null;
  return (
    <g transform={`scale(${k * (1 + 0.3 * pulse)})`}>
      <Bits rows={['.X.X.', 'XX.XX', '.....', 'XX.XX', '.X.X.']} c={c} fills={{ X: ANGRY }} mid />
    </g>
  );
};

/** 一颗闪的星星:k = 0..1 弹出来,big = 现在是大的那一下还是小的那一下 */
export const Twinkle: React.FC<{ k: number; big?: boolean; c?: number; color?: string }> = ({ k, big = true, c = 4, color = GOLD }) => {
  if (k <= 0.02) return null;
  const s = k >= 1 ? 1 : 1.3 * Math.sin((k * Math.PI) / 2) - 0.3 * k;
  return (
    <g transform={`scale(${s})`}>
      <Bits rows={big ? ['..X..', '..X..', 'XXXXX', '..X..', '..X..'] : ['.X.', 'XXX', '.X.']} c={c} fills={{ X: color }} mid />
    </g>
  );
};

/** 发抖的波浪线:身子两边各一条,两帧一换位 */
export const ShiverMarks: React.FC<{ f: number; k: number; color?: string }> = ({ f, k, color = BREATH }) => {
  if (k <= 0.05) return null;
  const odd = stepOf(f, 2) % 2 === 1;
  const rows = odd ? ['X.', '.X', 'X.', '.X'] : ['.X', 'X.', '.X', 'X.'];
  return (
    <g opacity={Math.min(1, k)}>
      {[-1, 1].map((d) => (
        <Bits key={d} rows={rows} c={4} fills={{ X: color }} cx={d * (60 + (odd ? 2 : 0))} cy={46} mid />
      ))}
    </g>
  );
};

/** 偷笑冒出来的小点:头两边各三颗,一拍亮一边 */
export const GiggleTicks: React.FC<{ f: number; k: number; beat?: number; color?: string }> = ({ f, k, beat = 5, color = PALE }) => {
  if (k <= 0.05) return null;
  const n = stepOf(f, beat);
  const d = n % 2 ? 1 : -1;
  const ph = (f - n * beat) / beat;
  return (
    <g opacity={k * (1 - ph * 0.7)}>
      {[[50, 22], [58, 10], [48, 0]].map(([x, y], i) => (
        <rect key={i} x={d * (x + 6 * ph) - 2.2} y={y - 5 * ph - 2.2} width={4.4} height={4.4} fill={color} />
      ))}
    </g>
  );
};

/** 吓一跳的三道短线:从头顶往外蹦出去、变淡。t = 0..1 */
export const GaspTicks: React.FC<{ t: number; color?: string }> = ({ t, color = PALE }) => {
  if (t <= 0 || t >= 1) return null;
  const e = 1 - (1 - t) ** 3;
  return (
    <g opacity={1 - t * t}>
      {[-38, 0, 38].map((a) => (
        <rect key={a} x={-2.2} y={-(8 + 16 * e) - 11} width={4.4} height={11} fill={color} transform={`rotate(${a} 0 30)`} />
      ))}
    </g>
  );
};

/** 灯泡亮起来的那圈光:五道短线,三帧一闪(原点 = 灯泡底边中点) */
export const BulbRays: React.FC<{ f: number; k: number; color?: string }> = ({ f, k, color = GOLD }) => {
  if (k <= 0.05) return null;
  const far = stepOf(f, 3) % 2 ? 4 : 0;
  return (
    <g opacity={Math.min(1, k)}>
      {[-100, -50, 0, 50, 100].map((a) => (
        <rect key={a} x={-2} y={-18 - 24 - far - 9} width={4} height={9} fill={color} transform={`rotate(${a} 0 -18)`} />
      ))}
    </g>
  );
};

const DROP = ['.X.', 'XWX', 'XXX'];
/** 掉眼泪:两只眼睛轮流掉,一滴走 beat 帧,越掉越快,落到脚边溅成两小点。q = 这一帧身子高矮(眼睛在哪) */
export const TearDrops: React.FC<{ f: number; at: number; until: number; beat?: number; q?: number }> = ({ f, at, until, beat = 14, q = 1 }) => {
  if (f < at || f > until + beat) return null;
  return (
    <g>
      {[-1, 1].map((d) => {
        const g = f - at - (d > 0 ? beat / 2 : 0);
        if (g < 0) return null;
        const n = Math.floor(g / beat);
        if (at + (d > 0 ? beat / 2 : 0) + n * beat > until) return null; // 收住以后不再掉新的
        const v = (g - n * beat) / beat;
        const x0 = d * 31;
        const y0 = 34 + EYE_H * (1 - q) + 10;
        if (v < 0.72) {
          const p = v / 0.72;
          return <Bits key={d} rows={DROP} c={3.2} fills={{ X: TEAR, W: TEAR_HI }} cx={x0 + d * 12 * p} cy={lerp(y0, 80, p * p)} mid />;
        }
        const s = (v - 0.72) / 0.28;
        return (
          <g key={d} opacity={1 - s}>
            {[-1, 1].map((e) => (
              <rect key={e} x={x0 + d * 12 + e * (3 + 9 * s) - 1.6} y={79 - 7 * Math.sin(Math.PI * s) - 1.6} width={3.2} height={3.2} fill={TEAR} />
            ))}
          </g>
        );
      })}
    </g>
  );
};

/** 甩掉的一滴汗:t = 0..1,从额头边往 dir 那边划一道弧飞出去 */
export const SweatFlick: React.FC<{ t: number; dir?: 1 | -1 }> = ({ t, dir = 1 }) => {
  if (t <= 0 || t >= 1) return null;
  return (
    <g opacity={1 - t * t}>
      <Bits rows={DROP} c={3.4} fills={{ X: TEAR, W: TEAR_HI }} cx={dir * (46 + 44 * t)} cy={14 - 26 * Math.sin(Math.PI * t * 0.9) + 30 * t * t} mid />
    </g>
  );
};

/** 叉腰的胳膊肘:给 holdL / holdR(原点 = 手)。手平放着不动,从手往下拐回腰上,中间留一格空。side = 哪只手,k = 0..1 拐出来 */
export const Akimbo: React.FC<{ side: 1 | -1; k?: number; color?: string }> = ({ side, k = 1, color = KE_BODY }) => {
  if (k <= 0.02) return null;
  const kk = clamp01(k);
  const tip = P * 0.6;
  return (
    <g transform={`scale(${side} 1)`} fill={color}>
      <rect x={tip - P} y={P - 0.3} width={P} height={P * 2 * kk + 0.3} />
      {kk > 0.5 ? <rect x={tip - P - P * 1.4 * u(kk, 0.5, 0.5)} y={P * 2} width={P * 1.4 * u(kk, 0.5, 0.5) + 0.3} height={P} /> : null}
    </g>
  );
};

// ───────── 动作 ─────────

/** 叹气:at 那一帧把气吐出去——之前先吸一口(身子、肩抬高),吐的时候肩一沉、身子瘪下去、吐出一小团气,再慢慢回来。dur = 吐完到站直几帧,dir = 气往哪边吐 */
export function sigh(f: number, o: { at: number; dur?: number; dir?: 1 | -1 }): Act | null {
  const { at, dur = 46, dir = 1 } = o;
  if (f < at - 10 || f > at + dur) return null;
  const q = poses(f, [[at - 10, 1], [at - 2, 1.07], [at, 1.07], [at + 7, 0.83], [at + 12, 0.87], [at + dur * 0.55, 0.86], [at + dur, 1]]);
  const drop = clamp01((1 - q) / 0.14);
  const lift = clamp01((q - 1) / 0.07);
  return {
    squash: q,
    ...feet(dir * 3 * drop, q),
    aL: 12 + 30 * lift,
    aR: 12 + 30 * lift,
    look: f < at ? [0, -3 * lift] : [dir * 2 * drop, 4 * drop],
    face: f < at ? { brows: 'worry' } : f < at + dur * 0.7 ? { eyes: 'closed', brows: 'worry' } : { eyes: 'line' },
    above: f >= at ? ride(q, <BreathPuff t={(f - at) / 22} from={[dir * 62, 50]} to={[dir * 104, 60]} />, EYE_H) : undefined,
  };
}

/** 偷笑:at 起先侧过脸往旁边瞄一眼(身子跟着抻高一点)→ 一只手甩到嘴上捂住(冲过头一点再落稳),身子缩着一抖一抖——四下一串、喘一拍再来,捂嘴的手跟着抖,另一只手一颠一颠;until 手放回去。beat = 一抖几帧,side = 哪只手捂 */
export function giggle(f: number, o: { at: number; until: number; beat?: number; side?: 'L' | 'R' }): Act | null {
  const { at, until, beat = 5, side = 'R' } = o;
  if (f < at - 4 || f > until + 10) return null;
  const d = side === 'R' ? 1 : -1;
  const glance = poses(f, [[at - 4, 0], [at - 1, 1], [at + 3, 1], [at + 8, 0.25]]) * (1 - sineIO(u(f, until, 8)));
  const k = f < until ? reach(f, at + 2, 4, 0.14) : 1 - sineIO(u(f, until, 8));
  const kk = clamp01(k);
  const t = f - at - 8;
  const on = t >= 0 && f < until;
  const burst = on ? (t % (beat * 6) < beat * 4 ? 1 : 0.2) : 0;
  const ph = on ? (t % beat) / beat : 0;
  const jig = burst * (ph < 0.4 ? ph / 0.4 : 1 - (ph - 0.4) / 0.6); // 快上慢下
  const q = (1 + 0.04 * glance * (1 - kk)) * (1 - 0.08 * kk) * (1 + 0.07 * jig);
  const free = 12 + (10 + 26 * jig) * kk;
  const hand: FrontHand = { to: [d * 4, -30 - 2 * jig], k, hand: [18, 18] };
  return {
    ...(side === 'R' ? { frontR: hand, aL: free } : { frontL: hand, aR: free }),
    squash: q,
    turn: -d * 0.42 * glance,
    look: [-d * 3 * glance * (1 - kk), 0],
    face: f < at + 6 ? { blush: 0.5 * kk } : { eyes: kk > 0.4 ? 'happy' : undefined, blush: 0.9 * kk },
    above: on && burst > 0.5 ? ride(q, <GiggleTicks f={t} k={kk} beat={beat} />) : undefined,
  };
}

export type FumeOpt = { at: number; until: number; gap?: number };
/** 生气时每一脚跺到地上的帧(给震动、扬尘、音效用) */
export const fumeHits = ({ at, until, gap = 9 }: FumeOpt) => Array.from({ length: Math.max(1, Math.floor((until - at - 6) / gap) + 1) }, (_, i) => at + 6 + i * gap);
const fumeK = (f: number, { at, until }: FumeOpt) => (f < until ? u(f, at - 10, 12) : 1 - sineIO(u(f, until, 10)));
/** 生气涨红的身子色:摊在 <PixelKe> 上 */
export const fumeTint = (f: number, o: FumeOpt) => ({ tint: FIRE.R, tintK: 0.5 * fumeK(f, o) });
/** 生气:at 之前憋着(压低、发抖、脸越来越红)→ at 爆发:身子一蹿、两手攥拳横出去、头顶起火 → 一脚一脚跺(隔 gap 帧一脚,帧号用 fumeHits 取)→ until 消气 */
export function fume(f: number, o: FumeOpt): Act | null {
  const { at, until } = o;
  if (f < at - 10 || f > until + 10) return null;
  const k = fumeK(f, o);
  let dy = 0;
  let hit = 0;
  let air = false;
  for (const h of fumeHits(o)) {
    const v = (f - (h - 4)) / 4;
    if (v > 0 && v < 1) {
      dy = -10 * Math.sin(Math.PI * v) * (1 - 0.25 * v);
      air = true;
    }
    const w = f - h;
    if (w >= 0 && w < 5) hit = Math.exp(-0.45 * w) * Math.cos(0.9 * w);
  }
  const hold = f < at ? u(f, at - 10, 8) : 0;
  const body = f < at ? 1 - 0.1 * hold : 1 + 0.12 * Math.exp(-0.3 * (f - at)) * Math.cos(0.6 * (f - at));
  const fists = f < at ? 12 + 16 * hold : f < until ? 12 + 78 * overshoot(f, at, 8, 0.2) - 34 * Math.max(0, hit) : lerp(90, 12, sineIO(u(f, until, 8)));
  const q = body * (1 - 0.18 * hit);
  return {
    dy,
    lift: -dy,
    pose: air ? 'jump' : undefined,
    squash: q,
    lean: f < at ? (rand(stepOf(f, 2) * 2.3) - 0.5) * 3 * hold : 0,
    aL: fists,
    aR: fists,
    face: { eyes: hit > 0.4 ? 'squeeze' : 'dot', brows: 'angry', blush: k },
    above: ride(q, <Flame f={f} k={f < at ? 0.25 * hold : k * Math.min(1.15, overshoot(f, at, 8, 0.15))} />),
  };
}

/** 害羞:at 被看到一愣(眼睛睁大)→ 脸扭到 away 那边、两只手甩上来捂住眼睛(躲开那侧的手先到,另一只晚两帧),身子缩起来左右扭(脚不离地),脸越来越红;隔一阵朝人那侧的手往下滑开、露出一只眼睛偷瞄一眼又赶紧捂回去 → until 放手回正 */
export function shy(f: number, o: { at: number; until: number; away?: 1 | -1 }): Act | null {
  const { at, until, away = -1 } = o;
  if (f < at || f > until + 12) return null;
  const t = f - at;
  if (t < 4) return { squash: 1 + 0.06 * Math.sin((Math.PI * t) / 4), face: { eyes: 'wide', blush: 0.3 } };
  const k = f < until ? sineIO(u(f, at + 4, 9)) : 1 - sineIO(u(f, until + 2, 10));
  const hA = f < until ? reach(f, at + 4, 4, 0.1) : 1 - sineIO(u(f, until, 8)); // 躲开那侧的手
  const hB = f < until ? reach(f, at + 6, 4, 0.1) : 1 - sineIO(u(f, until + 2, 8)); // 朝人那侧的手,晚两帧
  const sway = Math.sin((t - 4) * 0.27);
  const pt = (t - 26) % 34;
  const peek = t > 26 && f < until - 4 ? poses(pt, [[0, 0], [3, 1], [8, 1], [10, 0]]) : 0;
  const tn = away * 0.45 * k;
  const ex = tn * P * 1.75; // 侧脸时眼睛挪了多少
  const cover = (side: 1 | -1, hk: number, open: number): FrontHand => ({ to: [side * 24 + ex + side * 5 * open, -52 + 17 * open], k: hk, hand: [18, 24 - 8 * open] });
  const a = cover(away, hA, 0);
  const b = cover(away > 0 ? -1 : 1, hB, peek);
  return {
    ...(away > 0 ? { frontR: a, frontL: b } : { frontL: a, frontR: b }),
    squash: 1 - 0.08 * k + 0.015 * Math.abs(sway) * k,
    ...feet((away * 2.5 + 2 * sway) * k, 1 - 0.08 * k),
    turn: tn,
    look: [-away * 4 * peek, 0],
    face: { blush: Math.min(1, 0.3 + k), brows: 'worry' },
  };
}

/** 哭:at 起蹲缩着抽泣——一抽 2 帧猛吸上去、慢慢塌回来,中间夹一个小抽;两手抬到眼边,眼泪一滴一滴掉到脚边;until 收。beat = 一抽几帧 */
export function sob(f: number, o: { at: number; until: number; beat?: number }): Act | null {
  const { at, until, beat = 14 } = o;
  if (f < at - 6 || f > until + 12) return null;
  const k = f < until ? sineIO(u(f, at - 6, 8)) : 1 - sineIO(u(f, until, 12));
  const t = f - at;
  const pull = (ph: number) => (ph < 0 ? 0 : ph < 2 ? ph / 2 : Math.exp(-0.38 * (ph - 2)));
  const ph = t >= 0 && f < until ? t % beat : -1;
  const hic = Math.max(pull(ph), 0.5 * pull(ph - beat * 0.5));
  const q = (1 - 0.11 * k) * (1 + 0.1 * hic * k);
  return {
    squash: q,
    aL: 12 + (16 + 22 * hic) * k,
    aR: 12 + (16 + 22 * hic) * k,
    look: [0, 3 * k],
    face: k > 0.3 ? { eyes: 'cry', brows: 'worry' } : { brows: 'worry' },
    tearT: Math.max(0, t) / 30,
    above: <TearDrops f={f} at={at} until={until} beat={beat} q={q} />,
  };
}

/** 打哈欠:at 起眼皮先耷拉一下 → 仰头、身子抻长、嘴张大(黑方块,原图打哈欠就这么画)、一只手晚一点甩到嘴前盖住半张嘴、一下一下拍,另一只手伸懒腰,哈出一团气 → 合上时身子一沉、手才放下、眼角挤出一滴泪 → 回正。dur = 张开到合上几帧,side = 哪只手捂 */
export function yawn(f: number, o: { at: number; dur?: number; side?: 'L' | 'R' }): Act | null {
  const { at, dur = 42, side = 'R' } = o;
  const open = at + 10;
  const close = at + dur - 9;
  const end = at + dur;
  if (f < at - 8 || f > end + 16) return null;
  const d = side === 'R' ? 1 : -1;
  const q = poses(f, [[at - 8, 1], [at - 1, 0.95], [open, 1.11], [close, 1.15], [end, 0.92], [end + 7, 0.97], [end + 16, 1]]);
  const k = poses(f, [[at - 1, 0], [open, 1], [close, 1], [end, 0]]);
  // 捂嘴的手:嘴张开一半才抬(晚起)→ 甩到嘴前冲过头 → 张着的时候一下一下拍 → 嘴合上以后才放下(晚停)
  const pats = Math.max(1, Math.floor((close - open - 5) / 7));
  const pt = f - (open + 4);
  const pat = pt > 0 && pt < pats * 7 ? 0.5 - 0.5 * Math.cos((2 * Math.PI * pt) / 7) : 0;
  const hk = (f < close ? reach(f, at + 4, 5, 0.12) : 1 - sineIO(u(f, close + 1, 9))) - 0.17 * pat;
  const HX = 10; // 手停在嘴的哪一侧(离中线多远):盖住半张嘴,另一半露着
  const hand: FrontHand = { to: [d * HX, -31], k: hk, hand: [14, 26] };
  const other = 12 + 44 * poses(f, [[at + 4, 0], [open + 5, 1], [close + 2, 1], [end + 5, 0]]); // 另一只手晚一点跟着伸个懒腰
  const rot = -d * 3 * k;
  // 嘴(黑方块)画在 above 上、会盖住手,所以只画手没挡住的那一半:手的内沿(连深色边)往外的都不画
  const mw = 10 * (0.45 + 0.6 * k);
  const mh = 15 * (0.2 + 1.2 * k);
  const edge = hk > 0.03 ? (55 + (HX - 55) * hk -(16 - 2 * clamp01(hk)) / 2 - 3) / Math.sqrt(q) : mw;
  const mouthW = Math.min(mw, edge) + mw;
  return {
    squash: q,
    ...feet(rot, q),
    look: [0, -4 * k],
    ...(side === 'R' ? { frontR: hand, aL: other } : { frontL: hand, aR: other }),
    blink: f < at ? 0.65 * u(f, at - 8, 6) : 0,
    face: k > 0.2 ? { eyes: 'squeeze' } : f >= at && f < end + 9 ? { eyes: 'closed' } : undefined,
    above: tilt(
      rot,
      <g>
        {k > 0.05 && mouthW > 0.5 ? ride(q, <rect x={d > 0 ? -mw : mw - mouthW} y={51 - mh / 2} width={mouthW} height={mh} fill="#000000" />, 31) : null}
        {ride(
          q,
          <g>
            <BreathPuff t={(f - open - 2) / 24} from={[-d * 56, 40]} to={[-d * 78, -8]} />
            {f > close && f < end + 12 ? <rect x={-d * 24 - d * 9 - 2} y={34 + 4 + 5 * u(f, end, 12)} width={4} height={5} fill={TEAR} opacity={1 - u(f, end + 4, 8)} /> : null}
          </g>,
          EYE_H,
        )}
      </g>,
    ),
  };
}

/** 打瞌睡:at 起犯困——头一点一点往下沉,一次比一次沉(腿跟着一软、脚不离地),沉到底猛地往回一抬又接着沉;wake 那一帧惊醒:一下蹿直、眼睛瞪大、手一张,左右看两眼装没事。period = 点一下头几帧,dir = 往哪边歪 */
export function doze(f: number, o: { at: number; wake: number; period?: number; dir?: 1 | -1 }): Act | null {
  const { at, wake, period = 24, dir = 1 } = o;
  if (f < at || f > wake + 30) return null;
  const deep = (n: number) => Math.min(1, 0.5 + 0.25 * n);
  const sink = (g: number) => {
    const n = Math.floor(g / period);
    const ph = (g - n * period) / period;
    const base = n === 0 ? 0 : deep(n - 1) * 0.45;
    if (ph < 0.7) return lerp(base, deep(n), (ph / 0.7) ** 2); // 越沉越快
    if (ph < 0.82) return lerp(deep(n), deep(n) * 0.45, sineIO((ph - 0.7) / 0.12)); // 猛地一抬
    return deep(n) * 0.45;
  };
  if (f < wake) {
    const s = sink(f - at);
    const q = 1 - 0.2 * s;
    return {
      squash: q,
      ...feet(dir * 6 * s, q),
      legLen: 1 - 0.3 * s, // 腿跟着一软
      look: [0, 4 * s],
      blink: 0.7 * u(f, at, 6),
      face: f > at + 6 ? { eyes: 'closed' } : undefined,
      above: ride(q, <g transform={`translate(${-dir * 26} ${-2 * Math.sin((f - at) * 0.16)})`}><KeMark kind="zzz" k={u(f, at + 8, 10)} c={5} /></g>),
    };
  }
  const s0 = sink(wake - at);
  const w = f - wake;
  const q = poses(f, [[wake, 1 - 0.2 * s0], [wake + 3, 1.17], [wake + 8, 0.95], [wake + 14, 1]]);
  const arms = poses(f, [[wake + 1, 12], [wake + 5, 84], [wake + 16, 12]]);
  return {
    squash: q,
    dy: w < 7 ? -7 * Math.sin((Math.PI * w) / 7) : 0,
    lift: w < 7 ? 7 * Math.sin((Math.PI * w) / 7) : 0,
    ...feet(poses(f, [[wake, dir * 6 * s0], [wake + 3, -dir * 3], [wake + 11, 0]]), q),
    legLen: poses(f, [[wake, 1 - 0.3 * s0], [wake + 3, 1.2], [wake + 8, 0.92], [wake + 14, 1]]),
    aL: arms,
    aR: arms,
    look: w < 12 ? [0, 0] : w < 18 ? [-4, 0] : w < 25 ? [4, 0] : [0, 0],
    face: w < 12 ? { eyes: 'wide', brows: 'up' } : undefined,
    above: w < 16 ? ride(q, <KeMark kind="exclaim" k={Math.min(u(f, wake, 4), 1 - u(f, wake + 11, 5))} c={5} />) : undefined,
  };
}

export type ShiverOpt = { at: number; until: number; k?: number; kind?: 'cold' | 'scared' };
const shiverK = (f: number, { at, until }: ShiverOpt) => (f < until ? poses(f, [[at - 3, 0], [at, -0.3], [at + 5, 1.15], [at + 10, 1]]) : 1 - sineIO(u(f, until, 12)));
/** 冷得发青的身子色(只有 kind = 'cold' 时有):摊在 <PixelKe> 上 */
export const shiverTint = (f: number, o: ShiverOpt) => ({ tint: COLD, tintK: (o.kind ?? 'cold') === 'cold' ? 0.3 * clamp01(shiverK(f, o)) : 0 });
/** 发抖:at 一激灵(先往上一蹿)→ 缩成一团、两手抱上来,一帧左一帧右地抖,一阵强一阵弱,身子两边冒波浪线 → until 松开。k = 抖多狠;kind:cold 冷(眼睛挤着,配 shiverTint 发青)/ scared 怕(眼睛缩成小点、冒汗) */
export function shiver(f: number, o: ShiverOpt): Act | null {
  const { at, until, k = 1, kind = 'cold' } = o;
  if (f < at - 3 || f > until + 12) return null;
  const c = shiverK(f, o);
  const cc = clamp01(c);
  const gust = 0.55 + 0.45 * Math.sin((f - at) * 0.21);
  const q = 1 - 0.17 * c;
  return {
    squash: q,
    dx: (Math.floor(f) % 2 ? 1 : -1) * 1.5 * cc * gust * k,
    lean: (rand(stepOf(f, 2) * 5.3) - 0.5) * 3.2 * cc * gust * k,
    aL: 12 + 46 * cc,
    aR: 12 + 46 * cc,
    look: [0, 2 * cc],
    face: cc > 0.4 ? (kind === 'cold' ? { eyes: 'squeeze', brows: 'worry' } : { eyes: 'tiny', brows: 'worry' }) : f < at + 2 ? { eyes: 'wide' } : undefined,
    above: ride(
      q,
      <g>
        <ShiverMarks f={f} k={cc * gust * 1.3} color={kind === 'cold' ? COLD : BREATH} />
        {kind === 'scared' ? <g transform="translate(30 30)"><KeMark kind="sweat" k={cc} c={4} /></g> : null}
      </g>,
      EYE_H,
    ),
  };
}

/** 得意:at 先往下一沉 → 胸一挺、两手叉腰、下巴抬起来眯着眼,头边「叮」闪一下 → 一颠一颠地左右晃 → until 收 */
export function smug(f: number, o: { at: number; until: number }): Act | null {
  const { at, until } = o;
  if (f < at - 6 || f > until + 10) return null;
  const k = f < until ? poses(f, [[at - 1, 0], [at + 4, 1]]) : 1 - sineIO(u(f, until, 8));
  const base = f < until ? poses(f, [[at - 6, 1], [at - 1, 0.91], [at + 4, 1.13], [at + 9, 1.07]]) : lerp(1.07, 1, sineIO(u(f, until, 8)));
  const t = Math.max(0, f - at - 9);
  const q = base + 0.022 * Math.sin(t * 0.52) * k;
  const glint = f - at - 4;
  return {
    squash: q,
    ...feet((-2 + 2 * Math.sin(t * 0.26)) * k, q),
    turn: 0.35 * k, // 斜着眼看人
    aL: 12,
    aR: 12,
    holdL: <Akimbo side={-1} k={k} />,
    holdR: <Akimbo side={1} k={k} />,
    look: [0, -2 * k],
    face: k > 0.5 ? { eyes: 'happy', brows: 'firm', blush: 0.35 } : undefined,
    above: glint > 0 && glint < 16 ? ride(q, <g transform="translate(40 4)"><Twinkle k={Math.min(glint / 4, (16 - glint) / 5)} big={glint < 9} color={PALE} /></g>) : undefined,
  };
}

/** 翻上去的白眼:盖在两只眼睛上的眼白 + 一格黑眼珠。a = 0..1 眼珠从一侧沿弧线滚到另一侧斜上方、大半滚出眼眶;k = 0..1 眼白撑开;dir = 往哪边翻 */
export const RolledEyes: React.FC<{ a: number; k?: number; dir?: 1 | -1 }> = ({ a, k = 1, dir = 1 }) => {
  if (k <= 0.05) return null;
  const W = 14;
  const H = 20 * clamp01(k);
  const grid = (v: number) => Math.round(v / 2) * 2; // 眼珠一格一格挪
  const px = grid(lerp(-dir * 3, dir * 3, a));
  const py = grid(2 - 12 * Math.sin((a * Math.PI) / 2));
  const top = Math.max(py - 3.5, -H / 2);
  const bot = Math.min(py + 3.5, H / 2);
  return (
    <g>
      {[-24, 24].map((ex) => (
        <g key={ex} transform={`translate(${ex} 34)`}>
          <rect x={-W / 2} y={-H / 2} width={W} height={H} fill="#ffffff" />
          {bot > top ? <rect x={px - 3.5} y={top} width={7} height={bot - top} fill="#000000" /> : null}
        </g>
      ))}
    </g>
  );
};

/** 翻白眼:at 之前先一脸无语(眼睛一条线)→ 眼白撑开、眼珠沿弧线一格一格滚到斜上方、大半翻出眼眶停住,头跟着慢半拍歪过去、肩一塌,头顶三个点 → 收回一条线。dur = 整个多少帧,dir = 往哪边翻 */
export function eyeRoll(f: number, o: { at: number; dur?: number; dir?: 1 | -1 }): Act | null {
  const { at, dur = 40, dir = 1 } = o;
  if (f < at - 6 || f > at + dur) return null;
  if (f < at) return { face: { eyes: 'line' }, squash: 1 - 0.03 * u(f, at - 6, 4) };
  const back = at + dur - 9;
  const open = Math.min(u(f, at, 2), 1 - u(f, back, 3));
  const k = 1 - sineIO(u(f, back, 6));
  const sag = poses(f, [[at, 0.97], [at + 5, 1.03], [at + 14, 0.94], [back, 0.94], [at + dur, 1]]);
  const rot = dir * 4 * sineIO(u(f, at + 3, 11)) * k;
  return {
    squash: sag,
    ...feet(rot, sag),
    face: open > 0.3 ? { eyes: 'tiny' } : { eyes: 'line' },
    above: tilt(
      rot,
      <g>
        {ride(sag, <RolledEyes a={sineIO(u(f, at + 1, 10))} k={open} dir={dir} />, EYE_H)}
        {ride(sag, <KeMark kind="dots" k={Math.min(u(f, at + 9, 6), 1 - u(f, back, 6))} c={5} />)}
      </g>,
    ),
  };
}

/** 松一口气:at 之前绷着(挺直、手僵着、瞪眼、额角一滴汗、微微发抖,tense 帧)→ at 一下瘪下来、吐一口气 → 一只手伸到额头另一侧、一把抹回来把那滴汗带走、往外上方一甩 → 笑着回正(手从 at + 7 抬到 at + 40 放下,dur 别短于 40)。dur = 松下来到站直几帧,side = 哪只手擦 */
export function relief(f: number, o: { at: number; tense?: number; dur?: number; side?: 'L' | 'R' }): Act | null {
  const { at, tense = 16, dur = 46, side = 'R' } = o;
  if (f < at - tense || f > at + dur) return null;
  const d = side === 'R' ? 1 : -1;
  if (f < at) {
    const k = u(f, at - tense, 4);
    const q = 1 + 0.07 * k;
    return {
      squash: q,
      aL: 12 + 28 * k,
      aR: 12 + 28 * k,
      lean: (rand(stepOf(f, 2) * 3.7) - 0.5) * 2.2 * k,
      face: { eyes: 'wide', brows: 'worry' },
      above: ride(q, <g transform={`translate(${d * 34} 30)`}><KeMark kind="sweat" k={k} c={4} /></g>),
    };
  }
  const t = f - at;
  const q = poses(f, [[at, 1.07], [at + 6, 0.81], [at + 13, 0.93], [at + 24, 0.9], [at + dur, 1]]);
  // 擦汗:手抬到额头另一侧(再往外多带一点 = 预备)→ 一把抹回自己这侧、抹过头 → 往外上方一甩(汗这时飞出去)→ 放下
  const hk = poses(f, [[at + 7, 0], [at + 13, 1], [at + 32, 1], [at + 40, 0]]);
  const hx = poses(f, [[at + 13, -12], [at + 16, -18], [at + 23, 38], [at + 26, 32], [at + 29, 66], [at + 32, 60]]);
  const hy = poses(f, [[at + 26, -63], [at + 29, -76], [at + 32, -70]]);
  const hand: FrontHand = { to: [d * hx, hy], k: hk, hand: [20, 8] };
  const drop = clamp01((1 - q) / 0.19);
  const rot = -d * 3 * drop;
  return {
    squash: q,
    ...feet(rot, q),
    ...(side === 'R' ? { frontR: hand } : { frontL: hand }),
    look: [0, 3 * drop],
    face: t < 30 ? { eyes: 'closed' } : { eyes: 'happy' },
    above: (
      <g>
        {ride(q, <BreathPuff t={t / 20} from={[-d * 62, 46]} to={[-d * 104, 54]} />)}
        {t < 21 ? tilt(rot, ride(q, <g transform={`translate(${d * 34} 30)`}><KeMark kind="sweat" k={1} c={4} /></g>)) : null}
        {t >= 27 ? ride(q, <g transform={`translate(${d * 14} -6)`}><SweatFlick t={(t - 27) / 13} dir={d} /></g>) : null}
      </g>
    ),
  };
}

/** 恍然大悟:at 之前愣住(眼睛缩成点、往上瞟、头顶三个点,stun 帧)→ at 灯泡「叮」地亮、眼睛瞪大、身子一挺 → 一蹲、蹦起来双手举高、落地回弹 → until 灯泡收掉(默认 at + 50) */
export function eureka(f: number, o: { at: number; stun?: number; until?: number; h?: number }): Act | null {
  const { at, stun = 14, until = at + 50, h = 46 } = o;
  if (f < at - stun || f > until) return null;
  if (f < at) {
    const k = u(f, at - stun, 3);
    return { squash: 1 - 0.03 * k, lean: -2 * k, look: [3 * k, -4 * k], face: { eyes: 'tiny' }, above: <KeMark kind="dots" k={Math.min(u(f, at - stun + 2, 5), 1 - u(f, at - 3, 3))} c={5} /> };
  }
  const jump = at + 10;
  const r: Act = f >= jump - 5 ? bounce(f, jump, h, 1, 12) : { squash: 1 + 0.09 * Math.exp(-0.45 * (f - at)) * Math.cos(0.8 * (f - at)), look: [0, -4] };
  const q = r.squash ?? 1;
  const mk = Math.min(overshoot(f, at, 7, 0.25), clamp01((until - f) / 6) * 1.3);
  return {
    ...r,
    face: { eyes: f < jump ? 'wide' : f < jump + 22 ? 'happy' : 'dot', brows: f < jump + 12 ? 'up' : undefined, blush: f >= jump ? 0.5 : undefined },
    above: ride(
      q,
      <g transform={`translate(0 -4) scale(${Math.max(0, mk)})`}>
        <BulbRays f={f} k={clamp01((until - f) / 6)} />
        <KeMark kind="bulb" k={1} c={6} />
      </g>,
    ),
  };
}

export type SulkOpt = { at: number; until: number; dir?: 1 | -1 };
/** 生闷气的转身:{ turn, back },用法同 turnTo——<g transform={`translate(${x} 0) scale(${turn} 1) translate(${-x} 0)`}><PixelKe {...p} back={back} /></g> */
export const sulkTurn = (f: number, { at, until }: SulkOpt) => turnTo(f, [[at + 5, true], [until + 3, false]]);
/** 生闷气:at 先「哼」地鼓一下(眉毛压下来)→ 转过身去一屁股蹲下(转身配 sulkTurn),背对着不理人,隔一阵肩膀一耸、青筋鼓一下,中间偷偷往 dir 那边歪头瞄一眼又扭回去 → until 转回来站直 */
export function sulk(f: number, o: SulkOpt): Act | null {
  const { at, until, dir = 1 } = o;
  if (f < at - 6 || f > until + 16) return null;
  const sitFrom = at + 5;
  const sitTo = until + 3;
  if (f < sitFrom) return { squash: poses(f, [[at - 6, 1], [at - 1, 1.08], [sitFrom, 0.92]]), aL: 12 + 20 * u(f, at - 6, 5), aR: 12 + 20 * u(f, at - 6, 5), face: { eyes: 'line', brows: 'angry' } };
  if (f >= sitTo) return { squash: poses(f, [[sitTo, 0.9], [sitTo + 5, 1.06], [sitTo + 13, 1]]), face: f < sitTo + 8 ? { eyes: 'line' } : undefined };
  const t = f - sitFrom;
  const huffPh = (t + 8) % 24;
  const huff = t > 6 && huffPh < 7 ? Math.sin((Math.PI * huffPh) / 7) : 0;
  const mid = (sitFrom + sitTo) / 2 + 4;
  const peekK = poses(f, [[mid - 5, 0], [mid, 1], [mid + 7, 1], [mid + 10, 0]]);
  const q = 0.9 - 0.1 * Math.exp(-0.3 * t) * Math.cos(0.6 * t) + 0.06 * huff;
  return {
    pose: 'sit',
    squash: q,
    ...feet(dir * 4 * peekK, q),
    aL: 12,
    aR: 12,
    above: tilt(dir * 4 * peekK, ride(q, <g transform={`translate(${-dir * 28} 28)`}><AngerVein k={Math.min(u(f, sitFrom + 2, 5), 1 - u(f, sitTo - 6, 5))} pulse={huff} /></g>, 60), 70),
  };
}

/** 倒吸一口气:at 之前先往前探一点 → at 猛地往 away 那边一仰(那侧的脚钉住)、踮起来、身子吸长、眼睛瞪大、两手晚两帧弹起来,头顶蹦出三道短线 → 僵住微微抖 → 慢慢松回来。dur = 整个多少帧 */
export function gasp(f: number, o: { at: number; dur?: number; away?: 1 | -1 }): Act | null {
  const { at, dur = 36, away = -1 } = o;
  if (f < at - 4 || f > at + dur) return null;
  const rel = at + dur - 12;
  const k = poses(f, [[at - 4, 0], [at - 1, -0.3], [at + 3, 1.18], [at + 7, 1], [rel, 1], [at + dur, 0]]);
  const arms = poses(f, [[at + 1, 12], [at + 5, 100], [at + 9, 80], [rel, 80], [at + dur - 1, 12]]);
  const stiff = f > at + 7 && f < rel ? (rand(stepOf(f, 2) * 4.1) - 0.5) * 1.6 : 0;
  const q = 1 + 0.1 * k;
  const rot = away * 5.5 * k + stiff;
  const legLen = 1 + 0.3 * k; // 吸气时踮起来一点
  return {
    dx: away * 4 * k,
    ...feet(rot, q),
    legLen,
    squash: q,
    aL: arms,
    aR: arms,
    look: [-away * 3 * clamp01(k), 0],
    face: f >= at && f < rel + 5 ? { eyes: 'wide', brows: 'up' } : undefined,
    above: tilt(rot, ride(q, <GaspTicks t={(f - at) / 11} />), 82 + 16 * (legLen - 1)),
  };
}

/** 骄傲:at 先屈腿往下一沉 → 踮起脚(腿真的拉长,冲过头再落回踮着的高度)、胸一挺、下巴抬起来眯眼笑,头顶三颗星星一颗接一颗蹦出来、一大一小地闪,踮着的脚跟隔一阵颠一下 → until 脚跟落地、回正 */
export function proud(f: number, o: { at: number; until: number }): Act | null {
  const { at, until } = o;
  if (f < at - 6 || f > until + 12) return null;
  const up = f < until ? poses(f, [[at - 6, 0], [at - 1, -0.55], [at + 4, 1.25], [at + 9, 1]]) : poses(f, [[until, 1], [until + 5, -0.3], [until + 12, 0]]);
  const k = clamp01(up);
  const t = Math.max(0, f - at - 9);
  // 踮着的时候脚跟一颠一颠:隔 24 帧落半截、弹回去
  const ph = (t - 10) % 24;
  const dip = f < until - 4 && t > 10 && ph < 8 ? Math.sin((Math.PI * ph) / 8) : 0;
  const q = 1 + 0.05 * up + 0.03 * dip;
  const stars: [number, number, number][] = [[-36, 0, 3], [0, -16, 8], [36, 0, 13]];
  return {
    squash: q,
    legLen: Math.max(0.4, 1 + 0.75 * up - 0.3 * dip * k), // 真踮脚:腿拉长,脚底不动
    aL: 12 + (16 - 10 * dip) * k,
    aR: 12 + (16 - 10 * dip) * k,
    look: [0, -4 * k],
    face: k > 0.4 ? { eyes: 'happy', blush: 0.6 } : undefined,
    above: ride(
      q,
      <g>
        {stars.map(([x, y, d], i) => (
          <g key={i} transform={`translate(${x} ${y - 14 - 3 * Math.sin((f - at) * 0.2 + i * 2)})`}>
            <Twinkle k={Math.min(u(f, at + d, 5), 1 - u(f, until - 2, 6))} big={stepOf(f + i * 4, 6) % 2 === 0} c={i === 1 ? 5 : 4} />
          </g>
        ))}
      </g>,
    ),
  };
}
