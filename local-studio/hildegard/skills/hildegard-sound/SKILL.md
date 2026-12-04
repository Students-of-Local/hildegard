---
name: hildegard-sound
description: Use when cleaning a voice recording, removing hum or hiss, mixing music under a voice, building a podcast intro or radio spot, making free narration or sound effects, or setting loudness.
---

# Sound

## In Local Studio

The person's request is at the top of this message and after `</skill>`.

First write the targets (step 1 of the Quick path), then run the script it names. For a voice recording: `python3 -B <folder>/scripts/clean_voice.py <recording> out.wav --lufs -16 --peak -1.5`. Then run `python3 -B <folder>/scripts/measure.py out.wav --lufs -16 --peak -1` and read every line before you hand it over.

`<folder>` is the folder on the "References are relative to" line above. Run its scripts as `python3 -B <folder>/scripts/<name>.py`, and a script of yours that imports from `<folder>/scripts` as `python3 -B yours.py`: `-B` keeps Python from writing into the plugin's folder, which Local Studio hashes: a changed plugin must be allowed again.

Clean, voice, mix and measure audio with tested scripts that need only Python 3 and FFmpeg (`node` for the free voice
and effects). The user's request wins over every default here. Never write your own filter graph, gain curve or ducking
envelope: the scripts and recipes below are tested and yours won't be.

## Quick path

If you read nothing else, do these steps.

1. **Set the targets.** Copy every number in the request (length, loudness, where each sound lands). Defaults: speech
   and podcasts -16 LUFS stereo (-19 mono) with true peak -1.5 dBTP; film and online video -14 LUFS, -1 dBTP. A spoken
   script runs about 2.5 words per second, so 20 s of voice over music holds 40 to 50 words.
2. **Get the voice.** The user's own recording, cleaned:
   `python3 -B <folder>/scripts/clean_voice.py voice_raw.wav voice.wav --lufs -16 --peak -1.5` (no Python allowed: copy Recipe A
   from `references/recipes.md` exactly). No recording and no budget:
   `node scripts/voice.mjs --file script.txt --out voice.wav` (Kokoro, Apache-2.0, free for commercial use; label it
   as an AI voice).
3. **Get the effects.** Record your own, or for public or commercial work Freesound CC0 recordings:
   `FREESOUND_API_KEY=... node scripts/sfx.mjs --engine freesound --prompt "hand plane on oak" --seconds 3 --out fx1.wav`
   (a free key from freesound.org). The default `tangoflux` engine is free but for personal and school work only.
4. **Get the music.** The user's own, a CC0 or properly licensed track, or one made by script with
   **hildegard-music**. Never a commercial song without a license.
5. **Mix with a script.** Music under speech: `python3 -B <folder>/scripts/duck_mix.py voice.wav music.wav out.wav --voice-start 4 --fade-in 3 --tail 4 --fade-out 4`.
   Lines over a bed with a closing sting at an exact length: `python3 -B <folder>/scripts/spot.py out.wav --music music.wav --sting sting.wav --lines line1.wav line2.wav --total 20`.
   Effects at set times: the `adelay` mix in `references/free-voice-and-sfx.md`.
6. **Measure.** `python3 -B <folder>/scripts/measure.py out.wav --lufs -16 --peak -1.5` with the targets from step 1, and fix
   every miss (see Check before you deliver).
7. **Deliver.** The file, its measured loudness and true peak, a timeline if one was asked for, and every source with
   its license. Say an AI voice is AI.

Building the commands without running them (a plan for the user): give the same commands in order, with the user's own
file names, and say which numbers to read back from `measure.py`.

## The scripts

