#!/usr/bin/env bash
# 取小克的像素原图(桌宠仓库 clawd-on-desk 的 assets/svg/clawd-*.svg),放进 public/clawd/。
# 这些图不在本仓库里:版权归原作者,不得商用,见 public/clawd/来源.md。
#
# 用法:
#   bash scripts/get-art.sh                 取到本仓库的 public/clawd/
#   bash scripts/get-art.sh <你的工程目录>    取到那个工程的 public/clawd/(片子里用小克时)
#   CLAWD_REPO=<本机已有的 clawd-on-desk 目录> bash scripts/get-art.sh   不联网,从本机那份拷
#
# 安全:只取下面钉死的那一版(PIN),取完逐张对指纹(scripts/clawd.sha256),对不上就不放进去。
# 原仓库出了新图想换版本:改 PIN,看过新图没问题后重新生成指纹表:
#   (cd public/clawd && shasum -a 256 clawd-*.svg) > scripts/clawd.sha256
set -euo pipefail

PIN="e911c8b0c147fa92ca093ed2f65662915cd2d77a"

here="$(cd "$(dirname "$0")/.." && pwd)"
dest="${1:-$here}/public/clawd"
sums="$here/scripts/clawd.sha256"

src="${CLAWD_REPO:-}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

if [ -z "$src" ]; then
  echo "从 GitHub 取 rullerzhou-afk/clawd-on-desk(${PIN:0:7})…"
  src="$tmp/repo"
  git init -q "$src"
  git -C "$src" config core.symlinks false
  git -C "$src" remote add origin https://github.com/rullerzhou-afk/clawd-on-desk.git
  git -C "$src" sparse-checkout set assets/svg
  git -C "$src" fetch -q --depth 1 --filter=blob:none origin "$PIN"
  git -C "$src" checkout -q FETCH_HEAD
fi

# 先拷到临时目录、对完指纹,再放进工程
stage="$tmp/stage"
mkdir -p "$stage"
n=0
for f in "$src"/assets/svg/clawd-*.svg; do
  # 只要普通文件,软链一律跳过
  if [ -f "$f" ] && [ ! -L "$f" ]; then
    cp "$f" "$stage/"
    n=$((n + 1))
  fi
done

if [ "$n" -eq 0 ]; then
  echo "没取到图:$src/assets/svg/ 里没有 clawd-*.svg" >&2
  exit 1
fi

if ! (cd "$stage" && shasum -a 256 -c "$sums" >/dev/null 2>"$tmp/sum.err"); then
  echo "图和登记的指纹对不上(可能不是 ${PIN:0:7} 这一版,或文件被改过),没有放进工程。" >&2
  (cd "$stage" && shasum -a 256 -c "$sums" 2>&1 | grep -v ': OK$' | head -10) >&2 || true
  exit 1
fi

mkdir -p "$dest"
while read -r _ name; do
  cp "$stage/$name" "$dest/"
done < "$sums"
echo "取到 $(wc -l < "$sums" | tr -d ' ') 张(指纹全部对上)→ $dest"
