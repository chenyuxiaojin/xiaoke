import type {Face, Pose} from './Critter';
import {rand} from './critterCore';

// 进度条里的小克 + 小金(代码里叫 qing;《日落大道》MV 那一对;小陈 10-12:「结伴而行,你追我赶,或者走一走又停下来想一想」)。
// 两人围着进度条的「走到哪」(head = 画布宽 × 帧 / 总帧)走,行为按帧确定性地推演一遍(模块加载时一次算完,每帧查表):
//  · 平时:前面那个比 head 走得略慢(慢慢落后),后面那个跟在他身后 ~40px;落后太多就小跑追上,跑到 head 前头太多就停下来等(回头看)
//  · 「想一想」:前面那个停下,旁边冒「…」;另一个走过他身边再回头看「?」;想通了冒「!」,一路跑着超过去
//  · 「你追我赶」:后面那个突然冲刺超车,前面那个「!」一下追上去反超,来回两轮
//  · 跨章节分段线:两人一起蹦一下(帧号由调用方传进来)
// 只往前走不倒退(head 一秒才挪 4px,倒退会像太空步)。脚步相位按走过的距离算,脚不打滑。

export type Who = 'ke' | 'qing';
export type DuoState = {x: number; pose: Pose; face: Face; bubble: '' | '…' | '?' | '!'; look: number; flip: boolean; hop: number; dist: number};

type Act = {kind: 'think' | 'pass' | 'chase' | 'none'; until: number; target?: number; delay?: number};

const FPS = 30; // 推演按 30fps 写死;别的帧率的片子换算 hops 帧号或改这里
const GAP = 40; // 后面那个跟在前面那个身后多远
const WALK = 3.4; // px/s:平时比 head(约 4.2px/s)走得略慢,慢慢落后,靠「想通了追上去」「你追我赶」的冲刺补回来
const RUN = 46;
const MAX_AHEAD = 20; // 最多跑到 head 前面多远,再往前就停下来等(回头看)
const MAX_BEHIND = 70; // 落后 head 超过这么多就小跑追

