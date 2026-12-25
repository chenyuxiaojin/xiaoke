/**
 * 手上的活(act.tsx / more.tsx / work.tsx / throw.tsx 只加不改,这一批单独放这里)。用法同 act.tsx:每个函数返回一层 Act,交给 keAct 合成。
 *   鼓掌 applaud · 比赞 thumbsUp · 挠头 scratchHead · 擦汗 wipeSweat · 伸懒腰 stretch · 数数 countOff · 往回拽 tug · 摇把手 crank
 *   抡锤子 hammer · 翻找 rummage · 递过去 handOver · 抱住 hug · 抛接 juggle · 敬礼 salute · 拍灰 dustOff
 *   handAt = 手现在在他身上哪一点(配 more.tsx 的 onKe 换成画面坐标,绳子、把手这类跟手的东西从这里取)
 * 这个角色的手是身子两侧的两小块,只会从「平伸」转到「竖在头顶两角」,伸不到身前。所以每个动作靠:
 *   手的角度 + 身子的压扁 / 歪 + 脸 + 手里的东西(holdL / holdR)+ 头顶那层(above,这里也拿来画飞出去的东西)一起读出来。
 * 方向约定:side = 他自己的哪只手(R 在画面右边);dir = +1 往画面右。都按没翻转(flip)写,翻转的小克由调用处换边。
 * 歪身子一律以脚底为轴(plant):脚钉在地上,不打滑。每个动作都是 预备 → 发力 → 跟随(disney-animation-rule-skill)。
 * 特效色(火花、灰、汗、小球、锤子)是这个文件里自己定的;身子色用 KE_BODY,别的从 tokens 取。
 */
import React from 'react';
import { poses } from '../poses';
import { colors } from '../tokens';
import { type Act, arcPoint, clamp01, lerp, overshoot, quadIn, sineIO } from './act';
import { Bits, KE_BODY, KeMark } from './PixelKe';

type Vec = [number, number];
type Side = 'L' | 'R';
const RAD = Math.PI / 180;
const u = (f: number, a: number, d: number) => clamp01((f - a) / Math.max(1e-6, d));
const sgn = (s: Side) => (s === 'R' ? 1 : -1);
const armOf = (s: Side, v: number): Act => (s === 'R' ? { aR: v } : { aL: v });
const holdOf = (s: Side, n: React.ReactNode): Act => (s === 'R' ? { holdR: n } : { holdL: n });
/** 歪 deg 度,歪向那一侧的脚钉在地上、另一侧的脚离地(PixelKe 的 lean 绕身子中点转,这里把那只脚挪回原地,不打滑也不踩进地里) */
const plant = (deg: number) => {
  const a = deg * RAD, px = Math.sign(deg) * 32;
  const up = 32 * Math.abs(Math.sin(a)) - 44 * (1 - Math.cos(a));
  return { lean: deg, dx: 44 * Math.sin(a) + px * (1 - Math.cos(a)), dy: -up, lift: Math.max(0, up) };
};
/** 余震:w = 过了几帧 */
const thump = (w: number, damp = 0.35, freq = 0.8) => (w < 0 ? 0 : Math.exp(-damp * w) * Math.cos(freq * w));
/** above 的原点在头顶上面 10;包一层挪回脚底原点,里面就能用身子那套本地坐标 */
const Loc: React.FC<{ children: React.ReactNode }> = ({ children }) => <g transform="translate(0 82)">{children}</g>;
const SPARK = '#fff2b8';
const DUSTY = '#efe9e0';
const DROP = '#8ecbff';

/** 手(握东西的那一点)在他身上的本地坐标:ang = 手的角度(aL / aR),原点 = 脚底中心。配 onKe(p, ...handAt(ang, side)) 用 */
export const handAt = (ang: number, side: Side = 'R'): Vec => {
  const r = clamp01((ang - 12) / 150);
  const up = (r * Math.PI) / 2;
  const len = 16 + 8 * Math.sin(up) - 4.8;
  return [sgn(side) * (43 - 7 * r + len * Math.cos(up)), -40 - 24 * r - len * Math.sin(up)];
};

/** 手掌搭在头顶上的那一小块(手举到头顶角时用):ext = 往头中间伸出多长 */
const Palm: React.FC<{ d: number; ext: number; h?: number; y?: number }> = ({ d, ext, h = 14, y = 0 }) => <rect x={d > 0 ? -8 - ext : 0} y={y} width={8 + ext} height={h} fill={KE_BODY} />;
/** 三道小火花,从 (x, y) 往 d 那边炸开;w = 过了几帧 */
const Ticks: React.FC<{ x: number; y: number; d: number; w: number; c?: number; fill?: string }> = ({ x, y, d, w, c = 5, fill = SPARK }) => (
  <g opacity={1 - w / 4}>
    {([[9, -7], [3, -14], [13, 1]] as Vec[]).map(([ox, oy], i) => (
      <rect key={i} x={x + d * (ox + w * 3 * (ox / 9)) - c / 2} y={y + oy - w * 2 - c / 2} width={c} height={c} fill={fill} />
    ))}
  </g>
);

