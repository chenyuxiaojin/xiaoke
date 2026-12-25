# 小克动作库(独立仓库 · 公开)

小陈 2026-12-24:「小克独立一个仓库。所有的动作都放那里面。」12-25 定:公开。

## 规矩

1. **小克的动作只写在这里。** 片子里要一个新动作:在这个仓库的 `src/pixel/` 里加,片子从这里引用;片子的工程里不再存动作。
2. **写过的动作都留着,只加不改。** 已有动作被发布的片子用着,改了会让旧片重渲时变样。要不一样的版本就另起名字新加一个。
3. **桌宠原图不进仓库。** `public/clawd/*.svg` 已在 `.gitignore` 里:版权归原作者,不得复制分发(见 `NOTICE.md`)。提交前看一眼 `git status`,别用 `git add -f` 把图加进去;说明文件里也不放小克的截图。
   - 已向原作者申请带图和二创的许可:<https://github.com/rullerzhou-afk/clawd-on-desk/issues/1533>(2026-12-25 发)。**同意** → 按他回复里的条件把 50 张图和样张动图放进来(图目录保留他的 `assets/LICENSE` 原文和指纹,署名带回复链接,只限非商业,`clawd-designing.svg` 带 Fluent Emoji 的 MIT 文本)。**不同意** → 小陈 12-25 定:自己重画一个造型,把原图那 50 段动画用代码重写一遍,再补更多动作。
4. **这是公开仓库。** 不写密钥、不放客户和合作方的东西、不放片子的口播和素材。
5. 动作怎么设计按 skill `disney-animation-rule-skill`;每个动作都是「帧号 → 一层属性」的纯函数,不存帧间状态。

## 东西在哪

- `src/pixel/`:像素小克。`act.tsx` 基础动作和合成 `keAct`,`throw.tsx` 扔接躲,`work.tsx` 干活,`more.tsx` 后来加的,`mood.tsx` 情绪,`moves.tsx` 位移,`hands.tsx` 手上的活,`talk.tsx` 讲解和交流,`stunt.tsx` 被外力折腾(这 5 个各 15 个动作,12-25 加),`props.tsx` 道具,`PixelKe.tsx` 本体,`ClawdClip.tsx` 播原图动画,`BarKe.tsx` 进度条里的小克。
  - 同名注意:`duck` 和 `shrug` 在 `throw.tsx` 和 `more.tsx` 里各有一个,是两个不同的动作,引用时看清从哪个文件来;`toss` 在 `throw.tsx` 和 `work.tsx` 里也各有一个。
  - 12-25 加的 5 组有几处用法要留意:① 小克的手够不到脸前,`talk.tsx` 的 `FrontArm`(补画的一截前臂)挂在 `holdL` / `holdR` 上,用这些动作时手里不能再拿道具;② 染色和转身不在动作层里,要另配:`fumeTint` / `shiverTint` / `sulkTurn`(mood)、`spinTurn`(moves),写法看各自的样张;③ 冰壳 `IceShell`、电火花 `ZapFx` 要叠在小克上面画;④ `hangOn` / `swingAcross` / `springUp` / `quake` 的 `s` 要和 `keAct` 底座填同一个数;⑤ 这 5 组基本按没转身写的,翻转后的样子没实测。
- `src/critter/`:圆角卡通版小克 / 小金(`Ke` / `Qing`)和章节进度条 `XiaokeChapterBarLayer`。
- `src/tokens.ts`:用到的几个颜色和字体(值和 `cyxj-remotion/theme.ts` 一致;那边改了蓝色、墨色或字体,这里跟着改)。
- 样张:`ActSheet` / `ExtraSheet` / `MoodSheet` / `MovesSheet` / `HandsSheet` / `TalkSheet` / `StuntSheet` / `KeSheet` / `ClawdGallery`(`src/Root.tsx`)。

## 片子怎么用

- 本机位置 `Remotion/xiaoke/`,和 `cyxj-remotion/` 并排。片子里引用:`../../../xiaoke/src/pixel/act`(层数按文件所在位置数)。`视频项目/xiaoke` 是指过来的软链。
- 共享库的 `cyxj-remotion/components/xiaoke/` 和《AI 其实不记得你说过什么》的 `src/film/ke/` 现在都只是转到这里的一行,旧的引用照常能用。
- 片子要用像素小克:在片子工程里取图 `CLAWD_REPO=~/项目/参考仓库/clawd-on-desk bash ../../xiaoke/scripts/get-art.sh .`

## 命令

```bash
pnpm install
CLAWD_REPO=~/项目/参考仓库/clawd-on-desk pnpm run art   # 取图(本机有原仓库就不联网)
stills ActSheet 0,30,60     # 抽帧看样张
pnpm run typecheck
```

改完动作:在这里 `typecheck`,再到用它的片子里跑一次 `pnpm exec tsc --noEmit`。
