/** 桌宠仓库 50 段小克动画的总览(会动),给人挑用。不进正片。渲:preview --comp=ClawdGallery --scale=1 */
import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { CLAWD_CLIPS, ClawdClip } from './ClawdClip';

const COLS = 10;
const CW = 192;
const CH = 216;

export const ClawdGallery: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: '#fbfbfa' }}>
      {CLAWD_CLIPS.map((n, i) => {
        const cx = (i % COLS) * CW + CW / 2;
        const top = Math.floor(i / COLS) * CH;
        return (
          <React.Fragment key={n}>
            <ClawdClip name={`clawd-${n}`} t={f / 30} x={cx} y={top + 168} unit={4.1} />
            <div style={{ position: 'absolute', left: cx - CW / 2, top: top + 184, width: CW, textAlign: 'center', fontFamily: 'Menlo, monospace', fontSize: 15, color: '#444' }}>
              {i + 1}. {n}
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};
