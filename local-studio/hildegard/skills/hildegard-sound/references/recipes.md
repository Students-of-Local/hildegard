# Recipes A and C, and why the recipes look like this

## Why the recipes look like this

Keep these if you must change one.

- **Hum is 50 Hz or 60 Hz, plus harmonics.** Notch both families and the first five harmonics. A high-pass alone leaves it.
- **Rumble is below 80 Hz.** Cut it with a steep filter (the FIR here); a gentle one leaves a hump near 60 Hz.
- **Denoise before you level.** Leveling lifts the hiss with the quiet words. Then gate the pauses and add room tone.
- **Loudness takes two passes.** One pass of `loudnorm` misses the target. Measure, then apply the measured values with `linear=true`. Check the result with `ebur128`.
- **Duck at least 12 dB** (16 here), starting 0.3 s before the voice and recovering over 0.5 s after it. Ducking 5 dB is not ducking.
- **No sidechain unless you split the voice.** A label can feed only one filter. If you write `sidechaincompress`, split the voice with `asplit` first. The gain curve in Recipe B avoids the problem.
- **Fades of 5 to 20 ms at every cut,** so nothing clicks.
- **Length is exact.** Set it with `-t`, and fade the last second.

## Recipe A: clean a voice recording in one script

Use this when you can deliver only one shell script and no Python. `scripts/clean_voice.py` does the same job and is the
first choice. Tested on recordings with hum at 50 and 60 Hz, heavy rumble, heavy hiss, big level dips, pops and clipped
peaks. Needs only `ffmpeg`, `ffprobe`, `awk` and `sed`. Copy it exactly and change only the first lines.

Hum notches at 50 and 60 Hz and their harmonics, a steep rumble cut, hiss reduction, clicks and clipped peaks, near and far passages evened out, quieter pauses with a little room tone (pauses are never dead silent), gentle compression, then loudnorm in two passes. Mono or stereo; same length and sample rate.

```bash
#!/usr/bin/env bash
# Clean a voice recording and deliver it at a loudness target. Edit IN, OUT, TARGET and PEAK on the next lines, then run: bash process.sh
set -euo pipefail
IN=${IN:-voice_raw.wav}; OUT=${OUT:-out.wav}; TARGET=${TARGET:--16}; PEAK=${PEAK:--1.5}
SR=$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of csv=p=0 "$IN")
CH=$(ffprobe -v error -select_streams a:0 -show_entries stream=channels -of csv=p=0 "$IN"); LAYOUT=mono; [ "$CH" -ge 2 ] && LAYOUT=stereo
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
# Hum: narrow notches at 50 and 60 Hz and their harmonics (mains is one or the other; notching both costs nothing).
HUM=""; for f in 50 60 100 120 150 180 200 240 250 300; do HUM="$HUM,bandreject=f=$f:width_type=q:w=25"; done
# Rumble: nothing below 85 Hz. The FIR delays the sound 0.1 s and each denoiser 0.025 s, so trim that back (length and timing stay).
RUMBLE="firequalizer=gain_entry='entry(0,-100);entry(85,-100);entry(115,0);entry(24000,0)':delay=0.1:accuracy=1,atrim=start=0.1,asetpts=PTS-STARTPTS"
# 1) rumble, hum, hiss (low-pass and two denoise passes), clicks and clipped peaks; even out near and far; gentle compression.
ffmpeg -hide_banner -loglevel error -y -i "$IN" -af "${RUMBLE}${HUM},lowpass=f=10000,adeclick,adeclip,afftdn=nr=30:nf=-35:tn=1,afftdn=nr=30:nf=-45:tn=1,atrim=start=0.05,asetpts=PTS-STARTPTS,apad=whole_dur=$DUR,dynaudnorm=f=200:g=15:p=0.9:m=14:s=5,acompressor=threshold=-21dB:ratio=3:attack=8:release=160:makeup=2" -t "$DUR" -ar "$SR" -c:a pcm_f32le "$TMP/s1.wav"
# 2) quieter pauses: a gate whose threshold is measured from this file (between its floor and its speech level), then a little room tone.
LV=$(ffmpeg -hide_banner -nostats -i "$TMP/s1.wav" -af "asetnsamples=n=4410:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-" -f null - 2>/dev/null | sed -n 's/.*RMS_level=//p' | grep -v inf | sort -n)
N=$(printf '%s\n' "$LV" | wc -l)
FLOOR=$(printf '%s\n' "$LV" | sed -n "$((N/10+1))p"); SPEECH=$(printf '%s\n' "$LV" | sed -n "$((N*9/10+1))p")
THR=$(awk -v f="$FLOOR" -v s="$SPEECH" 'BEGIN{t=f+(s-f)*0.3; if(t<f+4)t=f+4; if(t>s-15)t=s-15; if(t<f)t=f; t=10^(t/20); if(t<0.001)t=0.001; if(t>1)t=1; printf "%.4f", t}')
ffmpeg -hide_banner -loglevel error -y -i "$TMP/s1.wav" -f lavfi -i "anoisesrc=color=pink:amplitude=0.004:sample_rate=$SR:duration=$DUR" -filter_complex "[0:a]agate=threshold=$THR:ratio=4:range=0.03:attack=5:release=250:detection=rms[a];[1:a]aformat=channel_layouts=$LAYOUT[n];[a][n]amix=inputs=2:duration=first:normalize=0" -ar "$SR" -c:a pcm_f32le "$TMP/s2.wav"
# 3) loudness in two passes: measure, then apply with the measured values and linear=true, so it lands on the target.
M=$(ffmpeg -hide_banner -i "$TMP/s2.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { printf '%s' "$M" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
ffmpeg -hide_banner -loglevel error -y -i "$TMP/s2.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar "$SR" -c:a pcm_s16le "$OUT"
# 4) what you delivered: integrated loudness and true peak. Compare them with the target; if off, fix and run again.
ffmpeg -hide_banner -nostats -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
```

