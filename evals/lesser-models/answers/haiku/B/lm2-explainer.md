# Plan: "Why doesn't a bicycle stay upright?" (30 s, 1920×1080, unrendered)

Nothing is rendered yet. This is the beat table, script, sound plan, and commands, in order.

## Beats

Six beats add up to exactly 30.0 s. Each beat has at most 12 on-screen words and its narration fits 2.5 words per second.

| # | Time | Length | On-screen words | Visual | Narration words |
|---|---|---|---|---|---|
| 1 | 0.0–4.0 | 4 s | "Why doesn't a bike fall over?" (6) | Dark background, a line-drawn bike tipping | 9 |
| 2 | 4.0–9.0 | 5 s | "The front wheel steers into the lean." (7) | Bike leaning, arrow showing the front wheel turning | 10 |
| 3 | 9.0–15.0 | 6 s | "TRAIL" and "contact point behind the steering axis" (7) | Vertical steering-axis line, a dot for the contact point sitting behind it | 12 |
| 4 | 15.0–21.0 | 6 s | "LEAN → STEER → UPRIGHT" (3) | Three arrows that appear in sequence | 10 |
| 5 | 21.0–26.0 | 5 s | "Speed makes it easier." (4) | Wheel spinning, then a speed line | 11 |
| 6 | 26.0–30.0 | 4 s | "Speed + steering = upright" (4) | Upright bike; last 1 s holds with nothing moving | 7 |

## Narration script

Write each line to its own text file (`beat1.txt` to `beat6.txt`) so a bad take can be redone alone. Label the narration as an AI voice.

| Beat | Slot | Line |
|---|---|---|
| 1 | 0.3 s | "A parked bike tips. A moving one stays up." |
| 2 | 4.3 s | "Lean it, and the front wheel turns into the lean." |
| 3 | 9.3 s | "Its contact point sits behind the steering axis. That offset is trail." |
| 4 | 15.3 s | "Trail makes steering self-correcting. Lean, and the bike rights itself." |
| 5 | 21.3 s | "Spinning wheels add a little steadiness, and speed makes it easier." |
| 6 | 26.3 s | "Speed and steering keep a bike upright." |

Each line is at or under 2.5 words per second for its beat. Each clip must finish before the next beat starts.

**Accuracy note:** This follows the standard account. Steering and trail do most of the work, and the spinning wheels' gyroscopic effect is small. Check the wording against a physics source before you publish.

## Sound effects

| Effect | Starts at | Length | Freesound prompt | Level |
|---|---|---|---|---|
| Whoosh (scene change) | 4.0 s | 1 s | "soft whoosh transition" | -8 dB |
| Tick (LEAN → STEER → UPRIGHT appears) | 15.0 s | 0.5 s | "ratchet tick short click" | -10 dB |
| Wheel spin | 21.0 s | 2 s | "bicycle wheel spinning freewheel ticking" | -12 dB |
| Soft chime (resolve) | 26.0 s | 1.5 s | "soft single chime resolve" | -10 dB |

## Free tools

- **Narration:** Kokoro, through `voice.mjs`. It is Apache-2.0 licensed and runs offline. It needs Node 22 or newer, and its first run downloads the model once.
- **Sound effects:** Freesound, through `sfx.mjs --engine freesound`. Its recordings are CC0. It needs a free `FREESOUND_API_KEY` from a Freesound account.
- **Avoid for anything published:** the `tangoflux` engine is for personal and school use only.
- **Also needed:** Python 3.10+, numpy, Pillow, and ffmpeg (or PyAV).

## Spec changes

1. Copy `promo.json` (the closest template, at 15 s) to `work/explainer.json`. No template is 30 s.
2. Set `duration` to 30 and the frame to 1920×1080 (see `references/spec.md` for the field names).
3. Replace the scenes with the six beats above. Remove the sample photos.
4. Draw the diagrams with lines, circles and polygons: the steering axis, the contact dot, the bike outline, and the arrows.
5. Add the `audio` list below. Keep every audio file in `work/` and reference it by its bare name, since paths are relative to the spec.

## Commands, in order

```sh
HG=<path to the Hildegard folder>
mkdir -p work

# 1. Narration, one file per beat (after writing beat1.txt to beat6.txt)
for i in 1 2 3 4 5 6; do
  node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat$i.txt --out work/vo$i.wav
done

# 2. Sound effects (needs FREESOUND_API_KEY set)
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft whoosh transition" --seconds 1 --out work/fx1.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "ratchet tick short click" --seconds 0.5 --out work/fx2.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle wheel spinning freewheel ticking" --seconds 2 --out work/fx3.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft single chime resolve" --seconds 1.5 --out work/fx4.wav

# 3. Confirm each narration clip ends before its slot (vo1 < 4 s, vo2 < 5 s, and so on)
for i in 1 2 3 4 5 6; do
  ffprobe -v error -show_entries format=duration -of csv=p=0 work/vo$i.wav
done
```

Add the `audio` list to `work/explainer.json`:

```json
"audio": [
  {"file": "vo1.wav", "start": 0.3},
  {"file": "vo2.wav", "start": 4.3},
  {"file": "vo3.wav", "start": 9.3},
  {"file": "vo4.wav", "start": 15.3},
  {"file": "vo5.wav", "start": 21.3},
  {"file": "vo6.wav", "start": 26.3},
  {"file": "fx1.wav", "start": 4.0, "volume_db": -8},
  {"file": "fx2.wav", "start": 15.0, "volume_db": -10},
  {"file": "fx3.wav", "start": 21.0, "volume_db": -12},
  {"file": "fx4.wav", "start": 26.0, "volume_db": -10}
]
```

Then check, render, and preview:

```sh
python3 "$HG/hildegard-motion/scripts/motion.py" work/explainer.json --check
python3 "$HG/hildegard-motion/scripts/motion.py" work/explainer.json work/explainer.mp4 --preview work/explainer-sheet.jpg
```

Fix anything `--check` reports using its `Fix:` line, and do not use `--force`. Then open the contact sheet and confirm every word is readable and spelled correctly.

## What is still open

- I have not rendered the video, so I have not checked the timing, the contrast, or the sheet.
- I cannot hear the audio, so the narration and sound levels still need a listen.
- I need the Hildegard folder path and a Freesound API key before the sound commands will run.

Tell me if you want me to build this. I would start by copying `promo.json` and running `--check`.
