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
# إعلان ثمانية: آخر المقطع يصير شبه أسود (سطوع ~30 بدل ~110) لين النهاية.
# نقص من بداية آخر فترة غامقة متصلة بالنهاية (3 ثواني أو أكثر)، علشان اللقطات الغامقة بالنص ما تنقص بالغلط.
cut=$(ffmpeg -hide_banner -i "$tmp/v.mp4" -vf "fps=4,signalstats,metadata=print:key=lavfi.signalstats.YAVG" -an -f null - 2>&1 \
  | grep -oE "pts_time:[0-9.]+|YAVG=[0-9.]+" | paste - - | sed -E 's/pts_time:|YAVG=//g' \
  | awk -v d="$dur" '{t[NR]=$1;y[NR]=$2} END{i=NR; while(i>0 && y[i]<42) i--; if(i>0 && i<NR && d-t[i+1]>=3) print t[i+1]}' || true)
if [ -n "${cut:-}" ]; then
  ffmpeg -v error -y -i "$tmp/v.mp4" -t "$cut" -vf "scale=-2:720" -c:v libx264 -preset veryfast -crf 23 -c:a aac -b:a 128k -movflags +faststart "$out"
else
  cp "$tmp/v.mp4" "$out"
fi
echo "DUR: $dur  CUT: ${cut:-none}" >&2
echo "$out $(stat -c %s "$out")"
rm -rf "$tmp"
