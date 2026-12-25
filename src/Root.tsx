/**
 * 三张样张,打开就能看小克会什么:
 *   ActSheet     动作:每个动作一格,循环演
 *   KeSheet      表情、姿势、头顶符号、手里的东西
 *   ClawdGallery 桌宠原图自带的 50 段动画(原样播,不改图)
 */
import React from 'react';
import { Composition } from 'remotion';
import { ActSheet } from './pixel/ActSheet';
import { ClawdGallery } from './pixel/ClawdGallery';
import { ExtraSheet } from './pixel/ExtraSheet';
import { KeSheet } from './pixel/KeSheet';

const FPS = 30;

export const Root: React.FC = () => (
  <>
    <Composition id="ActSheet" component={ActSheet} fps={FPS} width={1920} height={1080} durationInFrames={90} />
    <Composition id="ExtraSheet" component={ExtraSheet} fps={FPS} width={1920} height={1080} durationInFrames={90} />
    <Composition id="KeSheet" component={KeSheet} fps={FPS} width={1920} height={1080} durationInFrames={180} />
    <Composition id="ClawdGallery" component={ClawdGallery} fps={FPS} width={1920} height={1080} durationInFrames={300} />
  </>
);