export const simulateDuo = (total: number, width: number, hops: number[]) => {
  const head = (f: number) => (width * f) / total;
  const out: Record<Who, DuoState[]> = {ke: [], qing: []};
  const st: Record<Who, {x: number; act: Act; dist: number; bubble: DuoState['bubble']; bubbleUntil: number; pop: number; v: number}> = {
    ke: {x: 40, act: {kind: 'none', until: 0}, dist: 0, bubble: '', bubbleUntil: 0, pop: -99, v: 0},
    qing: {x: 0, act: {kind: 'none', until: 0}, dist: 0, bubble: '', bubbleUntil: 0, pop: -99, v: 0},
  };
  // 事件表:6 秒起,每 9–15 秒一件;想一想 / 你追我赶 交替为主,偶尔连着两次想一想
  const events: Array<{f: number; kind: 'think' | 'chase'}> = [];
  for (let f = 6 * FPS, i = 0; f < total - 12 * FPS; i++) {
    events.push({f, kind: rand(i * 7.31) < 0.58 ? 'think' : 'chase'});
    f += Math.round((9 + rand(i * 3.17) * 6) * FPS);
  }
  let ev = 0;
  const other = (w: Who): Who => (w === 'ke' ? 'qing' : 'ke');
  for (let f = 0; f < total; f++) {
    const front: Who = st.ke.x >= st.qing.x ? 'ke' : 'qing';
    const back = other(front);
    const h = head(f);
    // 触发事件
    if (ev < events.length && f >= events[ev].f) {
      const e = events[ev++];
      if (e.kind === 'think') {
        st[front].act = {kind: 'think', until: f + 84};
        st[front].bubble = '…';
        st[front].bubbleUntil = f + 84;
        st[back].act = {kind: 'pass', until: f + 84, target: Math.min(st[front].x + 30, h + MAX_AHEAD)};
      } else {
        const a = Math.min(st[front].x + 34, h + MAX_AHEAD);
        st[back].act = {kind: 'chase', until: f + 120, target: a};
        st[front].act = {kind: 'chase', until: f + 120, target: Math.min(a + 34, h + MAX_AHEAD + 30), delay: f + 14};
      }
    }
    for (const w of ['ke', 'qing'] as Who[]) {
      const s = st[w];
      const o = st[other(w)];
      let v = 0;
      let pose: Pose = 'stand';
      let look = 0;
      let flip = false;
      const a = s.act;
      if (a.kind !== 'none' && f >= a.until) {
        // 想完了:「!」→ 跑着超过去
        if (a.kind === 'think') {
          s.bubble = '!';
          s.bubbleUntil = f + 16;
          s.pop = f;
          s.act = {kind: 'chase', until: f + 150, target: Math.min(o.x + 30, h + MAX_AHEAD + 10), delay: f + 8};
        } else if (a.kind === 'pass') {
          s.act = {kind: 'none', until: 0};
        } else s.act = {kind: 'none', until: 0};
      }
      const act = s.act;
      if (act.kind === 'think') {
        pose = 'stand';
        look = -2;
      } else if (act.kind === 'pass') {
        if (s.x < (act.target ?? s.x)) {
          v = WALK * 1.6;
          pose = 'walk';
        } else {
          // 走过去了,回头看他
          flip = true;
          if (s.bubble !== '?' && s.bubbleUntil < f) {
            s.bubble = '?';
            s.bubbleUntil = act.until;
          }
        }
      } else if (act.kind === 'chase') {
        if (act.delay !== undefined && f < act.delay) {
          pose = 'stand';
          if (s.bubble !== '!') {
            s.bubble = '!';
            s.bubbleUntil = act.delay + 6;
            s.pop = f;
          }
        } else if (s.x < (act.target ?? s.x)) {
          v = RUN;
          pose = 'run';
        } else s.act = {kind: 'none', until: 0};
      } else {
        // 平时
        const isFront = w === front;
        if (isFront) {
          if (s.x < h - MAX_BEHIND) {
            v = RUN * 0.6;
            pose = 'run';
          } else if (s.x < h + MAX_AHEAD) {
            v = WALK;
            pose = 'walk';
          } else {
            pose = 'stand'; // 跑到前头等着:回头看后面那个
            flip = true;
          }
        } else {
          const target = o.x - GAP;
          if (s.x < target - 30) {
            v = RUN * 0.7;
            pose = 'run';
          } else if (s.x < target - 4) {
            v = WALK * 1.5;
            pose = 'walk';
          } else if (o.v > 0 && s.x < target + 2) {
            v = Math.min(o.v, WALK); // 跟上了:和前面那个同步走,不走走停停
            pose = 'walk';
          } else pose = 'stand';
        }
      }
      s.v = v;
      const dx = v / FPS;
      s.x += dx;
      s.dist += dx;
      if (s.bubbleUntil < f) s.bubble = '';
      // 跨章节:两人一起蹦
      const since = Math.min(...hops.map((t) => (f >= t ? f - t : Infinity)));
      const hop = since < 14 ? Math.sin((Math.PI * since) / 14) : 0;
      const happy = since < 34;
      const face: Face =
        s.bubble === '…'
          ? {eyes: 'dot', mouth: 'flat', brows: 'worry'}
          : s.bubble === '!'
            ? {eyes: 'wide', mouth: 'O', brows: 'up'}
            : s.bubble === '?'
              ? {eyes: 'dot', mouth: 'o', brows: 'up'}
              : pose === 'run'
                ? {eyes: 'happy', mouth: 'grin', blush: 0.6}
                : happy
                  ? {eyes: 'happy', mouth: 'smile', blush: 0.8}
                  : {eyes: 'dot', mouth: 'smile'};
      out[w].push({x: s.x, pose: hop > 0 ? 'jump' : pose, face, bubble: s.bubble, look: look || (flip ? 0 : 2), flip, hop, dist: s.dist});
    }
  }
  return out;
};