// ───────── 鼓掌 ─────────
export type ApplaudOpt = { at: number; until: number; beat?: number; rush?: number };
/** 每一下拍到的帧(给音效用):从 beat 帧一下,越拍越密(rush = 到最后快多少,0.5 = 间隔减半) */
export const applaudHits = ({ at, until, beat = 9, rush = 0.5 }: ApplaudOpt) => {
  const hits: number[] = [];
  for (let t = at; t <= until; t += Math.max(4, beat * (1 - rush * u(t, at, until - at)))) hits.push(Math.round(t));
  return hits;
};
/** 鼓掌:at 到 until 一下一下拍,越拍越快、手越举越高、身子跟着颠,后半段笑起来。beat = 开头几帧一下 */
export function applaud(f: number, o: ApplaudOpt): Act | null {
  const { at, until } = o;
  if (f < at - 4 || f > until + 12) return null;
  const hits = applaudHits(o);
  const zeal = sineIO(u(f, at, until - at));
  let prev = -99, next = 1e9, gap = o.beat ?? 9, n = 0;
  hits.forEach((h, i) => {
    if (h <= f) { prev = h; n = i; gap = (hits[i + 1] ?? h + gap) - h; } else if (next > 1e8) next = h;
  });
  const dp = f - prev, dn = next - f;
  // 合拢:拍之前 2 帧猛收,拍到停 1 帧,再慢慢张开(张慢合快)
  const close = Math.max(dn <= 2 ? 1 - dn / 2 : 0, dp <= 1 ? 1 : 1 - sineIO((dp - 1) / Math.max(2, gap - 4)));
  const top = 92 + 40 * zeal;
  const arm = lerp(lerp(18, 12, u(f, until + 2, 8)), top, close);
  const swing = dp < gap ? Math.sin(Math.PI * clamp01(dp / gap)) : 0;
  const hop = 7 * Math.max(0, zeal - 0.3) * swing;
  const tilt = plant((n % 2 ? 1 : -1) * 3.5 * zeal * swing);
  const [hx, hy] = handAt(top, 'R');
  return {
    aL: arm,
    aR: arm,
    // 合拢时身子收窄拔高(两只手往中间凑),张开时放宽
    squash: 1 + (0.04 + 0.05 * zeal) * close,
    lean: tilt.lean,
    dx: tilt.dx,
    dy: tilt.dy - hop,
    lift: tilt.lift + hop,
    face: zeal > 0.35 ? { eyes: 'happy', blush: zeal } : undefined,
    above: dp >= 0 && dp <= 2 ? <Loc><Ticks x={hx} y={hy} d={1} w={dp} c={4 + 2 * zeal} /><Ticks x={-hx} y={hy} d={-1} w={dp} c={4 + 2 * zeal} /></Loc> : undefined,
  };
}

// ───────── 比赞 ─────────
const THUMB = ['.XX.', '.XX.', '.XX.', 'XXXX', 'XXXX', 'XXXX'];
/** 比赞:at 帧手一甩举起来(先往下一沉,冲过头再回落)定住,拳头上竖一根大拇指、闪一下;out 帧放下 */
export function thumbsUp(f: number, o: { at: number; out?: number; side?: Side }): Act | null {
  const { at, out = Infinity, side = 'R' } = o;
  if (f < at - 6 || f > out + 10) return null;
  const d = sgn(side);
  const pre = f < at ? Math.sin(u(f, at - 6, 6) * Math.PI * 0.5) : Math.max(0, 1 - (f - at) / 2);
  const k = f < at ? 0 : f < out ? overshoot(f, at, 9, 0.2) : 1 - sineIO(u(f, out, 9));
  const kc = clamp01(k);
  const ding = Math.min(clamp01((f - at - 3) / 5), clamp01((at + 22 - f) / 6));
  const tilt = plant(d * (5 * kc - 5 * pre));
  return {
    ...armOf(side, 12 + 68 * k),
    ...holdOf(
      side,
      kc > 0.08 ? (
        <g>
          <g transform={`scale(${Math.min(1, kc * 1.4)})`}><Bits rows={THUMB} c={5.5} fills={{ X: KE_BODY }} cx={d * 2} cy={10} /></g>
          <g transform={`translate(${d * 22} -26)`}><KeMark kind="sparkle" k={ding} c={4} /></g>
        </g>
      ) : null,
    ),
    ...tilt,
    squash: (1 - 0.09 * pre) * (1 + 0.05 * Math.max(0, k - 1) * 5),
    look: [d * 3 * kc, 0],
    face: kc > 0.6 ? { eyes: 'happy', blush: 0.6 } : undefined,
  };
}

