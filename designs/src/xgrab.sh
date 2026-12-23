#!/usr/bin/env bash
# يسحب فيديو تغريدة (عبر api.fxtwitter.com) ويقص إعلان ثمانية من آخره.
# usage: designs/src/xgrab.sh <tweet-url> <out.mp4>
# يطبع: النص، المدة، ومسار الملف النهائي وحجمه بالبايت.
set -euo pipefail
url="$1"; out="$2"
path=$(echo "$url" | sed -E 's#https?://(x|twitter)\.com/##; s#/video/.*##; s#\?.*##')
tmp=$(mktemp -d)
curl -sS -m 25 -A "mdrj-bot/1.0" -o "$tmp/t.json" "https://api.fxtwitter.com/$path"
read -r vurl < <(python3 -c "
import json,sys;t=json.load(open('$tmp/t.json'))['tweet']
print('TEXT:',t.get('text','').replace('\n',' '),file=sys.stderr)
v=(t.get('media') or {}).get('videos') or []
print(v[0]['url'] if v else '')")
[ -n "$vurl" ] || { echo "no video" >&2; exit 1; }
curl -sS -m 120 -o "$tmp/v.mp4" "$vurl"
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$tmp/v.mp4")
# إعلان ثمانية: خلفية شبه سودا آخر المقطع (سطوع ~30 بدل ~110). نقص من أول لقطة غامقة بعد 40% من المدة.
cut=$(ffmpeg -hide_banner -i "$tmp/v.mp4" -vf "fps=4,signalstats,metadata=print:key=lavfi.signalstats.YAVG" -an -f null - 2>&1 \
  | grep -oE "pts_time:[0-9.]+|YAVG=[0-9.]+" | paste - - | sed -E 's/pts_time:|YAVG=//g' \
  | awk -v d="$dur" '$1>d*0.4 && $2<45{print $1; exit}' || true)
if [ -n "${cut:-}" ]; then
  ffmpeg -v error -y -i "$tmp/v.mp4" -t "$cut" -c:v libx264 -preset veryfast -crf 20 -c:a aac -b:a 128k -movflags +faststart "$out"
else
  cp "$tmp/v.mp4" "$out"
fi
echo "DUR: $dur  CUT: ${cut:-none}" >&2
echo "$out $(stat -c %s "$out")"
rm -rf "$tmp"
