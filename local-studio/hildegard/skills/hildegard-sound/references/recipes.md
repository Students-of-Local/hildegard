# Recipe A, and why the recipes look like this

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