// ───────── 挠头 ─────────
/** 挠头:at 到 until 一只手搭在头顶来回挠(手一晃一晃、手掌一伸一缩),头往另一边歪、眼睛往上瞟、皱眉,另一边头顶冒个问号(mark = false 不要问号) */
export function scratchHead(f: number, o: { at: number; until: number; side?: Side; mark?: boolean }): Act | null {
  const { at, until, side = 'R', mark = true } = o;
  if (f < at - 7 || f > until + 10) return null;
  const d = sgn(side);
  const k = f < until ? Math.min(1.08, overshoot(f, at - 7, 8, 0.1)) : 1 - sineIO(u(f, until, 9));
  const kc = clamp01(k);
  const on = f >= at && f < until;
  const rub = on ? Math.sin((f - at) * 1.45) : 0;
  const tilt = plant(-d * 6 * kc + 1.5 * rub);
  return {
    ...armOf(side, 12 + 142 * k + 10 * rub),
    ...holdOf(side, kc > 0.85 ? <Palm d={d} ext={14 + 9 * rub} /> : null),
    ...tilt,
    squash: 1 - 0.03 * kc,
    look: [-d * 3 * kc, -3 * kc],
    face: { brows: 'worry' },
    // 挠出来的两道小痕,跟着手一下一下闪
    above: (
      <Loc>
        {on ? <rect x={d * 2 - 3 - 5 * d * rub} y={-90} width={6} height={5} fill={SPARK} opacity={rub > 0 ? 0.95 : 0} /> : null}
        {on ? <rect x={d * 12 - 3 - 5 * d * rub} y={-98} width={6} height={5} fill={SPARK} opacity={rub < 0 ? 0.95 : 0} /> : null}
        {mark ? <g transform={`translate(${-d * 22} -84)`}><KeMark kind="question" k={Math.min(clamp01((f - at) / 8), clamp01((until - f) / 5))} c={4.5} /></g> : null}
      </Loc>
    ),
  };
}

// ───────── 擦汗 ─────────
/** 擦汗甩手的那一帧(汗珠从这里飞出去) */
export const wipeSweatFlick = (at: number) => at + 13;
/** 擦汗:at 帧手背搭上额头,10 帧从里往外抹过去(闭眼、头往后一仰),再往外一甩(汗珠飞出去),松口气。side = 用哪只手 */
export function wipeSweat(f: number, o: { at: number; side?: Side }): Act | null {
  const { at, side = 'R' } = o;
  const T = f - at;
  if (T < -12 || T > 32) return null;
  const d = sgn(side);
  const arm = poses(T, [[-9, 12], [-1, 165], [11, 165], [13, 22], [16, 38], [24, 12]]);
  const wipe = u(T, 0, 10);
  const tilt = plant(d * poses(T, [[-9, 0], [0, -4], [11, -7], [14, 6], [23, 0]]));
  const [hx, hy] = handAt(22, side);
  const fl = T - 13;
  return {
    ...armOf(side, arm),
    ...holdOf(side, T >= -2 && T <= 11 ? <Palm d={d} ext={34 - 26 * sineIO(wipe)} /> : null),
    ...tilt,
    squash: poses(T, [[-9, 1], [-3, 0.95], [3, 1], [11, 1.03], [14, 0.93], [19, 1.02], [25, 1]]),
    face: T < 12 ? { eyes: 'closed', brows: 'worry' } : T < 26 ? { eyes: 'happy' } : undefined,
    above: (
      <Loc>
        {/* 额头上的汗:手抹过去就没了 */}
        {T < 5 ? <g transform={`translate(${d * 12} ${-78 + 3 * u(T, -12, 16)})`}><Bits rows={['.X.', 'XXX', 'XXX']} c={3.4} fills={{ X: DROP }} /></g> : null}
        {/* 甩出去的三滴 */}
        {fl >= 0 && fl <= 12
          ? [0, 1, 2].map((i) => (
              <rect key={i} x={hx + d * (8 + (5 + 3 * i) * fl) - 2.5} y={hy - 4 + (i - 1) * 9 - (5 - 2 * i) * fl + 0.45 * fl * fl - 2.5} width={5} height={6} fill={DROP} opacity={1 - fl / 13} />
            ))
          : null}
      </Loc>
    ),
  };
}

// ───────── 伸懒腰 ─────────
/** 伸懒腰:at 帧先一缩,两手举高把身子拉长(眯眼、顶上轻轻发颤),撑 hold 帧,再一下松下来(塌一下回正) */
export function stretch(f: number, o: { at: number; hold?: number }): Act | null {
  const { at, hold = 26 } = o;
  const T = f - at;
  const end = 14 + hold;
  if (T < -8 || T > end + 22) return null;
  const top = Math.min(u(T, 6, 8), 1 - u(T, end, 3));
  const tilt = plant(top * (1.1 * Math.sin(f * 2.2) + 3 * Math.sin(((T - 14) / hold) * Math.PI * 2)));
  const arm = poses(T, [[-8, 12], [-2, 12], [8, 148], [14, 172], [end, 174], [end + 4, 34], [end + 12, 12]]);
  return {
    aL: arm,
    aR: arm,
    ...tilt,
    squash: poses(T, [[-8, 1], [-2, 0.91], [8, 1.12], [14, 1.19], [end, 1.21], [end + 4, 0.88], [end + 10, 1.03], [end + 17, 1]]),
    look: [0, -3 * top],
    face: T >= 0 && T < end + 3 ? { eyes: 'squeeze' } : T < end + 16 ? { eyes: 'line' } : undefined,
  };
}

