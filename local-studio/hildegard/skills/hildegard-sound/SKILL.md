---
name: hildegard-sound
description: Use when cleaning a voice recording, removing hum or hiss, mixing music under a voice, building a podcast intro or radio spot, making free narration or sound effects, or setting loudness.
---

# Sound

## In Local Studio

The person's request is at the top of this message and after `</skill>`.

First write the targets (step 1 of the Quick path), then run the script it names. For a gain change alone on clean 16-bit PCM use `python3 -B <folder>/scripts/level_take.py in.wav out.wav --gain-db -3` with the requested gain and NumPy. Verify gain, frames and true peak on out.wav. Report LUFS without a target unless requested. Stop there. For a named recording defect use `python3 -B <folder>/scripts/clean_voice.py <recording> out.wav --lufs -16 --peak -1.5`. For that repair run `python3 -B <folder>/scripts/measure.py out.wav --lufs -16 --peak -1` and read every line before you hand it over.

`<folder>` is the folder on the "References are relative to" line above. Run its scripts as `python3 -B <folder>/scripts/<name>.py`, and a script of yours that imports from `<folder>/scripts` as `python3 -B yours.py`: `-B` keeps Python from writing into the plugin's folder, which Local Studio hashes: a changed plugin must be allowed again.

Clean, voice, mix and measure audio with tested scripts that need only Python 3 and FFmpeg (`node` for the free voice
and effects). The user's request wins over every default here. Never write your own filter graph, gain curve or ducking
envelope: the scripts and recipes below are tested and yours won't be.

## Quick path

For a gain change alone on clean 16-bit PCM, use `python3 -B <folder>/scripts/level_take.py in.wav out.wav --gain-db -3` with the requested gain and NumPy. Verify gain, frames and true peak on out.wav. Report LUFS without a target unless requested. Stop there. Skip cleanup and mix normalization. For voice direction, realistic Foley or a revision with listener notes, use [direction and review](references/direction.md). Keep the original whenever the comparison is inconclusive.

For a requested voice audition, [compare the same line blind](references/casting.md).
Keep the original if a new voice loses words, intent, pronunciation or timing. Compare against Kokoro
only for a requested draft or a user-selected baseline. Keep private speech local.

**No shell or tools here** (a chat, or tools turned off)? Then you are writing a plan: give the user the commands
in order, with their file names, and the checks to run after. Never write tool-call markup or claim a result you
did not get.

1. **Set the targets.** Copy every number in the request (length, loudness, where each sound lands). Defaults: speech
   and podcasts -16 LUFS stereo (-19 mono) with true peak -1.5 dBTP; film and online video -14 LUFS, -1 dBTP. A spoken
   script runs about 2.5 words per second, so 20 s of voice over music holds 40 to 50 words.
2. **Get the voice.** For every offline or private request, never use automatic or hosted fallback.
   For offline stock voice comparisons, start with [level-matched auditions](references/auditions.md).
   Only run the ONNX helper with approved phonemes. Without approved phonemes, use a verified offline
   text engine that supports the requested controls or stop and report the missing input.
   Preserve supplied performances and explicit controls. Only for a named defect such as hum, use
   `python3 -B <folder>/scripts/clean_voice.py voice_raw.wav voice.wav --lufs -16 --peak -1.5` (no Python allowed: copy Recipe A
   from `references/recipes.md` exactly). For generated speech, follow **Voice** below before the full render.
   `--engine auto` tries local, Chatterbox, then Edge. It picks the first working engine and can send text off-device.
   Use `--engine local` for private scripts. Audition Edge before using it. Reserve Kokoro for requested drafts.
   If no suitable engine works, report what failed. Never silently switch to a system voice.
