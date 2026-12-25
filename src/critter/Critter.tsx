import React from 'react';
import { clamp, emote, mixColor, rand, stepNo } from './critterCore';

/**
 * 小克 / 小金 —— 陈与小金的两个角色(手绘方块小动物,一拍二 12fps 手工感)。
 *   小克:橙红宽方块,四腿;小金(代码里叫 qing):薄荷绿高方块,两腿,黄贝雷帽,斜挎拍立得。
 * 来源:《日落大道》MV(2026-10-04-sunset-boulevard-mv/src/mv2/Critter.tsx)画出来,
 *   流程全公开 / Claude Code Mods 两片原样各抄一份后晋升(三份一致)。
 * 本地坐标:原点 = 脚底中心,向上为负。x/y/s 放到世界里。表情换的时候传 pop(换后秒数)→ 预备—夸张—回弹。
 * 颜色纪律:角色身上的颜色是角色定色(身份的一部分),不是 theme token,不跟品牌色走。
 * 用法:<Ke x y s pose face … /> / <Qing … />;进度条里走的版本见 ./XiaokeChapterBar。
 */

export const INK = '#2a2120';

export type Eyes =
  | 'dot'
  | 'happy'
  | 'closed'
  | 'squeeze'
  | 'wide'
  | 'star'
  | 'spiral'
  | 'heart'
  | 'line'
  | 'cry'
  | 'tiny'
  | 'x';
export type Mouth = 'none' | 'smile' | 'grin' | 'o' | 'O' | 'flat' | 'wobble' | 'frown' | 'wail' | 'tongue' | 'cat' | 'teeth' | 'toast';
export type Brows = 'none' | 'worry' | 'angry' | 'up' | 'firm';
export type Pose = 'stand' | 'walk' | 'run' | 'sit' | 'jump' | 'lie' | 'tremble';

export type Face = { eyes?: Eyes; mouth?: Mouth; brows?: Brows; blush?: number };

export type CritterProps = {
  x: number;
  y: number;
  s?: number;
  pose?: Pose;
  phase?: number;
  face?: Face;
  look?: [number, number];
  blink?: number;
  /** 换表情后的秒数(驱动预备—夸张—回弹);undefined = 不弹 */
  pop?: number;
  popK?: number;
  squash?: number;
  lean?: number;
  flip?: boolean;
  /** 手臂角度(度):0 垂下,90 平举,170 举高 */
  aL?: number;
  aR?: number;
  holdL?: React.ReactNode;
  holdR?: React.ReactNode;
  /** 眼泪:0..1;tearT 驱动泪滴 */
  tears?: number;
  tearT?: number;
  /** 身体染色(夜晚/夕阳/恶心发绿) */
  tint?: string;
  tintK?: number;
  opacity?: number;
  /** 头顶挂件(本地坐标,原点 = 头顶中心,不跟着压扁) */
  above?: React.ReactNode;
  /** 背包鼓胀(仅小克) */
  pack?: number;
  /** 帽子(仅小金) */
  hat?: boolean;
  /** 斜挎相机(仅小金) */
  strap?: boolean;
  /** 脸发绿(恶心):0..1,额头一片绿 + 竖线 */
  green?: number;
  /** 挡在眼睛上的道具(望远镜等),本地坐标原点 = 双眼中点 */
  eyeProp?: React.ReactNode;
  /** 背影 */
  back?: boolean;
  /** 剪影程度 */
  sil?: number;
  silColor?: string;
};

type Spec = {
  bw: number;
  bh: number;
  rx: number;
  legs: number[];
  legW: number;
  legH: number;
  body: string;
  leg: string;
  eyeSep: number;
  eyeY: number;
  armLen: number;
};

