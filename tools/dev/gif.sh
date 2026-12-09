#!/bin/sh
# Cuts the pictures of tools/dev/gif.mjs into one GIF, each scene with its caption in a band under the picture.
#   sh tools/dev/gif.sh <folder, a relative path> <out.gif> <captions>      captions: a file of lines "scene prefix|caption", in order
# WIDTH: pixels across (720). EVERY: keep one picture in so many (1), to make a smaller file. An <out> ending in .mp4 gives a film instead.
# FONT: a font file for the captions (default Georgia on Windows). Needs ffmpeg.
set -e
D=$1; OUT=$2; CAP=$3; FONT=${FONT:-/c/Windows/Fonts/georgia.ttf}; W=${WIDTH:-720}; E=${EVERY:-1}; B=$((W * 44 / 720 / 2 * 2)); F=$((W * 21 / 720)); T=$D/_cut; rm -rf "$T"; mkdir -p "$T"; cp "$FONT" "$T/f.ttf"; : > "$T/list.txt"; n=0
while IFS='|' read -r pre text; do [ -n "$pre" ] || continue; n=$((n + 1)); printf '%s' "$text" > "$T/c$n.txt"
  ffmpeg -y -loglevel error -framerate 8 -i "$D/${pre}_%03d.jpg" -vf "select='not(mod(n,$E))',setpts='N/(8/$E)/TB',scale=$W:-2:flags=lanczos,pad=iw:ih+$B:0:0:color=0x14171c,drawtext=fontfile='$T/f.ttf':textfile='$T/c$n.txt':fontcolor=0xf2e9d8:fontsize=$F:x=(w-text_w)/2:y=h-$B+($B-text_h)/2" -r 8/$E -c:v ffv1 "$T/s$n.mkv"
  echo "file 's$n.mkv'" >> "$T/list.txt"
done < "$CAP"
case $OUT in *.mp4) ffmpeg -y -loglevel error -f concat -safe 0 -i "$T/list.txt" -c:v libx264 -pix_fmt yuv420p -crf 20 -movflags +faststart "$OUT"; rm -rf "$T"; ls -la "$OUT"; exit 0;; esac
ffmpeg -y -loglevel error -f concat -safe 0 -i "$T/list.txt" -vf "split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" -loop 0 "$OUT"
rm -rf "$T"; ls -la "$OUT"