// ───────── 数数 ─────────
export type CountOpt = { at: number; times?: number; gap?: number; side?: Side };
/** 每一下点到的帧(一、二、三……) */
export const countOffHits = ({ at, times = 3, gap = 14 }: CountOpt) => Array.from({ length: times }, (_, i) => at + i * Math.max(8, gap));
/** 数数:手举着,at 起每隔 gap 帧往下点一下(先抬一点再点),身子跟着一顿;每点一下头顶亮一格,点了几下亮几格 */
export function countOff(f: number, o: CountOpt): Act | null {
  const { side = 'R' } = o;
  const hits = countOffHits(o);
  const last = hits[hits.length - 1];
  if (f < o.at - 9 || f > last + 18) return null;
  const d = sgn(side);
  const keys: [number, number][] = [[o.at - 9, 12]];
  hits.forEach((h) => keys.push([h - 4, 132], [h, 72], [h + 3, 82]));
  keys.push([last + 9, 82], [last + 18, 12]);
  const k = Math.min(u(f, o.at - 9, 5), 1 - u(f, last + 10, 8));
  const beat = hits.reduce((n, h) => n + thump(f - h, 0.4, 0.7), 0);
  const n = hits.length;
  return {
    ...armOf(side, poses(f, keys)),
    ...plant(d * (2 * k + 3.5 * beat)),
    squash: 1 - 0.06 * beat,
    look: [d * 3 * k, 0],
    above: (
      <Loc>
        {hits.map((h, i) => {
          if (f < h) return null;
          const c = 11 * (1 + 0.7 * Math.exp(-0.6 * (f - h))) * clamp01((last + 18 - f) / 5);
          return <rect key={i} x={(i - (n - 1) / 2) * 20 - c / 2} y={-106 - c / 2} width={c} height={c} fill="#ffd34d" />;
        })}
      </Loc>
    ),
  };
}

// ───────── 往回拽 ─────────
export type TugOpt = { at: number; until: number; beat?: number; dir?: 1 | -1 };
/** 每一下使劲的帧 */
export const tugHits = ({ at, until, beat = 12 }: TugOpt) => Array.from({ length: Math.max(1, Math.floor((until - at) / beat)) }, (_, i) => at + i * beat);
/** 往回拽:东西在 dir 那边。at 前手伸过去抓住,at 到 until 身子往后仰着拉,每 beat 帧猛拽一下(另一只手甩起来找平衡),until 松手往前一晃 */
export function tug(f: number, o: TugOpt): Act | null {
  const { at, until, beat = 12, dir = 1 } = o;
  if (f < at - 7 || f > until + 16) return null;
  const grab = Math.sin(u(f, at - 7, 7) * Math.PI) * (f < at ? 1 : 0);
  const k = f < until ? sineIO(u(f, at, 4)) : 0;
  const j = (f - at) % beat;
  const pulse = f < at || f >= until ? 0 : j < 2 ? (j + 1) / 2 : Math.exp(-0.32 * (j - 1));
  // 松手:绷着的劲一下没了,往后一栽再晃回来
  const rel = f >= until ? -13 * thump(f - until, 0.22, 0.5) : 0;
  const lean = dir * (7 * grab - (13 + 9 * pulse) * k + rel);
  const far: Side = dir > 0 ? 'L' : 'R';
  const near: Side = dir > 0 ? 'R' : 'L';
  return {
    ...armOf(near, 12 + 10 * grab),
    ...armOf(far, 12 + (34 + 60 * pulse) * k),
    ...plant(lean),
    squash: 1 - (0.05 + 0.06 * pulse) * k,
    look: [dir * 3, 1],
    face: k > 0.5 ? { eyes: 'squeeze', brows: 'firm' } : { brows: 'firm' },
    above: f > at + beat * 2 && f < until ? <KeMark kind="sweat" k={clamp01((f - at - beat * 2) / 6)} c={5} /> : undefined,
  };
}
/** 绷着的绳子(画面坐标):从 a 到 b 一节一节的像素绳;slack = 中间垂下去多少 */
export const TugRope: React.FC<{ a: Vec; b: Vec; slack?: number; s?: number; color?: string }> = ({ a, b, slack = 0, s = 1, color = '#c9a26b' }) => {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (9 * s)));
  const c = 5 * s;
  return (
    <g>
      {Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        return <rect key={i} x={lerp(a[0], b[0], t) - c / 2} y={lerp(a[1], b[1], t) + slack * 4 * t * (1 - t) - c / 2} width={c + 0.4} height={c} fill={i % 2 ? color : '#a57f4c'} />;
      })}
    </g>
  );
};

// ───────── 摇把手 ─────────
export type CrankOpt = { at: number; until: number; period?: number; side?: Side; r?: number };
/** 把手的轴心在他身上哪(本地坐标,不随他动):画面坐标 = [x + s·轴[0], y + s·轴[1]] */
export const crankAxis = (side: Side = 'R'): Vec => handAt(50, side);
/** 握把现在转到前面还是背面:+1 最靠镜头,−1 转到最里面(给 Crank 的 depth) */
export const crankDepth = (f: number, { at, period = 18 }: CrankOpt) => Math.cos(((f - at) / period) * Math.PI * 2);
/**
 * 摇把手(辘轳那种,轴横在他身侧,握把朝镜头转圈:画面上手一上一下,握把一会儿在前一会儿转到背面):
 * at 到 until 一直摇,period 帧一圈、圈半径 r(最大 12);手往下压时身子跟着一沉,往上提时拔起来,还带一点前后晃
 */