3. **Get the effects.** For offline 5-layer procedural physical & modal cinema SFX across any genre (`heavy_impact`, `sharp_crack`, `structural_breach`, `energy_riser`, `metallic_ricochet`, `mechanical_latch`, `sub_drop`, `room_ambience`, parametric via `--pitch`, `--room-size`, `--intensity`), run `python3 -B <folder>/scripts/cinema_sfx.py --preset structural_breach --out fx1.wav`. Or record your own, search zero-key CC0 audio via [Local Studio Search (`lss`)](https://github.com/Students-of-Local/local-studio-search) (`lss search "<sound>" --sources sfx --json`), or for Freesound CC0 recordings:
   `FREESOUND_API_KEY=... node <folder>/scripts/sfx.mjs --engine freesound --prompt "hand plane on oak" --seconds 3 --out fx1.wav`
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

**The user runs it with FFmpeg alone** (they said so, or you are writing a plan in a chat): give these tested
commands with their file names and numbers, never a script they don't have. They record, clean, mix with the music
ducked under the voice, and measure:

```sh
ffmpeg -f pulse -i default -ac 1 -ar 48000 -t 25 voice_raw.wav    # Linux mic; stop early with q
ffmpeg -i voice_raw.wav -af "highpass=f=80,lowpass=f=12000,afftdn=nf=-25,acompressor=threshold=-20dB:ratio=3:attack=5:release=100,loudnorm=I=-16:TP=-1.5:LRA=7" -ar 48000 voice.wav
ffmpeg -i music.wav -i voice.wav -i fx.wav -filter_complex "[1:a]adelay=4000:all=1,apad,asplit[vo][key];[0:a]volume=-6dB[m];[m][key]sidechaincompress=threshold=0.02:ratio=10:attack=20:release=400[duck];[2:a]adelay=2000:all=1[fx];[duck][vo][fx]amix=inputs=3:normalize=0:duration=first,atrim=0:20,afade=t=out:st=17:d=3,loudnorm=I=-16:TP=-1.5:LRA=11[a]" -map "[a]" -ar 48000 intro.wav
ffmpeg -i intro.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):"
ffmpeg -i intro.wav -c:a libmp3lame -b:a 192k intro.mp3
```

The voice enters at 4 s (`adelay=4000`), the effect at 2 s, the music drops about 20 dB under the voice, and the
piece is cut to 20 s with a 3 s fade (`atrim`, `afade`); change those numbers to the timeline. The music must run at
least as long as the piece. Tested: 20.0 s, -15.6 LUFS, peak -4 dBFS. For an exact two-pass loudness, paste Recipe B or C below.

## The scripts

| Job | Script |
|---|---|
| Clean a voice: hum, hiss, rumble, quiet passages, loudness | `python3 -B <folder>/scripts/clean_voice.py voice_raw.wav out.wav --lufs -16 --peak -1.5`; one-script version: Recipe A in `references/recipes.md` |
| Music under speech (announcement, sermon, voice-over); the music drops 16 dB under the voice | `python3 -B <folder>/scripts/duck_mix.py`, or paste Recipe B |
| A radio spot or intro: lines in order, a bed, a sting, an exact length | `python3 -B <folder>/scripts/spot.py`, or paste Recipe C from `references/recipes.md` |
| Free narration (SOTA `--engine auto`, General American English `--accent en-US`, `--lexicon`) and sound effects | `node <folder>/scripts/voice.mjs`, `node <folder>/scripts/pronounce.mjs`, `node <folder>/scripts/sfx.mjs`; engines, licenses and exit codes in `references/free-voice-and-sfx.md` |
| Premium voices through the listener's own Puter account | open `references/puter-voice.html` in a browser |
| A 3D spatial scene or a frame-clocked demo mix | `python3 -B <folder>/scripts/spatial_mix.py spec.json out.wav`; see `references/spatial-audio.md` |
| 4-layer cinema mix (studio-EQ voice + room tone + ducked lush ambient bed + cue-locked risers/sub-hits/whooshes/ticks/shimmers, two-pass `-14 LUFS`, optional `--video` mux) | `python3 -B <folder>/scripts/cinema_mix.py mix.json out.mp4 --video silent.mp4` |
| Measure loudness, true peak, hum and clipping | `python3 -B <folder>/scripts/measure.py out.wav` (it reads a video's sound too) |
| Cut clips into a reel with titles and music | **hildegard-video-edit** |

If you can deliver only one script, paste a recipe exactly and change only the file names and numbers on its first
lines. Recipes write a WAV and print the delivered loudness and true peak on their last two lines.

## Check before you deliver

For gain alone use the verified level_take result above. The following mix targets apply to other jobs.

Run `python3 -B <folder>/scripts/measure.py out.wav --lufs -16 --peak -1` (use the targets from the brief). With no Python, read the
last two lines each recipe prints.

- Loudness within 1 LU of the target, and true peak at or under the limit. If not, run it again; never ship a miss.
- Length and timing as asked (a spot to the second, music up to the word you were told).
- `hum` lines say `clean`. If one says `HUM`, the notch step did not run; fix that and measure again.
- No `CLIPPING`.

If you cannot listen, report the measurements and mark the take as awaiting listening and pronunciation review.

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

## Voice

- **Consent first.** Clone or imitate only the user's own voice or one with written consent (`voice.mjs` asks for
  `--consent`). Never imitate a real person's voice otherwise; refuse and say why. Label AI voices.
- Audition two permitted voices on the same 15-second excerpt with a name, a number, a pause and an emotional turn.
  Check local models (`curl -fsS http://127.0.0.1:8880/v1/models` if supported), accent samples and speaker rights.
  Compare available speakers from [Qwen3-TTS CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) and [Chatterbox](https://github.com/resemble-ai/chatterbox).
- Check names against a first-party recording. Keep captions verbatim. Put only spoken forms in `names.json`,
  e.g. `{"Zoë":"Zoh-ee"}`. Inspect `node <folder>/scripts/voice.mjs --file take.txt --lexicon names.json --audit-pronunciation`.
  For each confirmed model and voice, set MODEL, VOICE and a distinct TAKE label, then run
  `node <folder>/scripts/voice.mjs --engine local --model "$MODEL" --voice "$VOICE" --file take.txt --lexicon names.json --out "$TAKE.wav"`.
- Match playback loudness within 1 LU using `python3 -B <folder>/scripts/measure.py "$TAKE.wav"` and player gain. Shuffle labels.
  Listen dry and under the score for stress, breath, phrasing and consonants. Reject wrong names or dropped words.
  Correct the lexicon, replay the whole sentence, then lock model, voice, speed and lexicon for the complete read.
- Write for speaking: short sentences, one idea each, punctuation where a breath goes. Spell out numbers the way
  they are said.
- Make it line by line (one `voice.mjs` run per line or paragraph), so a bad line can be redone alone.
- Check narration and lyrics against the Sound section of `references/slop.md`. Generic "epic" music and robotic
  narration are the sound of slop.

**Recording the user's own voice.** Linux: the first line of the FFmpeg-alone block; macOS: `-f avfoundation -i
":0"` in its place. Record 10 s of room silence first and keep the mic a hand's width away.

## Music

Instrumental music, a jingle or a bed made by script: **hildegard-music**. A song: `HG/hildegard/references/song-suno.md`.
Brief music by length in seconds, tempo, key, named instruments and where it sits (under dialogue: no lead melody
where words are), never by an artist.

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
- A plan for the user gives runnable commands (the FFmpeg-alone block or a recipe), not the names of scripts they
  don't have.

## Preserve model inputs

Before switching engines, compare against the [same brief and original inputs](references/model-guide.md).
An explicit `--model` or `--url` keeps auto on the local endpoint. A named voice or a non-default speed skips
Chatterbox. For private narration choose local explicitly. Auto without a local constraint can send text
to another service. F5 accepts a reference transcript. Chatterbox accepts reference audio only. Negative prompts
for effects require MMAudio. Keep the original take until the replacement passes every required check.

## Deliver

Tell the user what is in the mix, its measured loudness and true peak, and where every sound came from (their files,
a free source and its license, an AI voice and its license). For spatial work, report the measured checks and say
plainly that personal HRTF perception needs human ears.
