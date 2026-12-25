/**
 * 直接播桌宠仓库(clawd-on-desk)的小克动画图:public/clawd/<名字>.svg,原图不改。
 * 这些图自带动画(图里写的循环动画)。Remotion 是一帧帧单独拍的,所以这里每一帧都把图里的动画「拨」到 t 秒再拍:
 *   图里的每条动画都暂停,时间指针设成 t —— 官方文档 third-party「CSS animations」说的同步办法(暂停 + 指定时间点)。
 * 图塞在各自的隔离壳里(shadow root),几张图同时在场,里面重名的动画互不打架。
 * 位置:x / y = 脚底中心(图里小克站在 15×16 格的底边中间);unit = 一格多少像素(身子宽 11 格)。
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { staticFile, useDelayRender } from 'remotion';

const cache = new Map<string, string>();
const loading = new Map<string, Promise<void>>();
const load = (name: string) => {
  let p = loading.get(name);
  if (!p) {
    p = fetch(staticFile(`clawd/${name}.svg`))
      .then((r) => {
        if (!r.ok) throw new Error(`读不到 public/clawd/${name}.svg`);
        return r.text();
      })
      .then((txt) => {
        cache.set(name, txt);
      });
    loading.set(name, p);
  }
  return p;
};

/**
 * 图是从别人的仓库取来的,放进页面之前先过一遍:能跑代码的东西一律拿掉,只留画和动画。
 * 先在 <template> 里解析(这里面的东西不会执行、不会加载),清完再放进页面。
 *   拿掉:script / foreignObject / iframe / object / embed;所有 on 开头的事件属性;
 *         不是指向图内(#…)或内嵌图片(data:image/…)的链接;样式里的 @import。
 */
const BLOCKED = 'script,foreignObject,iframe,object,embed';
const safeSvg = (html: string): DocumentFragment => {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const frag = tpl.content;
  for (const bad of Array.from(frag.querySelectorAll(BLOCKED))) bad.remove();
  // 样式里不许从外面再拉东西
  for (const st of Array.from(frag.querySelectorAll('style'))) st.textContent = (st.textContent ?? '').replace(/@import[^;]*;?/gi, '');
  for (const node of Array.from(frag.querySelectorAll('*'))) {
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) node.removeAttribute(attr.name);
      else if ((name === 'href' || name === 'xlink:href' || name === 'src') && !value.startsWith('#') && !value.startsWith('data:image/')) node.removeAttribute(attr.name);
    }
  }
  return frag;
};

/** 图的画布(格):大多数是 -15 -25 45 45,个别不一样,所以每张自己读 */
const boxOf = (txt: string) => {
  const m = /viewBox="([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)"/.exec(txt);
  return m ? { x: +m[1], y: +m[2], w: +m[3], h: +m[4] } : { x: -15, y: -25, w: 45, h: 45 };
};
/** 小克脚底中心在图里的位置(格) */
const FEET = { x: 7.5, y: 15 };

/** 读一张原图的文字内容;没读到之前返回 undefined,并让渲染等着 */
export const useClawdSvg = (name: string) => {
  const [, bump] = useState(0);
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  useEffect(() => {
    if (cache.has(name)) return;
    const handle = delayRender(`读小克原图 ${name}`);
    load(name).then(
      () => {
        bump((n) => n + 1);
        continueRender(handle);
      },
      (err) => cancelRender(err),
    );
  }, [name, delayRender, continueRender, cancelRender]);
  return cache.get(name);
};

export type ClawdClipProps = {
  name: string;
  /** 这段动画播到第几秒 */
  t: number;
  x: number;
  y: number;
  unit: number;
  flip?: boolean;
  squash?: number;
  lean?: number;
  opacity?: number;
  /** 藏掉图里自带的脚下影子(片子自己画影子时用) */
  noShadow?: boolean;
};

export const ClawdClip: React.FC<ClawdClipProps> = ({ name, t, x, y, unit, flip = false, squash = 1, lean = 0, opacity = 1, noShadow = false }) => {
  const host = useRef<HTMLDivElement>(null);
  const txt = useClawdSvg(name);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !txt) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    const key = `${name}|${noShadow}`;
    if (el.dataset.key !== key) {
      root.replaceChildren(safeSvg(`<style>svg{width:100%;height:100%;display:block;overflow:visible}${noShadow ? '#ground-shadow,.shadow-anim,[id*="shadow"]{display:none!important}' : ''}</style>${txt}`));
      el.dataset.key = key;
    }
    const svg = root.querySelector('svg');
    if (svg) {
      svg.pauseAnimations();
      svg.setCurrentTime(Math.max(0, t));
    }
    for (const a of root.getAnimations()) {
      a.pause();
      a.currentTime = Math.max(0, t) * 1000;
    }
  }, [txt, name, t, noShadow]);

  if (!txt) return null;
  const b = boxOf(txt);
  const fx = (FEET.x - b.x) * unit;
  const fy = (FEET.y - b.y) * unit;
  return (
    <div
      ref={host}
      style={{
        position: 'absolute',
        left: x - fx,
        top: y - fy,
        width: b.w * unit,
        height: b.h * unit,
        opacity,
        transformOrigin: `${fx}px ${fy}px`,
        transform: `rotate(${lean}deg) scale(${(flip ? -1 : 1) / Math.sqrt(squash)}, ${squash})`,
      }}
    />
  );
};

/** 仓库里全部动画的名字(去掉前缀 clawd-) */
export const CLAWD_CLIPS = [
  'static-base', 'idle-living', 'idle-look', 'idle-follow', 'idle-bubble', 'idle-reading', 'idle-yawn', 'idle-doze', 'idle-collapse', 'idle-low-battery',
  'happy', 'heart-eyes', 'aegyo-shy', 'dizzy', 'error', 'notification', 'wake', 'sleeping', 'collapse-sleep', 'headphones-groove',
  'working-thinking', 'working-ultrathink', 'working-typing', 'working-typing-boss', 'working-juggling', 'working-carrying', 'working-building', 'working-sweeping', 'working-debugger', 'working-wizard',
  'designing', 'coffee-hand', 'coffee-head-flip', 'outlaw-bender', 'about-hero', 'react-left', 'react-right', 'react-double', 'react-double-jump', 'react-annoyed',
  'react-drag', 'mini-idle', 'mini-enter', 'mini-peek', 'mini-alert', 'mini-happy', 'mini-typing', 'mini-crabwalk', 'mini-sleep', 'mini-enter-sleep',
] as const;
