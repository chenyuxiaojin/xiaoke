/**
 * 样张,打开就能看小克会什么(每张都是一格一个动作,循环演):
 *   ActSheet     基础动作(act.tsx)
 *   ExtraSheet   扔接躲、干活、后来加的(throw.tsx / work.tsx / more.tsx)
 *   MoodSheet    情绪(mood.tsx)
 *   MovesSheet   位移(moves.tsx)
 *   HandsSheet   手上的活(hands.tsx)
 *   TalkSheet    讲解和交流(talk.tsx)
 *   StuntSheet   被外力折腾(stunt.tsx)
 *   BodySheet    本体的新本事:身前的手、侧脸、腿长、单腿抬、歪身脚钉地
 *   NewActsReel  上面 5 张新样张连成一条(40 秒)
 *   KeSheet      表情、姿势、头顶符号、手里的东西
 *   ClawdGallery 桌宠原图自带的 50 段动画(原样播,不改图)
 */
import React from 'react';
import { Composition } from 'remotion';
import { ActSheet } from './pixel/ActSheet';
import { BodySheet } from './pixel/BodySheet';
import { ClawdGallery } from './pixel/ClawdGallery';
import { ExtraSheet } from './pixel/ExtraSheet';
import { HandsSheet } from './pixel/HandsSheet';
import { KeSheet } from './pixel/KeSheet';
import { MoodSheet } from './pixel/MoodSheet';
import { MovesSheet } from './pixel/MovesSheet';
import { NEW_ACTS_REEL_FRAMES, NewActsReel } from './pixel/NewActsReel';
import { StuntSheet } from './pixel/StuntSheet';
import { TalkSheet } from './pixel/TalkSheet';

const FPS = 30;
const sheet = { fps: FPS, width: 1920, height: 1080 };

export const Root: React.FC = () => (
  <>
    <Composition id="ActSheet" component={ActSheet} {...sheet} durationInFrames={90} />
    <Composition id="ExtraSheet" component={ExtraSheet} {...sheet} durationInFrames={90} />
    <Composition id="MoodSheet" component={MoodSheet} {...sheet} durationInFrames={120} />
    <Composition id="MovesSheet" component={MovesSheet} {...sheet} durationInFrames={120} />
    <Composition id="HandsSheet" component={HandsSheet} {...sheet} durationInFrames={120} />
    <Composition id="TalkSheet" component={TalkSheet} {...sheet} durationInFrames={120} />
    <Composition id="StuntSheet" component={StuntSheet} {...sheet} durationInFrames={120} />
    <Composition id="BodySheet" component={BodySheet} {...sheet} durationInFrames={90} />
    <Composition id="NewActsReel" component={NewActsReel} {...sheet} durationInFrames={NEW_ACTS_REEL_FRAMES} />
    <Composition id="KeSheet" component={KeSheet} {...sheet} durationInFrames={180} />
    <Composition id="ClawdGallery" component={ClawdGallery} {...sheet} durationInFrames={300} />
  </>
);
