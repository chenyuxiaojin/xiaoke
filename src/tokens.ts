/**
 * 小克用到的几个颜色和字体。值和「陈与小金」视频里用的那套一致。
 * 想换成自己的配色:改这里一处就行。字体可以在外层用 CSS 变量 --cyxj-font-zh 换掉。
 */
export const colors = {
  ink: '#15171E',
  ink2: '#3A3A40',
  surface: '#EFE9E0',
  white: '#FFFFFF',
  blue: '#3D85E8',
  blueStrong: '#2F73D6',
  blueSoft: '#DDE6F7',
} as const;

export const FONT_STACKS = {
  zh: `var(--cyxj-font-zh, 'Noto Sans SC'),'Inter',system-ui,sans-serif`,
  mono: `Space Mono,ui-monospace,SFMono-Regular,Menlo,monospace`,
} as const;

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** 给 hex 颜色加透明度。不是 hex 的原样返回 */
export const withAlpha = (color: string, alpha: number): string => {
  const match = color.match(HEX);
  if (!match) return color;
  const raw = match[1].length === 3 ? match[1].split('').map((c) => c + c).join('') : match[1];
  const r = Number.parseInt(raw.slice(0, 2), 16);
  const g = Number.parseInt(raw.slice(2, 4), 16);
  const b = Number.parseInt(raw.slice(4, 6), 16);
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${r},${g},${b},${a})`;
};