| Job | Script |
|---|---|
| Clean a voice: hum, hiss, rumble, quiet passages, loudness | `python3 -B <folder>/scripts/clean_voice.py voice_raw.wav out.wav --lufs -16 --peak -1.5`; one-script version: Recipe A in `references/recipes.md` |
| Music under speech (announcement, sermon, voice-over); the music drops 16 dB under the voice | `scripts/duck_mix.py`, or paste Recipe B |
| A radio spot or intro: lines in order, a bed, a sting, an exact length | `scripts/spot.py`, or paste Recipe C |
| Free narration (Kokoro and others) and sound effects | `node scripts/voice.mjs`, `node scripts/sfx.mjs`; engines, licenses and exit codes in `references/free-voice-and-sfx.md` |
| Premium voices through the listener's own Puter account | open `references/puter-voice.html` in a browser |
| A 3D spatial scene or a frame-clocked demo mix | `python3 -B <folder>/scripts/spatial_mix.py spec.json out.wav`; see `references/spatial-audio.md` |
| Measure loudness, true peak, hum and clipping | `python3 -B <folder>/scripts/measure.py out.wav` (it reads a video's sound too) |
| Cut clips into a reel with titles and music | **hildegard-video-edit** |

If you can deliver only one script, paste a recipe exactly and change only the file names and numbers on its first
lines. Recipes write a WAV and print the delivered loudness and true peak on their last two lines.

## Check before you deliver

Run `python3 -B <folder>/scripts/measure.py out.wav --lufs -16 --peak -1` (use the targets from the brief). With no Python, read the
last two lines each recipe prints.

- Loudness within 1 LU of the target, and true peak at or under the limit. If not, run it again; never ship a miss.
- Length and timing as asked (a spot to the second, music up to the word you were told).
- `hum` lines say `clean`. If one says `HUM`, the notch step did not run; fix that and measure again.
- No `CLIPPING`.

You can't hear the result, so report the measured numbers rather than describing the sound, and ask the user to
listen to the quiet parts and the loudest part.

## Recipes to paste

Why they look like this, and what to keep if you change one: `references/recipes.md`. Tested on recordings with hum at 50 and 60 Hz, heavy rumble, heavy hiss, big level dips, pops and clipped peaks. They
need only `ffmpeg`, `ffprobe`, `awk` and `sed`.

### Recipe B: music under a voice-over

Edit `START` (seconds of music before the voice), `FADEIN`, `FADEOUT`, `TAIL` (seconds after the last word) and the target. The music drops 16 dB while the voice speaks and comes back in pauses of 0.6 s or more. It is read from the voice with silencedetect, so it needs no sidechain graph. It never cuts the voice: if `TOTAL` ends before the last spoken word it stops and says how many seconds over. Raise `TOTAL`, or run it with `ALLOW_OVERRUN=1` to let the total grow to the last word plus `TAIL`.

```bash
#!/usr/bin/env bash
# Music under a voice-over: the music drops 16 dB while the voice speaks and comes back in pauses of 0.6 s or more. Edit the names and
# numbers on the next lines, then run: bash process.sh
set -euo pipefail
VOICE=${VOICE:-voice.wav}; MUSIC=${MUSIC:-music.wav}; OUT=${OUT:-out.wav}
START=${START:-4}; FADEIN=${FADEIN:-3}; FADEOUT=${FADEOUT:-4}; TAIL=${TAIL:-4}; DUCK=${DUCK:-16}; REL=${REL:--8}
TARGET=${TARGET:--16}; PEAK=${PEAK:--1.5}; TOTAL=${TOTAL:-}   # TOTAL empty = START + the voice's last word + TAIL; ALLOW_OVERRUN=1 grows a TOTAL that is too short
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
# 1) where the voice speaks: silencedetect finds pauses of 0.6 s or more; speech is what lies between them.
VD=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$VOICE")
MEAN=$(ffmpeg -hide_banner -i "$VOICE" -af volumedetect -f null - 2>&1 | sed -n 's/.*mean_volume: \(-*[0-9.]*\) dB.*/\1/p')
NOISE=$(awk -v m="$MEAN" 'BEGIN{n=m-16; if(n>-30)n=-30; if(n<-55)n=-55; print n}')
ffmpeg -hide_banner -i "$VOICE" -af "silencedetect=noise=${NOISE}dB:d=0.6" -f null - 2>&1 | grep -o 'silence_\(start\|end\): [0-9.]*' > "$TMP/sil.txt" || true
# The music gain curve: 1 = full, 10^(-DUCK/20) while the voice speaks, with ramps of 0.3 s before and 0.5 s after each stretch of speech.
SEG=$(awk -v vd="$VD" '/start/{s[++n]=$2} /end/{e[++m]=$2} END{a=0; for(i=1;i<=n;i++){ if(s[i]>a+0.05) print a, s[i]; a=(i<=m)?e[i]:vd } if(a<vd-0.05) print a, vd}' "$TMP/sil.txt")
EXPR=$(printf '%s\n' "$SEG" | awk -v st="$START" -v d="$DUCK" 'BEGIN{g=10^(-d/20)} {a=$1+st; b=$2+st; x=x (x?"+":"") sprintf("clip((t-%.3f)/0.3,0,1)*clip((%.3f-t)/0.5,0,1)", a-0.3, b+0.5)} END{printf "1-(1-%.5f)*min(1,%s)", g, x}')
LASTEND=$(printf '%s\n' "$SEG" | awk 'END{print $2}')
FULL=$(awk -v s="$START" -v e="$LASTEND" -v t="$TAIL" 'BEGIN{printf "%.2f", s+e+t}')
if [ -z "$TOTAL" ]; then TOTAL=$FULL
elif awk -v t="$TOTAL" -v s="$START" -v e="$LASTEND" 'BEGIN{exit !(t < s+e+0.1)}'; then
  OVER=$(awk -v t="$TOTAL" -v s="$START" -v e="$LASTEND" 'BEGIN{printf "%.2f", s+e+0.1-t}')
  [ "${ALLOW_OVERRUN:-0}" = 1 ] || { echo "the voice speaks until $(awk -v s="$START" -v e="$LASTEND" 'BEGIN{printf "%.2f", s+e}') s but TOTAL is $TOTAL s: $OVER s over. Use a TOTAL of at least $(awk -v t="$TOTAL" -v o="$OVER" 'BEGIN{printf "%.1f", int((t+o)*10+0.999999)/10}'), a shorter voice or a smaller START, or ALLOW_OVERRUN=1 to let the total grow. Nothing was written." >&2; exit 1; }
  echo "note: the voice needs $OVER s more than TOTAL, so the total grows from $TOTAL s to $FULL s" >&2; TOTAL=$FULL
fi
# 2) music level: set REL dB from the voice's own loudness, before ducking.
lufs() { ffmpeg -hide_banner -nostats -i "$1" ${2:-} -af ebur128 -f null - 2>&1 | sed -n 's/.*  I: *\(-*[0-9.]*\) LUFS.*/\1/p' | tail -1; }
VL=$(lufs "$VOICE"); ML=$(lufs "$MUSIC")
MG=$(awk -v v="$VL" -v m="$ML" -v r="$REL" 'BEGIN{printf "%.2f", v+r-m}')
# 3) mix: voice delayed by START, music looped if short, cut to TOTAL, ducked, faded in and out.
ffmpeg -hide_banner -loglevel error -y -i "$VOICE" -stream_loop -1 -i "$MUSIC" -filter_complex "[0:a]aformat=channel_layouts=stereo,afade=t=in:d=0.01,adelay=${START}s:all=1[v];[1:a]aformat=channel_layouts=stereo,atrim=duration=$TOTAL,asetpts=PTS-STARTPTS,volume=${MG}dB,volume='$EXPR':eval=frame:precision=float,afade=t=in:d=$FADEIN,afade=t=out:st=$(awk -v t=$TOTAL -v f=$FADEOUT 'BEGIN{print t-f}'):d=$FADEOUT[m];[v][m]amix=inputs=2:duration=longest:normalize=0" -t "$TOTAL" -c:a pcm_f32le "$TMP/mix.wav"
# 4) loudness in two passes, then what you delivered.
M=$(ffmpeg -hide_banner -i "$TMP/mix.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
v() { printf '%s' "$M" | sed -n "s/.*\"$1\" : \"\([^\"]*\)\".*/\1/p"; }
SR=$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of csv=p=0 "$VOICE")
ffmpeg -hide_banner -loglevel error -y -i "$TMP/mix.wav" -af "loudnorm=I=$TARGET:TP=$PEAK:LRA=11:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true" -ar "$SR" -c:a pcm_s16le "$OUT"
ffmpeg -hide_banner -nostats -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
```

### Recipe C: a radio spot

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

## Voice

- **Consent first.** Clone or imitate only the user's own voice or one with written consent (`voice.mjs` asks for
  `--consent`). Never imitate a real person's voice otherwise; refuse and say why. Label AI voices.
