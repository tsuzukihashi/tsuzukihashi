#!/bin/bash
# design/cards.html の各カードを 2 倍の PNG にして assets/ に書き出す。
# 使い方: bash design/render.sh            （全部）
#         bash design/render.sh hero       （1枚だけ）
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p ../assets

# id 幅 高さ
CARDS="
hero 900 470
sh-who 900 84
sh-pick 900 84
sh-lineup 900 84
sh-journey 900 84
sh-career 900 84
sh-skills 900 84
sh-rules 900 84
sh-links 900 84
pick-unchikun 440 232
pick-notepad 440 232
pick-travel 440 232
pick-oshi 440 232
lineup 900 330
journey 900 288
skills 900 276
btn-site 230 70
btn-x 230 70
btn-youtube 230 70
btn-instagram 230 70
btn-tiktok 230 70
btn-qiita 230 70
btn-income 230 70
btn-apps 230 70
footer 900 190
"

if [ $# -gt 0 ]; then
  CARDS="$(echo "$CARDS" | awk -v id="$1" '$1 == id')"
  [ -n "$CARDS" ] || { echo "無いカード: $1" >&2; exit 1; }
fi
echo "$CARDS" | grep -v '^$' | node render.mjs