const KE: Spec = { bw: 84, bh: 56, rx: 8, legs: [-36, -22, 12, 26], legW: 10, legH: 20, body: '#d9573f', leg: '#b0402d', eyeSep: 15, eyeY: 20, armLen: 24 };
const QING: Spec = { bw: 64, bh: 74, rx: 16, legs: [-17, 6], legW: 11, legH: 18, body: '#7cc6b5', leg: '#4f988a', eyeSep: 12, eyeY: 30, armLen: 22 };

const Critter: React.FC<CritterProps & { spec: Spec; kind: 'ke' | 'qing' }> = (p) => {
  const { spec, kind } = p;
  const {
    x,
    y,
    s = 1,
    pose = 'stand',
    phase = 0,
    face = {},
    look = [0, 0],
    blink = 0,
    pop,
    popK = 1,
    squash = 1,
    lean = 0,
    flip = false,
    aL = 12,
    aR = 12,
    holdL,
    holdR,
    tears = 0,
    tearT = 0,
    tint,
    tintK = 0,
    opacity = 1,
    above,
    pack = 0,
    hat = kind === 'qing',
    strap = false,
    back = false,
    eyeProp,
    green = 0,
    sil = 0,
    silColor = '#2a1a33',
  } = p;
  const eyes = face.eyes ?? 'dot';
  const mouth = face.mouth ?? 'none';
  const brows = face.brows ?? 'none';
  const blush = face.blush ?? 0;

  const sw = 2.7 * Math.pow(Math.min(1, 2.6 / Math.abs(s)), 0.55);
  const tintC = (c: string) => {
    let o = c;
    if (tint && tintK > 0) o = mixColor(o, tint, tintK);
    if (sil > 0) o = mixColor(o, silColor, sil);
    return o;
  };
  const bodyC = tintC(spec.body);
  const legC = tintC(spec.leg);
  const ink = sil > 0 ? mixColor(INK, '#120a14', sil) : INK;

  // ---- 动作 ----
  const e = pop !== undefined ? emote(pop, popK) : { sx: 1, sy: 1, dy: 0 };
  let bob = e.dy;
  let rot = lean;
  let sy = e.sy * squash;
  let sx = e.sx / Math.sqrt(squash);
  const lift = spec.legs.map(() => 0);
  const swing = spec.legs.map(() => 0);
  let legH = spec.legH;
  let sink = 0;
  if (pose === 'walk') {
    bob += -Math.abs(Math.sin(phase)) * 5;
    rot += Math.sin(phase * 2) * 2;
    spec.legs.forEach((_, i) => {
      const ph = phase + (i % 2 === 0 ? 0 : Math.PI);
      lift[i] = Math.max(0, Math.sin(ph)) * 7;
      swing[i] = Math.cos(ph) * 5;
    });
  } else if (pose === 'run') {
    bob += -Math.abs(Math.sin(phase)) * 16;
    rot += 10 + Math.sin(phase * 2) * 3;
    const land = Math.pow(Math.max(0, Math.cos(phase * 2)), 6);
    sy *= 1 - land * 0.1;
    sx *= 1 + land * 0.08;
    spec.legs.forEach((_, i) => {
      const ph = phase * 2 + (i % 2 === 0 ? 0 : Math.PI) + (i < 2 ? 0 : 0.6);
      lift[i] = Math.max(0, Math.sin(ph)) * 14;
      swing[i] = Math.cos(ph) * 12;
    });
  } else if (pose === 'sit') {
    legH = 7;
    sink = 13;
  } else if (pose === 'lie') {
    legH = 4;
    sink = 16;
    sy *= 0.92;
    sx *= 1.06;
    bob += Math.sin(phase) * 1.2;
  } else if (pose === 'jump') {
    spec.legs.forEach((_, i) => {
      lift[i] = 9;
      swing[i] = (i < spec.legs.length / 2 ? -1 : 1) * 4;
    });
  } else if (pose === 'tremble') {
    const j = (rand(stepNo(phase) * 3.1) - 0.5) * 2;
    rot += j * 2.5;
    spec.legs.forEach((_, i) => {
      swing[i] = (rand(stepNo(phase) * 7 + i) - 0.5) * 6;
    });
  }

  const top = -(legH + spec.bh) + sink;
  const bot = top + spec.bh;
  const midY = top + spec.bh / 2;
  const hw = spec.bw / 2;

  // ---- 脸 ----
  const ex = [-spec.eyeSep + look[0], spec.eyeSep + look[0]];
  const ey = top + spec.eyeY + look[1];
  const st = { stroke: ink, strokeWidth: 3.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

  const eyeNode = (() => {
    switch (eyes) {
      case 'happy':
        return ex.map((e) => <path key={e} d={`M${e - 7} ${ey + 3} Q${e} ${ey - 7} ${e + 7} ${ey + 3}`} {...st} />);
      case 'closed':
        return ex.map((e) => <path key={e} d={`M${e - 7} ${ey} Q${e} ${ey + 6} ${e + 7} ${ey}`} {...st} />);
      case 'cry':
        return ex.map((e, i) => <path key={e} d={`M${e - 7} ${ey + (i ? -2 : 2)} L${e + 7} ${ey + (i ? 2 : -2)}`} {...st} strokeWidth={3.6} />);
      case 'squeeze':
        return (
          <g {...st} strokeWidth={3.6}>
            <path d={`M${ex[0] - 6} ${ey - 5} L${ex[0] + 5} ${ey} L${ex[0] - 6} ${ey + 5}`} />
            <path d={`M${ex[1] + 6} ${ey - 5} L${ex[1] - 5} ${ey} L${ex[1] + 6} ${ey + 5}`} />
          </g>
        );
      case 'wide':
        return ex.map((e) => (
          <g key={e}>
            <circle cx={e} cy={ey} r={9.5} fill="#fffaf0" stroke={ink} strokeWidth={2.4} />
            <circle cx={e + look[0] * 0.35} cy={ey + look[1] * 0.3} r={4.6} fill={ink} />
            <circle cx={e + look[0] * 0.35 - 1.6} cy={ey - 2} r={1.6} fill="#fff" />
          </g>
        ));
      case 'tiny':
        return ex.map((e) => <circle key={e} cx={e} cy={ey} r={2.6} fill={ink} />);
      case 'line':
        return ex.map((e) => <line key={e} x1={e - 6} y1={ey} x2={e + 6} y2={ey} {...st} />);
      case 'x':
        return ex.map((e) => (
          <g key={e} {...st}>
            <line x1={e - 5} y1={ey - 5} x2={e + 5} y2={ey + 5} />
            <line x1={e + 5} y1={ey - 5} x2={e - 5} y2={ey + 5} />
          </g>
        ));
      case 'star':
        return ex.map((e) => (
          <path
            key={e}
            d={`M${e} ${ey - 10} L${e + 3} ${ey - 3} L${e + 10} ${ey} L${e + 3} ${ey + 3} L${e} ${ey + 10} L${e - 3} ${ey + 3} L${e - 10} ${ey} L${e - 3} ${ey - 3} Z`}
            fill="#ffd34d"
            stroke={ink}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
        ));
      case 'heart':
        return ex.map((e) => (
          <path key={e} d={`M${e} ${ey + 7} C${e - 12} ${ey - 2} ${e - 6} ${ey - 11} ${e} ${ey - 4} C${e + 6} ${ey - 11} ${e + 12} ${ey - 2} ${e} ${ey + 7}Z`} fill="#ff5d73" stroke={ink} strokeWidth={1.8} />
        ));
      case 'spiral':
        return ex.map((e, i) => {
          const a0 = stepNo(phase) * 0.9 * (i ? 1 : -1);
          const pts: string[] = [];
          for (let k = 0; k <= 24; k++) {
            const a = a0 + k * 0.5;
            const r = 1 + k * 0.33;
            pts.push(`${e + Math.cos(a) * r},${ey + Math.sin(a) * r}`);
          }
          return <polyline key={e} points={pts.join(' ')} {...st} strokeWidth={2.2} />;
        });
      default: {
        const ry = 6.8 * (1 - blink) + 0.8;
        return ex.map((e) => (
          <g key={e}>
            <ellipse cx={e} cy={ey} rx={4.3} ry={ry} fill={sil > 0.6 ? '#ffe6c4' : ink} />
            {blink < 0.5 && sil < 0.6 ? <circle cx={e - 1.2} cy={ey - 3} r={1.6} fill="#fff" /> : null}
          </g>
        ));
      }
    }
  })();

  const browNode = (() => {
    const by = ey - 12;
    const b = (d: string, k: string) => <path key={k} d={d} {...st} strokeWidth={3} />;
    switch (brows) {
      case 'worry':
        return [b(`M${ex[0] - 7} ${by + 1} L${ex[0] + 5} ${by - 4}`, 'l'), b(`M${ex[1] + 7} ${by + 1} L${ex[1] - 5} ${by - 4}`, 'r')];
      case 'angry':
        return [b(`M${ex[0] - 7} ${by - 4} L${ex[0] + 6} ${by + 2}`, 'l'), b(`M${ex[1] + 7} ${by - 4} L${ex[1] - 6} ${by + 2}`, 'r')];
      case 'up':
        return [b(`M${ex[0] - 6} ${by - 3} Q${ex[0]} ${by - 9} ${ex[0] + 6} ${by - 3}`, 'l'), b(`M${ex[1] - 6} ${by - 3} Q${ex[1]} ${by - 9} ${ex[1] + 6} ${by - 3}`, 'r')];
      case 'firm':
        return [b(`M${ex[0] - 7} ${by - 2} L${ex[0] + 6} ${by}`, 'l'), b(`M${ex[1] + 7} ${by - 2} L${ex[1] - 6} ${by}`, 'r')];
      default:
        return null;
    }
  })();

  const mouthNode = (() => {
    const my = ey + 13;
    const mx = look[0] * 0.9;
    const m = { stroke: ink, strokeWidth: 2.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
    switch (mouth) {
      case 'smile':
        return <path d={`M${mx - 6} ${my} Q${mx} ${my + 6} ${mx + 6} ${my}`} {...m} fill="none" />;
      case 'grin':
        return (
          <g>
            <path d={`M${mx - 10} ${my - 2} L${mx + 10} ${my - 2} Q${mx + 9} ${my + 12} ${mx} ${my + 12} Q${mx - 9} ${my + 12} ${mx - 10} ${my - 2}Z`} fill="#5a1f22" {...m} />
            <path d={`M${mx - 5} ${my + 9} Q${mx} ${my + 4} ${mx + 5} ${my + 9}`} fill="#ff8a8a" />
          </g>
        );
      case 'o':
        return <ellipse cx={mx} cy={my + 2} rx={3.6} ry={4.6} fill="#5a1f22" {...m} strokeWidth={2} />;
      case 'O':
        return <ellipse cx={mx} cy={my + 4} rx={7} ry={9} fill="#5a1f22" {...m} />;
      case 'flat':
        return <line x1={mx - 5} y1={my + 2} x2={mx + 5} y2={my + 2} {...m} />;
      case 'frown':
        return <path d={`M${mx - 6} ${my + 4} Q${mx} ${my - 2} ${mx + 6} ${my + 4}`} {...m} fill="none" />;
      case 'wobble':
        return <path d={`M${mx - 9} ${my + 2} q2.25 -3.4 4.5 0 q2.25 3.4 4.5 0 q2.25 -3.4 4.5 0 q2.25 3.4 4.5 0`} {...m} strokeWidth={2.4} fill="none" />;
      case 'wail': {
        const o = 1 + 0.15 * Math.sin(stepNo(phase) * 2.1);
        return (
          <g>
            <path d={`M${mx - 11} ${my - 3} L${mx + 11} ${my - 3} L${mx + 7} ${my + 13 * o} L${mx - 7} ${my + 13 * o}Z`} fill="#5a1f22" {...m} />
            <path d={`M${mx - 5} ${my + 11 * o} Q${mx} ${my + 6} ${mx + 5} ${my + 11 * o}`} fill="#ff8a8a" />
          </g>
        );
      }
      case 'tongue':
        return (
          <g>
            <path d={`M${mx - 8} ${my + 1} Q${mx} ${my - 3} ${mx + 8} ${my + 1}`} {...m} fill="none" />
            <path d={`M${mx - 1} ${my} q2 11 8 9 q4 -2 0 -10`} fill="#ff7f8f" stroke={ink} strokeWidth={2} />
          </g>
        );
      case 'cat':
        return <path d={`M${mx - 8} ${my} q4 5 8 0 q4 5 8 0`} {...m} fill="none" />;
      case 'teeth':
        return (
          <g>
            <rect x={mx - 10} y={my - 3} width={20} height={9} rx={2} fill="#fffaf0" {...m} strokeWidth={2.2} />
            <line x1={mx - 10} y1={my + 1.5} x2={mx + 10} y2={my + 1.5} stroke={ink} strokeWidth={1.5} />
          </g>
        );
      case 'toast':
        return (
          <g transform={`translate(${mx + 6} ${my + 2}) rotate(-8)`}>
            <rect x={-6} y={-8} width={26} height={22} rx={7} fill="#f2c46d" stroke={ink} strokeWidth={2.4} />
            <rect x={-2} y={-4} width={18} height={14} rx={4} fill="#fbe3a8" />
          </g>
        );
      default:
        return null;
    }
  })();

  // 眼泪:hold > 0.6 时是两道「瀑布」,否则是眼角水光 + 零星泪滴
  const tearNode =
    tears > 0 ? (
      <g opacity={Math.min(1, tears * 1.6)}>
        {ex.map((e) => (
          <ellipse key={e} cx={e} cy={ey + 6} rx={6} ry={2.8} fill="#bfe8ff" opacity={0.9} />
        ))}
        {tears > 0.6
          ? ex.map((e, i) => {
              const side = i ? 1 : -1;
              const w = 7;
              const L = 34 + 6 * Math.sin(stepNo(tearT) * 1.7 + i);
              return (
                <g key={'w' + e}>
                  <path
                    d={`M${e - w / 2} ${ey + 5} Q${e + side * 16} ${ey + 12} ${e + side * (20 + L * 0.5)} ${ey + 8 + L} L${e + side * (20 + L * 0.5) + side * w} ${ey + 8 + L} Q${e + side * 20 + w} ${ey + 10} ${e + w / 2} ${ey + 5}Z`}
                    fill="#a9defa"
                    stroke="#3d8cc4"
                    strokeWidth={1.6}
                    strokeLinejoin="round"
                  />
                  {[0, 1, 2].map((k) => {
                    const l = (stepNo(tearT) / 6 + k / 3 + i * 0.17) % 1;
                    return <circle key={k} cx={e + side * (22 + L * 0.5 + l * 26)} cy={ey + 8 + L - 10 + l * l * 50} r={3.4 * (1 - l * 0.5)} fill="#bfe8ff" stroke="#3d8cc4" strokeWidth={1.2} opacity={1 - l} />;
                  })}
                </g>
              );
            })
          : [0, 1].map((k) => {
              const l = (tearT * 0.9 + k * 0.5) % 1;
              const e = ex[k] + (k ? 5 : -5);
              return <path key={k} d="M0 -6 Q5 1 0 5 Q-5 1 0 -6Z" transform={`translate(${e} ${ey + 8 + l * l * 40})`} fill="#d6f1ff" stroke="#3d8cc4" strokeWidth={1.2} opacity={(1 - l) * clamp(tears * 2)} />;
            })}
      </g>
    ) : null;

  // ---- 手臂 ----
  const shoulderY = top + spec.bh * 0.5;
  const arm = (side: -1 | 1, ang: number, hold?: React.ReactNode) => {
    const a = (ang * Math.PI) / 180;
    const sxp = side * (hw - 3);
    const hx = sxp + side * Math.sin(a) * spec.armLen;
    const hy = shoulderY + Math.cos(a) * spec.armLen;
    return (
      <g key={side}>
        <line x1={sxp} y1={shoulderY} x2={hx} y2={hy} stroke={ink} strokeWidth={13} strokeLinecap="round" />
        <line x1={sxp} y1={shoulderY} x2={hx} y2={hy} stroke={bodyC} strokeWidth={13 - sw * 2} strokeLinecap="round" />
        {hold ? <g transform={`translate(${hx} ${hy})`}>{hold}</g> : null}
      </g>
    );
  };

  // ---- 小克背包 ----
  const packNode =
    pack > 0 ? (
      <g transform={`translate(${-hw - 4} ${top + 6}) scale(${1 + pack * 0.35})`}>
        <rect x={-34} y={-10} width={42} height={54} rx={13} fill={tintC('#7a5aa6')} stroke={ink} strokeWidth={sw} />
        <rect x={-28} y={14} width={30} height={18} rx={5} fill={tintC('#614590')} stroke={ink} strokeWidth={sw * 0.8} />
        <path d={`M-34 -2 Q-13 ${-24 - pack * 12} 8 -2`} fill={tintC('#8c6cbb')} stroke={ink} strokeWidth={sw} />
        {pack > 0.6 ? <path d="M-24 -10 l4 -14 l5 10 l6 -12 l3 14" fill="#ffd34d" stroke={ink} strokeWidth={sw * 0.7} strokeLinejoin="round" /> : null}
      </g>
    ) : null;

  // ---- 小金贝雷帽 & 斜挎相机 ----
  const hatNode =
    kind === 'qing' && hat ? (
      <g transform={`translate(${6} ${top + 2}) rotate(-10)`}>
        <Beret sw={sw} tint={tintC} ink={ink} />
      </g>
    ) : null;
  const strapNode =
    kind === 'qing' && strap ? (
      <g>
        <line x1={-hw + 8} y1={top + 4} x2={hw - 10} y2={bot - 10} stroke={tintC('#6b4a3a')} strokeWidth={4} />
        <g transform={`translate(${hw - 12} ${bot - 14})`}>
          <rect x={-11} y={-9} width={22} height={17} rx={3} fill={tintC('#f3ead8')} stroke={ink} strokeWidth={sw * 0.8} />
          <circle cx={0} cy={0} r={4.5} fill={tintC('#3a3f4a')} stroke={ink} strokeWidth={1.4} />
        </g>
      </g>
    ) : null;

  const legs = spec.legs.map((lx, i) => (
    <rect
      key={i}
      x={lx + swing[i] * 0.5}
      y={bot - 2 - lift[i] * 0.3}
      width={spec.legW}
      height={Math.max(2, legH + 2 - lift[i] * 0.7)}
      rx={3}
      fill={legC}
      stroke={ink}
      strokeWidth={sw * 0.85}
    />
  ));

  return (
    <g transform={`translate(${x} ${y}) scale(${s * (flip ? -1 : 1)} ${s})`} opacity={opacity}>
      <g transform={`translate(0 ${bob}) rotate(${rot} 0 ${midY}) translate(0 ${-0}) scale(${sx} ${sy})`}>
        {packNode}
        {legs}
        {arm(-1, aL, holdL)}
        <rect x={-hw} y={top} width={spec.bw} height={spec.bh} rx={spec.rx} fill={bodyC} stroke={ink} strokeWidth={sw} />
        {/* 高光一笔 */}
        {sil < 0.5 ? <path d={`M${-hw + 9} ${top + 7} Q${-hw + 17} ${top + 5} ${-hw + 25} ${top + 6}`} stroke="rgba(255,244,230,.65)" strokeWidth={3} strokeLinecap="round" fill="none" /> : null}
        {green > 0 ? (
          <g opacity={clamp(green)}>
            <rect x={-hw + sw / 2} y={top + sw / 2} width={spec.bw - sw} height={spec.bh * 0.62} rx={spec.rx * 0.8} fill="#7cc46a" opacity={0.75} />
            {[-0.3, -0.1, 0.1, 0.3].map((k) => (
              <line key={k} x1={k * spec.bw} y1={top + 4} x2={k * spec.bw} y2={top + spec.bh * 0.32} stroke="#3d7a3a" strokeWidth={2.4} strokeLinecap="round" />
            ))}
          </g>
        ) : null}
        {strapNode}
        {!back && blush > 0 ? (
          <g fill="#ff8f9a" opacity={clamp(blush) * 0.75 * (1 - sil)}>
            <ellipse cx={ex[0] - 9} cy={ey + 11} rx={7} ry={3.8} />
            <ellipse cx={ex[1] + 9} cy={ey + 11} rx={7} ry={3.8} />
            {blush > 1 ? (
              <g stroke="#e0506a" strokeWidth={1.4}>
                {[-1, 0, 1].map((k) => (
                  <line key={k} x1={ex[0] - 9 + k * 4 - 1} y1={ey + 13} x2={ex[0] - 9 + k * 4 + 1} y2={ey + 9} />
                ))}
                {[-1, 0, 1].map((k) => (
                  <line key={'r' + k} x1={ex[1] + 9 + k * 4 - 1} y1={ey + 13} x2={ex[1] + 9 + k * 4 + 1} y2={ey + 9} />
                ))}
              </g>
            ) : null}
          </g>
        ) : null}
        {back ? null : browNode}
        {back ? null : eyeNode}
        {back ? null : mouthNode}
        {back ? null : tearNode}
        {hatNode}
        {eyeProp ? <g transform={`translate(${look[0]} ${ey})`}>{eyeProp}</g> : null}
        {arm(1, aR, holdR)}
      </g>
      {above ? <g transform={`translate(0 ${top - 16 + bob * 0.6})`}>{above}</g> : null}
    </g>
  );
};

export const Beret: React.FC<{ sw?: number; tint?: (c: string) => string; ink?: string }> = ({ sw = 2.6, tint = (c) => c, ink = INK }) => (
  <g>
    <path d="M-30 2 Q-30 -16 2 -17 Q32 -16 30 0 Q14 6 -30 2Z" fill={tint('#f2c14e')} stroke={ink} strokeWidth={sw} strokeLinejoin="round" />
    <path d="M2 -17 l1 -8" stroke={ink} strokeWidth={sw * 1.4} strokeLinecap="round" />
    <path d="M-18 -9 Q-4 -13 10 -11" stroke="rgba(255,250,230,.7)" strokeWidth={2.4} fill="none" strokeLinecap="round" />
  </g>
);

export const Ke: React.FC<CritterProps> = (p) => <Critter {...p} spec={KE} kind="ke" />;
export const Qing: React.FC<CritterProps> = (p) => <Critter {...p} spec={QING} kind="qing" />;

/** 角色头顶(世界坐标),方便把符号挂在头上 */
export const headTop = (kind: 'ke' | 'qing', x: number, y: number, s: number, pose: Pose = 'stand') => {
  const spec = kind === 'ke' ? KE : QING;
  const sink = pose === 'sit' ? 13 : pose === 'lie' ? 16 : 0;
  const legH = pose === 'sit' ? 7 : pose === 'lie' ? 4 : spec.legH;
  return { x, y: y + (-(legH + spec.bh) + sink) * s };
};

/** 眨眼:每隔几秒眨一下(12fps 步进) */
export const blinkAt = (t: number, seed = 0) => {
  const period = 3.1 + seed * 0.7;
  const u = ((t + seed * 1.3) % period) / period;
  return u > 0.955 ? 1 : 0;
};