export function crank(f: number, o: CrankOpt): Act | null {
  const { at, until, period = 18, side = 'R', r = 12 } = o;
  if (f < at - 6 || f > until + 8) return null;
  const d = sgn(side);
  const k = Math.min(sineIO(u(f, at - 6, 6)), 1 - sineIO(u(f, until, 8)));
  const phi = ((f - at) / period) * Math.PI * 2;
  const down = Math.sin(phi);
  return {
    ...armOf(side, Math.max(12, Math.min(110, 50 - ((Math.min(12, r) * down) / 0.32) * k - 38 * (1 - k)))),
    ...plant(d * 3.5 * k * Math.cos(phi - 0.6)),
    squash: 1 - 0.07 * k * down,
    look: [d * 3 * k, 2 * k * (1 + down)],
    face: k > 0.5 ? { brows: 'firm' } : undefined,
  };
}
/**
 * 把手(画面坐标):轴心 (x, y),握把 (hx, hy) = 他手现在的位置,depth = crankDepth,机身的腿一直插到 ground。
 * layer:back = 垫在小克后面的那部分(机身 + 转到背面的握把),front = 盖在手上的那部分(转到前面的握把);各画一次
 */
export const Crank: React.FC<{ x: number; y: number; hx: number; hy: number; depth: number; ground: number; s?: number; side?: Side; layer?: 'back' | 'front' | 'all' }> = ({ x, y, hx, hy, depth, ground, s = 1, side = 'R', layer = 'all' }) => {
  const d = sgn(side);
  const near = depth >= 0;
  const g = (10 + 3 * depth) * s;
  const handle = (
    <g>
      <rect x={x - 3 * s} y={Math.min(y, hy)} width={6 * s} height={Math.abs(hy - y)} fill={near ? '#b9c2d6' : '#7f8aa6'} />
      <rect x={hx - g / 2} y={hy - g / 2} width={g} height={g} fill={near ? '#ffd34d' : '#b8912c'} />
    </g>
  );
  const body = (
    <g>
      <rect x={d > 0 ? x + 4 * s : x - 44 * s} y={y - 15 * s} width={40 * s} height={30 * s} fill="#55617f" />
      <rect x={d > 0 ? x + 4 * s : x - 44 * s} y={y - 15 * s} width={40 * s} height={6 * s} fill="#6c7896" />
      <rect x={d > 0 ? x + 18 * s : x - 30 * s} y={y + 15 * s} width={12 * s} height={Math.max(0, ground - y - 15 * s)} fill="#3f4a66" />
      <rect x={x - 6 * s} y={y - 6 * s} width={12 * s} height={12 * s} fill="#8b8f99" />
    </g>
  );
  return (
    <g>
      {layer !== 'front' && !near ? handle : null}
      {layer !== 'front' ? body : null}
      {layer !== 'back' && near ? handle : null}
    </g>
  );
};

// ───────── 抡锤子 ─────────
const HAMMER_ROWS = ['HHHHHH', 'HHHHHH', 'hHHHHH', '..WW..', '..WW..', '..WW..', '..WW..', '..WW..', '..WW..'];
/** 锤子:原点 = 手握的地方(柄的底端),锤头朝上;tilt = 转多少度(正 = 往画面右倒) */
export const Hammer: React.FC<{ tilt?: number }> = ({ tilt = 0 }) => (
  <g transform={`rotate(${tilt})`}><Bits rows={HAMMER_ROWS} c={4} fills={{ H: '#8b8f99', h: '#c9ced8', W: '#b98a55' }} /></g>
);
/** 锤头砸到的那一点(本地坐标):要砸的东西顶面放这儿 */
export const hammerHitAt = (side: Side = 'R'): Vec => [sgn(side) * 88, -16];
/** 抡锤子:beats = 每一锤砸到的帧(两锤至少隔 20 帧)。每一锤:慢慢举过头、身子后仰拉长、屏一下,2 帧砸下去、身子前扑压扁、震一下回正。from 到 until 之间锤子一直在手上;tool = 换成别的东西抡(null = 空手) */
export function hammer(f: number, o: { beats: number[]; from?: number; until?: number; side?: Side; k?: number; tool?: React.ReactNode }): Act | null {
  const { beats, side = 'R', k = 1 } = o;
  const from = o.from ?? beats[0] - 14;
  const until = o.until ?? beats[beats.length - 1] + 14;
  if (f < from || f > until) return null;
  const d = sgn(side);
  const i = beats.reduce((n, b, j) => (f >= b - 14 ? j : n), -1);
  const T = i < 0 ? -99 : f - beats[i];
  const tilt = poses(T, [[-14, 18], [-5, -25], [-2, -34], [0, 96], [2, 86], [4, 92], [7, 92], [13, 18]]);
  return {
    ...armOf(side, poses(T, [[-14, 12], [-5, 160], [-2, 172], [0, 12]])),
    ...holdOf(side, o.tool === null ? null : <g transform={`rotate(${d * tilt})`}>{o.tool ?? <Hammer />}</g>),
    ...plant(d * k * poses(T, [[-14, 0], [-5, -8], [-2, -10], [0, 5], [9, 0]])),
    squash: 1 + k * poses(T, [[-14, 0], [-5, 0.07], [-2, 0.09], [0, -0.16], [5, 0.03], [10, 0]]),
    look: [d * 3, T > -3 ? 2 : -2],
    face: T >= 0 && T < 5 ? { eyes: 'squeeze' } : { brows: 'firm' },
  };
}

