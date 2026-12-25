/**
 * 12-25 加的 5 组新动作连成一条:每张样张演两遍(8 秒),一共 40 秒。
 * 只为一次看完,不是新动作。
 */
import React from 'react';
import { Loop, Series } from 'remotion';
import { HandsSheet } from './HandsSheet';
import { MoodSheet } from './MoodSheet';
import { MovesSheet } from './MovesSheet';
import { StuntSheet } from './StuntSheet';
import { TalkSheet } from './TalkSheet';

const LOOP = 120;
const TIMES = 2;
const SHEETS = [MoodSheet, MovesSheet, HandsSheet, TalkSheet, StuntSheet];

export const NEW_ACTS_REEL_FRAMES = SHEETS.length * LOOP * TIMES;

export const NewActsReel: React.FC = () => (
  <Series>
    {SHEETS.map((Sheet, i) => (
      <Series.Sequence key={i} durationInFrames={LOOP * TIMES}>
        <Loop durationInFrames={LOOP}>
          <Sheet />
        </Loop>
      </Series.Sequence>
    ))}
  </Series>
);