## Recipe C: a radio spot

Edit `LINES`, `TOTAL`, `FIRST` (seconds before line 1), `GAP` (quiet between lines). Each line is cut to its speech, the sting ends 0.1 s before the end, and the music fades out under it. If the lines and sting do not fit, the gaps shrink to 0.3 s first. If they still do not fit, the recipe stops and says how many seconds over; it never cuts a line. Shorten the lines, raise `TOTAL`, or run it with `ALLOW_OVERRUN=1` to let the total grow.

```bash
#!/usr/bin/env bash
# A radio spot: voice lines in order over a ducked music bed, a closing sting, an exact length. Edit the names and numbers on the next
# lines, then run: bash process.sh
set -euo pipefail
OUT=${OUT:-out.wav}; TOTAL=${TOTAL:-15}; MUSIC=${MUSIC:-music.wav}; STING=${STING:-sting.wav}
LINES=(line1.wav line2.wav line3.wav)
FIRST=${FIRST:-0.5}; GAP=${GAP:-0.5}; DUCK=${DUCK:-16}; REL=${REL:--8}; TARGET=${TARGET:--16}; PEAK=${PEAK:--1.5}
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
lufs() { ffmpeg -hide_banner -nostats -i "$1" -af ebur128 -f null - 2>&1 | sed -n 's/.*  I: *\(-*[0-9.]*\) LUFS.*/\1/p' | tail -1; }
# 1) cut each line to its speech plus 50 ms either side; remember the silence each one had before and after.
n=0; : > "$TMP/rows.txt"
for f in "${LINES[@]}"; do n=$((n+1))
  L=$(dur "$f")
  ffmpeg -hide_banner -loglevel error -y -i "$f" -af "silenceremove=start_periods=1:start_threshold=-50dB" "$TMP/a.wav"; L1=$(dur "$TMP/a.wav")
  ffmpeg -hide_banner -loglevel error -y -i "$TMP/a.wav" -af "areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse" "$TMP/b.wav"; S=$(dur "$TMP/b.wav")
  ffmpeg -hide_banner -loglevel error -y -i "$f" -af "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,afade=t=in:d=0.01,aformat=channel_layouts=stereo" -ar 44100 "$TMP/l$n.wav"
  echo "$(dur "$TMP/l$n.wav") $(awk -v l="$L" -v l1="$L1" 'BEGIN{print l-l1}') $(awk -v l1="$L1" -v s="$S" 'BEGIN{print l1-s}')" >> "$TMP/rows.txt"
done
SL=$(dur "$STING")
# 2) timeline: gap between speech = GAP (never less than the recordings' own quiet ends need); the sting ends 0.1 s before TOTAL.
AW=$(awk -v first="$FIRST" -v gap="$GAP" -v total="$TOTAL" -v sl="$SL" -v allow="${ALLOW_OVERRUN:-0}" '
 {d[NR]=$1; lead[NR]=$2; trail[NR]=$3} END{
  for(i=1;i<NR;i++){ g[i]=trail[i]+lead[i+1]+0.02; if(g[i]<gap)g[i]=gap }
  latest=total-0.1-sl; f=first
  for(pass=0;pass<2;pass++){ t=f-0.05; for(i=1;i<=NR;i++){ p[i]=t; t+=d[i]; if(i<NR)t+=g[i]-0.1 } endl=t-0.05
    if(endl+0.05<=latest)break
    if(pass==0){ for(i=1;i<NR;i++){ m=trail[i]+lead[i+1]+0.02; if(m<0.3)m=0.3; over=endl+0.05-latest; g[i]-=over/(NR-1); if(g[i]<m)g[i]=m }; f=0.3 } }
  nt=total
  if(endl>latest){ need=endl+0.05+0.1+sl
    if(!allow){ printf "the lines and the sting need %.2f s but TOTAL is %s s: %.2f s over, even with the gaps at 0.3 s. Use shorter lines, a TOTAL of at least %.1f, or ALLOW_OVERRUN=1 to let the total grow. Nothing was written.\n", need, total, need-total, int(need*10+0.999999)/10 > "/dev/stderr"; exit 1 }
    nt=need; latest=nt-0.1-sl }
  for(i=1;i<=NR;i++) s=s (i>1?",":"") sprintf("%.3f",p[i]); printf "%s %.3f %.3f\n", s, latest, nt }' "$TMP/rows.txt")
read -r STARTS STS NT <<< "$AW"; TOTAL=$NT
echo "lines start at $STARTS; sting at $STS; total $TOTAL" >&2
IFS=, read -ra ST <<< "$STARTS"
# 3) the voice stem
IN=(); FC=""; MIXIN=""; for i in $(seq 1 $n); do IN+=(-i "$TMP/l$i.wav"); ms=$(awk -v s="${ST[$((i-1))]}" 'BEGIN{printf "%d", s*1000}'); FC="$FC[$((i-1)):a]adelay=${ms}:all=1[d$i];"; MIXIN="$MIXIN[d$i]"; done
ffmpeg -hide_banner -loglevel error -y "${IN[@]}" -filter_complex "${FC}${MIXIN}amix=inputs=$n:duration=longest:normalize=0,apad=whole_dur=$TOTAL" -t "$TOTAL" -ar 44100 -c:a pcm_f32le "$TMP/voice.wav"
VL=$(lufs "$TMP/voice.wav"); ML=$(lufs "$MUSIC"); SLU=$(lufs "$STING")
MG=$(awk -v v="$VL" -v m="$ML" -v r="$REL" 'BEGIN{printf "%.2f", v+r-m}'); SG=$(awk -v v="$VL" -v m="$SLU" 'BEGIN{printf "%.2f", v-3-m}')
# 4) the duck curve: down 0.15 s before each line, back up 0.25 s after
EXPR=$(for i in $(seq 1 $n); do awk -v a="${ST[$((i-1))]}" -v d="$(dur "$TMP/l$i.wav")" 'BEGIN{printf "%.3f %.3f\n", a, a+d}'; done | awk -v dk="$DUCK" 'BEGIN{g=10^(-dk/20)} {x=x (x?"+":"") sprintf("clip((t-%.3f)/0.15,0,1)*clip((%.3f-t)/0.25,0,1)", $1-0.15, $2+0.25)} END{printf "1-(1-%.5f)*min(1,%s)", g, x}')
STMS=$(awk -v s="$STS" 'BEGIN{printf "%d", s*1000}')
ffmpeg -hide_banner -loglevel error -y -i "$TMP/voice.wav" -stream_loop -1 -i "$MUSIC" -i "$STING" -filter_complex "[1:a]aformat=channel_layouts=stereo,atrim=duration=$TOTAL,asetpts=PTS-STARTPTS,volume=${MG}dB,volume='$EXPR':eval=frame:precision=float,afade=t=in:d=0.02,afade=t=out:st=$(awk -v t=$TOTAL 'BEGIN{print t-0.9}'):d=0.9[m];[2:a]aformat=channel_layouts=stereo,volume=${SG}dB,afade=t=in:d=0.005,afade=t=out:st=$(awk -v s=$SL 'BEGIN{print s-0.4}'):d=0.4,adelay=${STMS}:all=1[s];[0:a][m][s]amix=inputs=3:duration=longest:normalize=0" -t "$TOTAL" -c:a pcm_f32le "$TMP/mix.wav"
# 5) loudness in two passes, then what you delivered.
M=$(ffmpeg -hide_banner -i "$TMP/mix.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { printf '%s' "$M" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
ffmpeg -hide_banner -loglevel error -y -i "$TMP/mix.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar 44100 -c:a pcm_s16le "$OUT"
ffmpeg -hide_banner -nostats -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
```