// ───────── 翻找 ─────────
export type RummageOpt = { at: number; until: number; beat?: number; dir?: 1 | -1 };
/** 每一次往后扔东西出手的帧 */
export const rummageTosses = ({ at, until, beat = 14 }: RummageOpt) => Array.from({ length: Math.max(0, Math.floor((until - at) / beat)) }, (_, i) => at + (i + 1) * beat);
const JUNK: { rows: string[]; fill: string }[] = [
  { rows: ['XX', 'XX'], fill: colors.blue },
  { rows: ['XXX', 'X..'], fill: '#ffd34d' },
  { rows: ['X', 'X', 'X'], fill: colors.surface },
  { rows: ['.X.', 'XXX'], fill: '#ff6b6b' },
];
/** 一小堆杂物:原点 = 底边中点(翻找时放在他 dir 那边的脚前) */
export const Pile: React.FC<{ c?: number }> = ({ c = 7 }) => (
  <Bits rows={['.....Y....', '..BB.YY.R.', '.WBBBWWRRR', 'WWWBRRWWBB']} c={c} fills={{ B: colors.blue, Y: '#ffd34d', R: '#ff6b6b', W: colors.surface }} />
);
/** 翻找:at 到 until 身子朝 dir 那边弯下去、眼睛往下看、两手交替扒拉;每 beat 帧后面那只手往后上方一甩,扔出一件不要的(一格一格翻着飞出去落地) */
export function rummage(f: number, o: RummageOpt): Act | null {
  const { at, until, dir = 1 } = o;
  if (f < at - 8 || f > until + 26) return null;
  const k = Math.min(sineIO(u(f, at - 8, 8)), 1 - sineIO(u(f, until, 10)));
  const paw = Math.sin((f - at) * 1.3);
  const tosses = rummageTosses(o);
  const fling = tosses.reduce((n, t) => Math.max(n, f < t - 3 ? 0 : f < t ? (f - t + 3) / 3 : 1 - u(f, t + 2, 7)), 0);
  const front = 12 + (34 + 26 * paw) * k;
  const back = 12 + (24 - 18 * paw) * k * (1 - fling) + 140 * fling;
  return {
    ...(dir > 0 ? { aR: front, aL: back } : { aL: front, aR: back }),
    ...plant(dir * (19 * k - 7 * fling)),
    squash: 1 - 0.1 * k + 0.02 * paw * k + 0.05 * fling,
    look: [dir * 2 * k, 5 * k * (1 - fling)],
    face: { brows: 'firm' },
    above: (
      <Loc>
        {tosses.map((t, i) => {
          const w = f - t;
          if (w < 0 || w > 23) return null;
          const junk = JUNK[i % JUNK.length];
          const x = -dir * (46 + 2.2 * w);
          const y = -76 - 5 * w + 0.36 * w * w;
          return (
            <g key={i} transform={`translate(${x} ${Math.min(-5, y)}) rotate(${Math.floor(w / 3) * 90 * -dir})`} opacity={clamp01((24 - w) / 4)}>
              <Bits rows={junk.rows} c={6} fills={{ X: junk.fill }} mid />
            </g>
          );
        })}
      </Loc>
    ),
  };
}

// ───────── 递过去 ─────────
/** 小包裹:给 holdL / holdR,原点 = 手 */
export const Parcel: React.FC = () => (
  <Bits rows={['..RR..', 'BBRRBB', 'BBRRBB', 'RRRRRR', 'BBRRBB', 'BBRRBB']} c={4} fills={{ B: '#f2c879', R: '#e0483a' }} cy={-6} />
);
/** 递过去:from 起东西(item)在手上;at 帧先往回一收再伸出去(身子跟着探),等着;take 帧对方接走,手一轻往上一弹,再收回来、笑。take 之后东西归对方画 */
export function handOver(f: number, o: { at: number; take: number; from?: number; side?: Side; item?: React.ReactNode }): Act | null {
  const { at, take, from = at - 30, side = 'R' } = o;
  if (f < from || f > take + 26) return null;
  const d = sgn(side);
  const pre = f < at ? Math.sin(u(f, at - 5, 5) * Math.PI * 0.5) : Math.max(0, 1 - (f - at) / 3);
  const out = overshoot(f, at, 9, 0.12);
  const back = sineIO(u(f, take + 5, 10));
  const wait = f >= at + 10 && f < take ? 3 * Math.sin((f - at - 10) * 0.45) : 0;
  const light = f >= take ? 18 * thump(f - take, 0.3, 0.7) : 0;
  return {
    ...armOf(side, 12 + (40 * out + wait + light) * (1 - back)),
    ...holdOf(side, f < take ? (o.item === undefined ? <Parcel /> : o.item) : null),
    ...plant(d * ((8 * Math.min(1.1, out) + 0.4 * wait) * (1 - back) - 5 * pre)),
    squash: 1 - 0.05 * pre,
    look: [d * 4 * clamp01(out) * (1 - back), 0],
    face: f >= take + 2 ? { eyes: 'happy', blush: 0.6 } : undefined,
  };
}

