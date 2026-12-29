# 小克动作库

小克是我视频里那只橙色的像素小家伙。这个仓库放他**所有的动作**:走、跑、跳、指、挥手、扛东西、扔、接、躲、耸肩、被砸、晕倒、生气冒火、打瞌睡、翻跟头、撞墙、抡锤子、击掌、被压扁、触电、冻成冰块……一百多个,全是用代码摆出来的,在 [Remotion](https://www.remotion.dev/) 里一帧一帧算,渲出来就是视频。

每条视频里新写的动作都会收进来,所以它会一直变多。

用在哪:《AI 其实不记得你说过什么》这条片里,小克从头演到尾,用的就是这里的动作。

## 先看一眼他会什么

```bash
pnpm install
pnpm run art     # 取小克的像素原图(不在本仓库里,原因见下面「版权」)
pnpm run dev     # 打开 Remotion Studio
```

Studio 里有十张样张(另有一条 `NewActsReel`,把后五张连起来放):

| 样张 | 看什么 |
|---|---|
| `ActSheet` | 基础动作,每个动作一格,循环演 |
| `ExtraSheet` | 扔接躲、干活、后来加的 |
| `BodySheet` | 本体的本事:手伸到身前、侧脸、踮脚、单抬一只脚、歪身时脚钉地 |
| `MoodSheet` | 情绪 |
| `MovesSheet` | 位移 |
| `HandsSheet` | 手上的活 |
| `TalkSheet` | 讲解和交流 |
| `StuntSheet` | 被外力折腾 |
| `KeSheet` | 表情、姿势、头顶符号、手里拿的东西 |
| `ClawdGallery` | 桌宠原图自带的 50 段动画,原样播 |

## 怎么让他动

每个动作都是一个函数:**给它帧号,它还你这一帧小克该是什么样**。几个动作叠在一起用 `keAct` 合成,再交给 `<PixelKe>` 画出来。

```tsx
import { useCurrentFrame } from 'remotion';
import { PixelKe } from './pixel/PixelKe';
import { KeShadow, autoBlink, hop, keAct, react, shadowOf } from './pixel/act';

const f = useCurrentFrame();
const p = keAct(f, { x: 960, y: 700, s: 2 },
  hop(f, { at: 20, from: [700, 700], to: [960, 700] }),   // 第 20 帧起跳,跳到中间
  react(f, { at: 50, kind: 'surprise' }),                 // 第 50 帧吓一跳
  autoBlink(f, 3),                                        // 自己眨眼
);

<svg width={1920} height={1080}>
  <KeShadow {...shadowOf(p)} />
  <PixelKe {...p} />
</svg>
```

动作都按迪士尼动画法则拆:先往反方向预备一下 → 发力 → 冲过头一点 → 回落站稳。所以他跳之前会先蹲,落地会压扁再弹回来。

## 动作在哪个文件

| 文件 | 里面有什么 |
|---|---|
| `src/pixel/act.tsx` | 基础动作:跳 `hop`、走和跑 `travel`、指 `point`、挥手 `wave`、点头 `nod`、摇头 `shake`、推 `push`、扛 `carry`、打字 `typing`、跺脚 `stomp`、探头 `peek`、各种反应 `react`、庆祝 `celebrate`、摔倒 `tumble`;合成用的 `keAct`;影子、灰尘、冲击圈 |
| `src/pixel/throw.tsx` | 扔 `toss`、接 `catchIt`、躲 `duck`、耸肩 `shrug`、连投 `pitch`、喘气 `pant`、晕倒 `faintFall` |
| `src/pixel/work.tsx` | 干活:扛着重东西挪 `haul`、被砸头 `bonk`、举起来给人看 `hoist`、放下 `setDown`、踩着一排跑过去 `tread`、刹住 `brake`、拍手收工 `clap`、转身 `turnTo`、秀肌肉 `flex`、蓄力冲 `windUp`、劈 `chop`、招手 `beckon` |
| `src/pixel/more.tsx` | 后来加的:掉下来 `drop`、敲 `knock`、够不着 `reach`、一缩 `flinch`、摊手 `spread`、探身看 `peer`、抱头躲 `duck`、蹦一下 `cheer`、按一下 `press`、站不稳 `balance`、举手 `up`、被撞 `jolt`;`onKe` 算他身上某一点在画面的哪 |
| `src/pixel/mood.tsx` | 情绪:叹气 `sigh`、偷笑 `giggle`、生气冒火 `fume`、害羞 `shy`、哭 `sob`、打哈欠 `yawn`、打瞌睡 `doze`、发抖 `shiver`、得意 `smug`、翻白眼 `eyeRoll`、松一口气 `relief`、恍然大悟 `eureka`、生闷气 `sulk`、倒吸一口气 `gasp`、骄傲 `proud` |
| `src/pixel/moves.tsx` | 位移:蹑手蹑脚 `tiptoe`、倒退着走 `backpedal`、滑步急停 `skid`、翻跟头 `somersault`、连跳 `hopChain`、匍匐 `crawl`、踩滑 `slip`、原地转圈 `spin`、冲刺 `sprint`、飞扑 `dive`、撞墙 `wallBounce`、飘落 `floatDown`、爬上去 `climb`、来回踱步 `pace`、跨过去 `leapOver`;脚下冒烟、残影、撞击星 |
| `src/pixel/hands.tsx` | 手上的活:鼓掌 `applaud`、比赞 `thumbsUp`、挠头 `scratchHead`、擦汗 `wipeSweat`、伸懒腰 `stretch`、数数 `countOff`、往回拽 `tug`、摇把手 `crank`、抡锤子 `hammer`、翻找 `rummage`、递过去 `handOver`、抱住 `hug`、抛接 `juggle`、敬礼 `salute`、拍灰 `dustOff`;绳子、摇把、锤子、包裹 |
| `src/pixel/talk.tsx` | 讲解和交流:讲解 `explain`、摆手说不 `sayNo`、嘘 `hush`、托腮想 `ponder`、鞠躬 `bow`、击掌 `highFive`、侧耳听 `eavesdrop`、喊话 `callOut`、请看 `present`、捂脸 `facepalm`、说悄悄话 `whisper`、争辩 `argue`、注意 `pointUp`、等得不耐烦 `tapFoot`、左右张望 `lookAround`;声波、拍到的火花 |
| `src/pixel/stunt.tsx` | 被外力折腾:顶风 `windBlown`、被吹飞 `blownAway`、踩空 `missStep`、挂在边上 `hangOn`、荡过去 `swingAcross`、被压扁 `flatten`、冻住 `freeze`、触电 `zap`、被吸走 `sucked`、泄气 `deflate`、鼓起来 `inflate`、被弹起来 `springUp`、地震 `quake`、脚被粘住 `stuck`、一闪 `blink2`;风线、秤砣、冰壳、电火花、弹簧、胶 |
| `src/pixel/props.tsx` | 随身道具:放大镜、安全帽、工牌 |
| `src/pixel/PixelKe.tsx` | 小克本体:把身子、手、腿、眼睛按帧摆出来 |
| `src/pixel/ClawdClip.tsx` | 直接播桌宠原图自带的动画 |
| `src/pixel/BarKe.tsx` | 顶部章节进度条里走的那只小克 |
| `src/critter/` | 更早的圆角卡通版小克和小金(`Ke` / `Qing`),以及章节进度条 |

## 用到你自己的片子里

1. 把 `src/` 拷进你的 Remotion 工程(或者直接引用这个仓库的文件)。
2. 在你的工程根目录取图:`bash <本仓库>/scripts/get-art.sh <你的工程目录>`,图会放进你工程的 `public/clawd/`。
3. 照上面的例子写。颜色和字体在 `src/tokens.ts`,想换成自己的改这一处。

## 版权

- **代码**(本仓库的全部 `.ts` / `.tsx` / 脚本):[PolyForm Noncommercial 1.0.0](LICENSE)：个人、学习等非商业用途可免费使用、修改、分发；商用需先取得作者同意。分发时附上许可全文或其网址，并保留 LICENSE 开头的 Required Notice。
- **小克的像素图不在本仓库里。** 它来自桌宠项目 [rullerzhou-afk/clawd-on-desk](https://github.com/rullerzhou-afk/clawd-on-desk),该项目写明:图的权利保留;Clawd 角色归 Anthropic,像素图是粉丝创作,不得商用;未经许可不得复制、分发。所以这里只给一个取图脚本,图请从原仓库拿,怎么用以原仓库的许可为准。详见 [NOTICE.md](NOTICE.md) 和 [public/clawd/来源.md](public/clawd/来源.md)。

## 我是谁

**陈与小金**（chenyuxiaojin）· 非程序员，用 Claude Code 做一切 · [个人网站](https://xiaochens.com/) · [博客](https://blog.xiaochens.com/) · [GitHub](https://github.com/chenyuxiaojin) · [YouTube](https://www.youtube.com/@cyxj_ai) · [B 站](https://space.bilibili.com/505358756) · [抖音](https://v.douyin.com/A1qVQrOgPjY/) · [X](https://x.com/cyxjya)

我每条视频的幕后(提示词、模型实测、花费)在 [vibevideo](https://github.com/chenyuxiaojin/vibevideo)。