- Write for speaking: short sentences, one idea each, punctuation where a breath goes. Spell out numbers the way
  they are said.
- Make it line by line (one `voice.mjs` run per line or paragraph), so a bad line can be redone alone.
- Check narration and lyrics against the Sound section of `references/slop.md`. Generic "epic" music and robotic
  narration are the sound of slop.

**Recording the user's own voice.** On Linux, `ffmpeg -f pulse -i default -ac 1 -ar 48000 voice_raw.wav` (stop with
`q`); on macOS, `ffmpeg -f avfoundation -i ":0" -ac 1 -ar 48000 voice_raw.wav`; or any recorder app saving WAV. Record
10 s of room silence first, keep the mic a hand's width away, then run `scripts/clean_voice.py` on it.

## Music

For instrumental music, a jingle, a bed or an effect made by script, use **hildegard-music**. For a song or a music
model, the **hildegard** skill's `HG/hildegard/references/song-suno.md` (**HG** is the folder that holds the Hildegard
skills). Brief music by form and length in seconds, tempo and key,
named instruments and where it sits (under dialogue: sparse, no lead melody where words are), never by an artist.

## Sound design

Every shot has a sound even if nothing "happens": a room tone, wind, distant traffic. Silence reads as broken. Layer:

1. **Ambience** for the place, continuous across cuts in the same place.
2. **Effects** for things we see (footsteps, a door, a cup set down), in sync with the frame.
3. **Music and voice** on top.

Change the ambience exactly on the cut when the place changes; overlap it a few frames (a J or L cut) to carry the
viewer across.

## Mix and master

- Speech is the reference: everything else sits under it.
- Duck music under speech at least 12 dB, with Recipe B or `duck_mix.py`.
- Film: about -14 LUFS integrated, true peak under -1 dBTP. Speech only: -16 LUFS. Use the two-pass loudnorm in the
  recipes.
- Check: `python3 -B <folder>/scripts/measure.py final.wav`. `clipping` or `loudness` failing means fix the mix, not the limiter.

## Neon notes

- Put every timing in seconds on a timeline (0.0 s music in, 1.5 s voice, 18.5 s sting), never "after a beat".
- Use the scripts' exact flags as written here; don't invent ffmpeg options or filter names.
- Keep the voice script to the word count step 1 set; count it before you hand it over.

## Deliver

Tell the user what is in the mix, its measured loudness and true peak, and where every sound came from (their files,
a free source and its license, an AI voice and its license). For spatial work, report the measured checks and say
plainly that personal HRTF perception needs human ears.