// ───────── 抱住 ─────────
export type HugOpt = { at: number; until: number; dir?: 1 | -1; reach?: number };
/** 抱得多紧(0..1):给被抱的东西做「被挤扁」用 */
export const hugSqueeze = (f: number, { at, until }: HugOpt) => (f < at ? 0 : f < until ? 1 - 0.35 * thump(f - at, 0.3, 0.8) + 0.12 * Math.sin((f - at) * 0.5) : 1 - u(f, until, 4));
/** 抱住:东西在 dir 那边、离他 reach 远。at 前张开双手往后一仰,3 帧扑上去,at 帧贴上(压一下)、手收拢抱紧、眯眼脸红冒爱心,一下一下搂紧;until 松开退回原地 */
export function hug(f: number, o: HugOpt): Act | null {
  const { at, until, dir = 1, reach = 26 } = o;
  const T = f - at;
  if (T < -13 || f > until + 12) return null;
  const open = T < -3 ? overshoot(f, at - 13, 7, 0.14) : 1;
  const leap = f < until ? quadIn(u(T, -3, 3)) : 1 - sineIO(u(f, until, 9));
  const inAir = (T >= -3 && T < 0) || (f >= until && f < until + 9);
  const air = T < 0 ? Math.sin(Math.PI * u(T, -3, 3)) : f >= until ? Math.sin(Math.PI * u(f, until, 9)) : 0;
  const held = T >= 0 && f < until;
  const squeeze = held ? 0.5 + 0.5 * Math.sin(T * 0.5) : 0;
  const lean = T < -3 ? -7 * Math.min(1, open) : held ? 10 + 2 * squeeze : f >= until ? 10 * (1 - u(f, until, 6)) : lerp(-7, 12, u(T, -3, 3));
  const p = plant(dir * lean);
  const arms = T < 0 ? 12 + 92 * open : held ? lerp(104, 30 - 12 * squeeze, u(T, 0, 2)) : lerp(30, 12, u(f, until, 8));
  return {
    aL: arms,
    aR: arms,
    lean: p.lean,
    dx: p.dx + dir * reach * leap,
    dy: p.dy - 7 * air,
    lift: 7 * air,
    pose: inAir ? 'jump' : undefined,
    squash: T < -3 ? 1 + 0.04 * Math.min(1, open) : T < 0 ? 1.1 : held ? 1.03 - 0.13 * thump(T, 0.35, 0.8) + 0.03 * squeeze : 1 + 0.04 * air,
    look: [dir * 3, 0],
    face: held ? { eyes: 'happy', blush: 1 } : T < 0 ? { eyes: 'wide' } : undefined,
    above: held ? <KeMark kind="heart" k={Math.min(clamp01((T - 3) / 7), clamp01((until - f) / 5))} c={5} /> : undefined,
  };
}

// ───────── 抛接 ─────────
const BALL = ['.XX.', 'XWXX', 'XXXX', '.XX.'];
const BALL_FILLS = ['#ff6b6b', '#ffd34d', '#6fb1ff'];
/** 抛接三个小球:at 到 until 两手轮流出手,tempo 帧一拍(一拍出一个),球从一只手画弧飞到另一只手,弧顶比手高 h;眼睛跟着最高的球。until 之后不再出手,球接住拿在手上,再过三拍收掉 */
export function juggle(f: number, o: { at: number; until: number; tempo?: number; h?: number }): Act | null {
  const { at, until, tempo = 8, h = 58 } = o;
  const kMax = Math.floor((until - at) / tempo);
  const end = at + (kMax + 2) * tempo;
  if (f < at - 7 || f > end + tempo + 8) return null;
  const T = (f - at) / tempo;
  const Tc = Math.max(0, Math.min(T, kMax + 2));
  const mod2 = (v: number) => ((v % 2) + 2) % 2;
  // 一只手两拍一个来回:0 出手(往上送)→ 1 接住 → 往下一兜 → 再送上去
  const cyc = (q: number) => poses(q, [[0, 80], [0.3, 94], [1, 40], [1.4, 22], [2, 80]], sineIO);
  const angOf = (hand: number) => {
    const a = cyc(mod2(Tc + hand));
    if (T < 0) return lerp(12, a, sineIO(u(f, at - 7, 7)));
    return f > end ? lerp(a, 34, sineIO(u(f, end, 6))) : a;
  };
  const sideOf = (hand: number): Side => (hand === 0 ? 'R' : 'L');
  // 球在手上时从外侧(刚接住)挪到内侧(要出手):里抛外接,两个球在空中才不会撞到一起
  const IN = -14, OUT = 4;
  const inHand = (hand: number, off: number, stack = 0): Vec => {
    const [x, y] = handAt(angOf(hand), sideOf(hand));
    return [x + (hand === 0 ? 1 : -1) * off, y - 9 - stack * 13];
  };
  const A = handAt(80, 'R'), B = handAt(40, 'R');
  const ball = (b: number): Vec => {
    if (T < b) return inHand(b % 2, IN, b === 2 ? 1 : 0);
    let k = b + 3 * Math.floor((T - b) / 3);
    while (k > kMax) k -= 3;
    if (k < b) return inHand(b % 2, IN, b === 2 ? 1 : 0);
    const t = T - k;
    const fromHand = k % 2;
    if (t >= 2) return inHand(1 - fromHand, lerp(OUT, k + 3 > kMax ? -4 : IN, sineIO(t - 2)));
    const s0 = fromHand === 0 ? 1 : -1;
    return arcPoint([s0 * (A[0] + IN), A[1] - 9], [-s0 * (B[0] + OUT), B[1] - 9], t / 2, h);
  };
  const balls = [0, 1, 2].map(ball);
  const hi = balls.reduce((m, p) => (p[1] < m[1] ? p : m));
  const live = T >= 0 && f <= end;
  return {
    aR: angOf(0),
    aL: angOf(1),
    dy: live ? 1.5 * Math.sin(T * Math.PI) : 0,
    look: live ? [Math.max(-4, Math.min(4, hi[0] / 9)), -4] : [0, 0],
    face: f > end ? { eyes: 'happy' } : undefined,
    above: (
      <Loc>
        {balls.map(([x, y], i) => (
          <Bits key={i} rows={BALL} c={3.6} fills={{ X: BALL_FILLS[i], W: '#ffffff' }} cx={x} cy={y} mid />
        ))}
      </Loc>
    ),
  };
}

