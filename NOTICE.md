# 版权与第三方内容

## 本仓库的代码

本仓库里的程序代码和说明文档采用 [PolyForm Noncommercial 1.0.0](LICENSE)：个人、学习等非商业用途可免费使用、修改、分发；商用需先取得作者同意。分发时附上许可全文或其网址，并保留 LICENSE 开头的 Required Notice。

## 不在本仓库里的东西

**小克(Clawd)的像素图。** `src/pixel/PixelKe.tsx` 和 `src/pixel/ClawdClip.tsx` 运行时会读 `public/clawd/clawd-*.svg`。这些图**没有**放进本仓库,PolyForm Noncommercial 也不覆盖它们。

- 来源:[rullerzhou-afk/clawd-on-desk](https://github.com/rullerzhou-afk/clawd-on-desk) 的 `assets/svg/`。
- 该仓库 `assets/LICENSE` 写明:图不在其源码许可(AGPL-3.0)之内,权利保留;Clawd 角色归 Anthropic 所有,像素图为粉丝创作,不得用于商业用途;未经版权方书面许可不得复制、修改、分发。
- 取图:`bash scripts/get-art.sh`(从原仓库下载到你本机)。能不能用、怎么用,以原仓库的许可为准,由使用者自己负责。

## 依赖

Remotion 按它[自己的许可证](https://www.remotion.dev/license)使用,不由本仓库的 PolyForm Noncommercial 再授权;React 等其他依赖同样保留各自的许可。

## 字体

代码里只写了字体名(Noto Sans SC、Space Mono),没有附带字体文件。
