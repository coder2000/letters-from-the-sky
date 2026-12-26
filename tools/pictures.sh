#!/bin/sh
# Redraws og.jpg, icon.png and apple-touch-icon.png. Needs Chrome and ImageMagick.
set -e
cd "$(dirname "$0")/.."
chrome=${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
"$chrome" --headless=new --user-data-dir="$tmp/chrome" --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1200,630 --virtual-time-budget=8000 --screenshot="$tmp/og.png" "file://$PWD/tools/og.html"
magick "$tmp/og.png" -strip -sampling-factor 4:4:4 -quality 90 og.jpg
node tools/icon.js > "$tmp/icon.rgba"
magick -size 1024x1024 -depth 8 "rgba:$tmp/icon.rgba" -strip -resize 192x192 icon.png
magick -size 1024x1024 -depth 8 "rgba:$tmp/icon.rgba" -strip -alpha off -resize 180x180 apple-touch-icon.png
