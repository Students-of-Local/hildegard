# Plan: 30-second explainer, "Why a bicycle stays up"

**Unrendered plan.** Nothing has been drawn, recorded or mixed yet. The narration and sounds need the tools below, and the timings need checking against the real audio files.

**Template:** No explainer template exists. Copy `kinetic.json` (the closest, 13 s) to `work/bike.json`, set `duration` to 30, and replace the layers with the beats below. The bike is simple shapes: circles for wheels, lines for the frame and fork, and a line from the steering axis to the contact point to show trail.

**Accuracy note:** The narration credits trail and steering as the main reason a bicycle self-balances. It does not credit spinning wheels as the main cause, since their gyroscopic effect is small.

## Beat table (1920x1080, 30.0 s total)

| Beat | Time | On screen | Narration (words) | Visual | Sound cue |
|---|---|---|---|---|---|
| 1 | 0–4 s | "Why does a bicycle stay up?" | 9 | Bike upright, still | Wheel whir starts at 4.0 s |
| 2 | 4–9 s | "Still: it falls." | 12 | Still bike tips over; then it rolls and stays up | Wheel whir (under this beat) |
| 3 | 9–16 s | Title "Trail", subhead "the wheel sits behind the steering axis" | 13 | Fork line, axis, and contact point with a gap | Soft tick at 9.0 s |
| 4 | 16–21 s | "Lean left, steer left." | 11 | Bike leans; front wheel turns into the lean | Short whoosh at 16.0 s |
| 5 | 21–26 s | "It rights itself." | 12 | Bike comes back upright | (none) |
| 6 | 26–30 s | "Speed + steady hands." | 8 | Clean hold on the last 1 s | Soft chime at 26.0 s |

Each beat fits the timing rules: the on-screen words are held at least as long as the table in the skill requires, and narration stays under 2.5 words per second (about 2.2 overall).

## Narration script

1. Why does a bicycle stay up when it moves?
2. Stand still, and it tips over. Ride it, and it stays upright.
3. The front wheel trails behind the steering axis, like a shopping cart wheel.
4. Lean a little, and the front wheel turns into the lean.
5. The bike steers back under your weight, so it rights itself.
6. Speed helps, and a steady rider does the rest.

Write each line to its own file (`work/beat1.txt` to `work/beat6.txt`). If a generated voice line runs past its beat, shorten the line or move the beat, then re-render.

## Sound effects

| File | Search | Length | Starts |
|---|---|---|---|
| `fx-wheel.wav` | "bicycle wheel spin" | 5 s | 4.0 s |
| `fx-tick.wav` | "soft tick click" | 1 s | 9.0 s |
| `fx-whoosh.wav` | "short whoosh" | 1 s | 16.0 s |
| `fx-chime.wav` | "soft bell chime" | 2 s | 26.0 s |

Use Freesound (CC0), so the sounds can be used freely. The default `tangoflux` engine is for personal and school work only, so avoid it for anything you publish.

## Free tools

- **Voice:** Kokoro, Apache-2.0, offline. Needs Node 22 or newer. The first run downloads the model once. Label the narrator as AI in the delivery.
- **Sound effects:** Freesound, CC0. Needs a free `FREESOUND_API_KEY`.
- **Rendering and mixing:** `scripts/motion.py` with the FFmpeg it uses (or PyAV).

## Commands

Check the environment once:

```sh
python3 -c "import numpy, PIL; print('ok')" && (command -v ffmpeg >/dev/null && echo "ffmpeg ok" || python3 -c "import av; print('av ok')")
```

Narration (one file per beat):

```sh
for i in 1 2 3 4 5 6; do
  node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat$i.txt --out work/vo$i.wav
done
```

Sound effects (set your key first: `export FREESOUND_API_KEY=...`):

```sh
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle wheel spin" --seconds 5 --out work/fx-wheel.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft tick click" --seconds 1 --out work/fx-tick.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "short whoosh" --seconds 1 --out work/fx-whoosh.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft bell chime" --seconds 2 --out work/fx-chime.wav
```

Check the narration lengths before placing them (`ffprobe` if installed; otherwise the duration shown by `ffmpeg -i`). Each voice line should end before the next beat's narration starts.

Check the spec, then render with the audio mixed in:

```sh
python3 <skill>/scripts/motion.py work/bike.json --check
python3 <skill>/scripts/motion.py work/bike.json work/bike.mp4 --preview work/bike-sheet.jpg
```

Verify the loudness of the finished file:

```sh
ffmpeg -i work/bike.mp4 -af ebur128 -f null -
```

## Audio spec (in `work/bike.json`)

```json
"audio": [
  {"file": "vo1.wav", "start": 0.3},
  {"file": "vo2.wav", "start": 4.3},
  {"file": "vo3.wav", "start": 9.3},
  {"file": "vo4.wav", "start": 16.3},
  {"file": "vo5.wav", "start": 21.3},
  {"file": "vo6.wav", "start": 26.3},
  {"file": "fx-wheel.wav", "start": 4.0, "volume_db": -12},
  {"file": "fx-tick.wav", "start": 9.0, "volume_db": -8},
  {"file": "fx-whoosh.wav", "start": 16.0, "volume_db": -8},
  {"file": "fx-chime.wav", "start": 26.0, "volume_db": -8}
]
```

The mix is normalized to -14 LUFS by default. If the render has to be done elsewhere, the FFmpeg command in the skill's audio section applies.

## Open items

- I have not checked the spec fields for rotation or keyframes yet. The lean in beat 4 depends on them, so check `references/spec.md` before building.
- The narration timing depends on the real voice files, which I can only measure after generating them.

I can build the spec and render it next if you want me to proceed.