/**
 * 只有小克一个人在条里走(本片用这个;小陈 11-05:「小克就一个吧,不要小金了」)。
 * 行为是上面两人版拆掉「互动」那部分:平时跟着 head 走(略慢,落后多了小跑追上,跑到前头多了停下等);
 * 每 9–15 秒一件事:「想一想」(停下冒「…」→「!」→ 跑一段)或「小冲刺」(「!」一下跑到 head 前头);跨章节蹦一下。
 */
export const simulateSolo = (total: number, width: number, hops: number[]): DuoState[] => {
  const head = (f: number) => (width * f) / total;
  const events: Array<{f: number; kind: 'think' | 'dash'}> = [];
  for (let f = 6 * FPS, i = 0; f < total - 12 * FPS; i++) {
    events.push({f, kind: rand(i * 7.31) < 0.58 ? 'think' : 'dash'});
    f += Math.round((9 + rand(i * 3.17) * 6) * FPS);
  }
  const out: DuoState[] = [];
  let ev = 0;
  let x = 40;
  let dist = 0;
  let act: {kind: 'think' | 'dash' | 'none'; until: number; target: number; delay: number} = {kind: 'none', until: 0, target: 0, delay: 0};
  let bubble: DuoState['bubble'] = '';
  let bubbleUntil = 0;
  for (let f = 0; f < total; f++) {
    const h = head(f);
    if (ev < events.length && f >= events[ev].f) {
      const e = events[ev++];
      if (act.kind === 'none') {
        if (e.kind === 'think') {
          act = {kind: 'think', until: f + 84, target: 0, delay: 0};
          bubble = '…';
          bubbleUntil = f + 84;
        } else {
          act = {kind: 'dash', until: f + 120, target: h + MAX_AHEAD + 10, delay: f + 10};
          bubble = '!';
          bubbleUntil = f + 16;
        }
      }
    }
    if (act.kind !== 'none' && f >= act.until) {
      if (act.kind === 'think') {
        // 想通了:「!」→ 跑一段
        act = {kind: 'dash', until: f + 150, target: h + MAX_AHEAD + 10, delay: f + 8};
        bubble = '!';
        bubbleUntil = f + 16;
      } else act = {kind: 'none', until: 0, target: 0, delay: 0};
    }
    let v = 0;
    let pose: Pose = 'stand';
    let look = 2;
    if (act.kind === 'think') look = -2;
    else if (act.kind === 'dash') {
      if (f >= act.delay && x < act.target) {
        v = RUN;
        pose = 'run';
      } else if (f >= act.delay) act = {kind: 'none', until: 0, target: 0, delay: 0};
    } else if (x < h - MAX_BEHIND) {
      v = RUN * 0.6;
      pose = 'run';
    } else if (x < h + MAX_AHEAD) {
      v = WALK;
      pose = 'walk';
    }
    x += v / FPS;
    dist += v / FPS;
    if (bubbleUntil < f) bubble = '';
    const since = Math.min(...hops.map((t) => (f >= t ? f - t : Infinity)));
    const hop = since < 14 ? Math.sin((Math.PI * since) / 14) : 0;
    const face: Face =
      bubble === '…'
        ? {eyes: 'dot', mouth: 'flat', brows: 'worry'}
        : bubble === '!'
          ? {eyes: 'wide', mouth: 'O', brows: 'up'}
          : pose === 'run'
            ? {eyes: 'happy', mouth: 'grin', blush: 0.6}
            : since < 34
              ? {eyes: 'happy', mouth: 'smile', blush: 0.8}
              : {eyes: 'dot', mouth: 'smile'};
    out.push({x, pose: hop > 0 ? 'jump' : pose, face, bubble, look, flip: false, hop, dist});
  }
  return out;
};