// ───────── 敬礼 ─────────
/** 敬礼:at 前微微一沉,at 帧 2 帧内手啪地举到额边(手掌平搭在眉上)、身子拔直、脚跟一并、手颤一下定住;out 帧利落放下 */
export function salute(f: number, o: { at: number; out?: number; side?: Side }): Act | null {
  const { at, out = at + 40, side = 'R' } = o;
  if (f < at - 5 || f > out + 9) return null;
  const d = sgn(side);
  const T = f - at, E = f - out;
  const pre = T < 0 ? Math.sin(u(f, at - 5, 5) * Math.PI * 0.5) : 0;
  const upK = T < 0 ? 0 : E < 0 ? clamp01(T / 2) : 1 - clamp01(E / 3);
  const buzz = T >= 2 && E < 0 ? thump(T - 2, 0.5, 1.6) : 0;
  const down = E >= 0 ? thump(E - 3, 0.4, 0.9) * (E >= 3 ? 1 : 0) : 0;
  const snap = T >= 0 && T < 4;
  return {
    // 手斜着举到头角外侧,手掌平着搭回眉上(胳膊肘朝外的那个三角)
    ...armOf(side, 12 + 93 * upK + 5 * buzz),
    ...holdOf(side, upK > 0.9 ? <Palm d={d} ext={28} h={9} y={-13} /> : null),
    squash: (1 - 0.06 * pre) * (1 + 0.07 * upK + 0.03 * buzz - 0.04 * down),
    dy: snap ? -3 * Math.sin((Math.PI * T) / 4) : 0,
    lean: d * -1.5 * pre,
    look: [0, 0],
    face: { eyes: 'dot', brows: 'firm' },
    above: snap ? <Loc><Ticks x={handAt(105, side)[0] + d * 4} y={-78} d={d} w={T} /></Loc> : undefined,
  };
}

// ───────── 拍灰 ─────────
export type DustOffOpt = { at: number; times?: number; gap?: number };
/** 每一下拍到身上的帧(单数下右手、双数下左手) */
export const dustOffPats = ({ at, times = 4, gap = 8 }: DustOffOpt) => Array.from({ length: times }, (_, i) => at + i * Math.max(6, gap));
/** 拍灰:at 起两只手轮流抬起来往身上拍,一共 times 下、隔 gap 帧;每拍一下身子往另一边一让、那一侧飞出几粒灰;拍完满意地一笑 */
export function dustOff(f: number, o: DustOffOpt): Act | null {
  const pats = dustOffPats(o);
  const last = pats[pats.length - 1];
  if (f < o.at - 6 || f > last + 22) return null;
  const bump = (t: number) => (t < -5 ? 0 : t < -1 ? 76 * sineIO((t + 5) / 4) : t <= 0 ? 76 * -t : t < 4 ? 14 * Math.sin((Math.PI * t) / 4) : 0);
  let aR = 12, aL = 12, lean = 0, hit = 0;
  pats.forEach((p, i) => {
    const t = f - p;
    const d = i % 2 ? -1 : 1;
    if (d > 0) aR += bump(t);
    else aL += bump(t);
    lean += -d * 4.5 * thump(t, 0.4, 0.7);
    hit += thump(t, 0.4, 0.9);
  });
  const done = f > last + 4;
  return {
    aL,
    aR,
    ...plant(lean),
    squash: 1 - 0.05 * hit,
    look: done ? [0, 0] : [0, 3],
    face: done ? { eyes: 'happy', blush: 0.5 } : undefined,
    above: (
      <Loc>
        {pats.map((p, i) => {
          const t = f - p;
          if (t < 0 || t > 13) return null;
          const d = i % 2 ? -1 : 1;
          const e = 1 - Math.pow(1 - t / 13, 2);
          return (
            <g key={i} opacity={Math.min(1, 1.5 * (1 - t / 14))}>
              {[0, 1, 2, 3].map((j) => {
                const c = (11 - 1.5 * j) * (1 - 0.45 * e);
                return <rect key={j} x={d * (48 + (14 + 9 * j) * e) - c / 2} y={-34 - (j * 9 + 4) * e - (j % 2) * 8 + 5 * e * e - c / 2} width={c} height={c} fill={DUSTY} />;
              })}
            </g>
          );
        })}
      </Loc>
    ),
  };
}
