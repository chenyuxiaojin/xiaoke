#!/usr/bin/env bash
# 取小克的像素原图(桌宠仓库 clawd-on-desk 的 assets/svg/clawd-*.svg),放进 public/clawd/。
# 这些图不在本仓库里:版权归原作者,不得商用,见 public/clawd/来源.md。
#
# 用法:
#   bash scripts/get-art.sh                 取到本仓库的 public/clawd/
#   bash scripts/get-art.sh <你的工程目录>    取到那个工程的 public/clawd/(片子里用小克时)
#   CLAWD_REPO=<本机已有的 clawd-on-desk 目录> bash scripts/get-art.sh   不联网,从本机那份拷
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
dest="${1:-$here}/public/clawd"
mkdir -p "$dest"

src="${CLAWD_REPO:-}"
tmp=""
if [ -z "$src" ]; then
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  echo "从 GitHub 取 rullerzhou-afk/clawd-on-desk …"
  git clone --depth 1 --filter=blob:none --sparse https://github.com/rullerzhou-afk/clawd-on-desk.git "$tmp/repo" >/dev/null 2>&1
  git -C "$tmp/repo" sparse-checkout set assets/svg >/dev/null 2>&1
  src="$tmp/repo"
fi

n=0
for f in "$src"/assets/svg/clawd-*.svg; do
  [ -e "$f" ] || continue
  cp "$f" "$dest/"
  n=$((n + 1))
done

if [ "$n" -eq 0 ]; then
  echo "没取到图:$src/assets/svg/ 里没有 clawd-*.svg" >&2
  exit 1
fi
echo "取到 $n 张 → $dest"
