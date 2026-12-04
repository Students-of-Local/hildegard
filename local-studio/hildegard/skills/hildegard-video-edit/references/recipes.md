# Recipe D: cut clips into one piece

Paste this when there is no Python for `scripts/cut_reel.py`. Edit the lines up to `TMP=`: names, size, the `SHOTS` list (`"file in out"`), title, card text, music, target. Length = the sum of (out - in) + `CARDSECS` - `FADE` x the number of shots. Pick the points so it comes to the length you were asked for. It needs `ffmpeg`, `ffprobe`, `awk` and `sed`; the font comes from `fc-match`.

```bash
#!/usr/bin/env bash
# Cut clips into one piece: crossfades, a title, a closing card, a music bed at a loudness target. Edit the lines below, then run: bash edit.sh
# Length = sum of (out - in) + CARDSECS - FADE x (number of shots). Pick the in and out points so it comes to the length you were asked for.
set -euo pipefail
OUT=${OUT:-out.mp4}; W=1280; H=720; FPS=30; FADE=0.4; MUSIC=music.wav; TARGET=-16; PEAK=-1.5
TITLE="Hollis Creek Canoe Rental"; TITLE_AT=0.4; TITLE_SECS=3
CARD="Open May to October - Rt 122, Hollis NH"; CARDSECS=3      # a dark blue closing card, never black
SHOTS=("clip_a.mp4 0.5 3.9" "clip_b.mp4 0.5 3.9" "clip_c.mp4 0.5 3.9" "clip_d.mp4 0.5 3.9" "clip_a.mp4 6 9.4" "clip_b.mp4 5 8.4" "clip_c.mp4 3.5 6.9" "clip_d.mp4 4 7.4")
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
FONT=$(fc-match -f '%{file}' sans:bold 2>/dev/null || true)
for f in "$FONT" /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf "/System/Library/Fonts/Supplemental/Arial Bold.ttf" /Library/Fonts/Arial.ttf; do [ -f "$f" ] && { FONT=$f; break; }; done
N=${#SHOTS[@]}; IN=(); FC=""; DUR=()
# 1) every shot fitted to the frame (a clip of another shape sits whole over a blurred copy of itself, never stretched), same fps, joined with xfade
for i in $(seq 0 $((N-1))); do read -r F A B <<< "${SHOTS[$i]}"; D=$(awk -v a="$A" -v b="$B" 'BEGIN{print b-a}'); DUR+=("$D")
  IN+=(-ss "$A" -t "$D" -i "$F")
  FC="$FC[$i:v]fps=$FPS,split[b$i][f$i];[b$i]scale=$W:$H:force_original_aspect_ratio=increase,crop=$W:$H,boxblur=24:3[bg$i];[f$i]scale=$W:$H:force_original_aspect_ratio=decrease[fg$i];[bg$i][fg$i]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[v$i];"
done
IN+=(-f lavfi -t "$CARDSECS" -i "color=c=0x16324f:s=${W}x${H}:r=$FPS"); FC="$FC[$N:v]format=yuv420p,setsar=1[v$N];"; DUR+=("$CARDSECS")
LAST=v0; ACC=${DUR[0]}
for i in $(seq 1 $N); do
  OFF=$(awk -v a="$ACC" -v f="$FADE" 'BEGIN{print a-f}')
  FC="$FC[$LAST][v$i]xfade=transition=fade:duration=$FADE:offset=$OFF[x$i];"; LAST="x$i"; ACC=$(awk -v o="$OFF" -v d="${DUR[$i]}" 'BEGIN{print o+d}')
done
LEN=$ACC
# 2) the title and the closing card text, burned in (text goes through files, so quotes and colons in it are safe)
printf '%s' "$TITLE" > "$TMP/t1.txt"; printf '%s' "$CARD" > "$TMP/t2.txt"
DT() { echo "drawtext=fontfile='$FONT':textfile='$1':fontcolor=white:fontsize=$2:x=(w-text_w)/2:y=$3:box=1:boxcolor=black@0.45:boxborderw=14:shadowcolor=black@0.6:shadowx=2:shadowy=2:enable='between(t,$4,$5)':alpha='min(1,(t-$4)/0.4)*min(1,($5-t)/0.4)'"; }
CS=$(awk -v l="$LEN" -v c="$CARDSECS" -v f="$FADE" 'BEGIN{print l-c+f+0.3}')
FC="$FC[$LAST]trim=duration=$LEN,setpts=PTS-STARTPTS,$(DT "$TMP/t1.txt" 54 'h*0.78' "$TITLE_AT" "$(awk -v a=$TITLE_AT -v s=$TITLE_SECS 'BEGIN{print a+s}')"),$(DT "$TMP/t2.txt" 40 '(h-text_h)/2' "$CS" "$(awk -v l=$LEN 'BEGIN{print l-0.2}')")[vout]"
ffmpeg -hide_banner -loglevel error -y "${IN[@]}" -filter_complex "$FC" -map "[vout]" -r "$FPS" -c:v libx264 -crf 18 -preset medium -pix_fmt yuv420p -an "$TMP/silent.mp4"
# 3) the music bed: looped if short, cut to length, faded in and out, loudnorm in two passes
ffmpeg -hide_banner -loglevel error -y -stream_loop -1 -i "$MUSIC" -t "$LEN" -af "aformat=channel_layouts=stereo,afade=t=in:d=1,afade=t=out:st=$(awk -v l=$LEN 'BEGIN{print l-1.5}'):d=1.5" -ar 48000 -c:a pcm_f32le "$TMP/raw.wav"
M=$(ffmpeg -hide_banner -i "$TMP/raw.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { printf '%s' "$M" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
ffmpeg -hide_banner -loglevel error -y -i "$TMP/raw.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar 48000 -c:a pcm_s16le "$TMP/bed.wav"
ffmpeg -hide_banner -loglevel error -y -i "$TMP/silent.mp4" -i "$TMP/bed.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -t "$LEN" -movflags +faststart "$OUT"
# 4) check: length, black frames over half a second, loudness. Fix and run again if any is off.
echo "length $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT") s"
ffmpeg -hide_banner -nostats -i "$OUT" -an -vf blackdetect=d=0.5:pix_th=0.1:pic_th=0.98 -f null - 2>&1 | grep black_start || echo "no black frames over half a second"
ffmpeg -hide_banner -nostats -i "$OUT" -vn -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
```

