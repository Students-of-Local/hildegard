# Plan: 30 s explainer, why a bicycle stays upright (1920x1080)

This is a plan only. Nothing is rendered yet. I haven't opened `kinetic.json` or `references/spec.md` in this session, so the spec edits below need checking against them. `--check` is the final test.

**Template:** No template is an explainer. `kinetic.json` (13 s, one phrase per beat) is the closest, so copy it and extend it to six scenes totaling 30 s.

**Narration:** Free tools only. Kokoro (Apache-2.0, offline) for the voice, and Freesound (CC0, free API key) for the sounds. The default `tangoflux` engine is for personal and school work only, so avoid it if the video may be shared or used commercially.

## Beats

Total narration is 62 words in 30 s, under the 2.5 words per second pace.

| Beat | Time | On-screen words | Narration (words) | Sound |
|---|---|---|---|---|
| 1 | 0.0–4.0 s | Why a bike stays up | "A parked bike falls over. A moving one stays up." (10) | fx1 wheel ticking, from 0.0 s, under the voice |
| 2 | 4.0–9.0 s | Lean, and the front wheel turns | "Lean right, and the front wheel turns right, into the fall." (11) | fx2 soft click, at 4.0 s |
| 3 | 9.0–14.0 s | The wheel trails behind the steering axis | "It trails behind the steering axis, like a shopping cart wheel." (11) | fx3 whoosh, at 9.0 s |
| 4 | 14.0–19.0 s | Rolling, the wheel steers back under you | "Rolling, the wheel steers itself back under you." (8) | none |
| 5 | 19.0–24.0 s | Spinning wheels help a little | "Spinning wheels help a little, but steering does most of the work." (12) | none |
| 6 | 24.0–30.0 s | Steer into every lean | "So a bike stays up by steering into every lean." (10) | fx4 soft chime, at 24.0 s |

Beat 6 holds its last second with nothing moving, as the skill requires. Its end card also carries a small credit line, "Narration: AI voice", since the skill asks that AI voices be labelled.

**Diagram (optional):** Beats 2 to 4 can use a side view drawn with two circles for wheels and lines for the frame and steering axis. Use it only if `spec.md` confirms those layer types. Otherwise keep the scenes text-only.

## Spec edits

- Copy `kinetic.json` to `work/bike.json` and set `duration` to 30.
- Make six scenes at the start times in the table, with the same font, colors and sizes throughout.
- Use one entrance family (`rise` for the headline, `fade` for the line under it).
- Use `cut` between beats. A crossfade overlaps scenes by 0.6 s, so it would need the scene lengths adjusted.
- Set narration timing so each voice clip finishes inside its beat. Check the clip lengths, because Kokoro's timing is not exact.
- Add an `audio` list. Voice clips at 0 dB, effects at -12 dB:

```json
"audio": [
  {"file": "vo1.wav", "start": 0.0},
  {"file": "vo2.wav", "start": 4.0},
  {"file": "vo3.wav", "start": 9.0},
  {"file": "vo4.wav", "start": 14.0},
  {"file": "vo5.wav", "start": 19.0},
  {"file": "vo6.wav", "start": 24.0},
  {"file": "fx1.wav", "start": 0.0, "volume_db": -12},
  {"file": "fx2.wav", "start": 4.0, "volume_db": -12},
  {"file": "fx3.wav", "start": 9.0, "volume_db": -12},
  {"file": "fx4.wav", "start": 24.0, "volume_db": -12}
]
```

The mix is normalized to -14 LUFS by default.

## Sounds

| File | Freesound prompt | Length |
|---|---|---|
| fx1.wav | bicycle wheel spinning ticking | 3 s |
| fx2.wav | soft UI click | 1 s |
| fx3.wav | soft whoosh | 1.5 s |
| fx4.wav | soft chime | 2 s |

Set your own `FREESOUND_API_KEY` in the shell. Don't write it into a file.

## Commands, in order

Write the six narration texts into `work/beat1.txt` through `work/beat6.txt` before the voice step. Set `HG` to the folder that contains the Hildegard skills.

```sh
# 0. Check tools (python3, numpy, Pillow, ffmpeg or PyAV)
python3 -c "import numpy, PIL; print('ok')" && (command -v ffmpeg >/dev/null && echo "ffmpeg ok" || python3 -c "import av; print('av ok')")

# 1. Working folder and template
mkdir -p work && cp "$HG/hildegard-motion/templates/kinetic.json" work/bike.json

# 2. Narration, one file per beat (Node 22+; first run downloads Kokoro)
for i in 1 2 3 4 5 6; do
  node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat$i.txt --out work/vo$i.wav
done

# 3. Sound effects (needs FREESOUND_API_KEY)
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle wheel spinning ticking" --seconds 3 --out work/fx1.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft UI click" --seconds 1 --out work/fx2.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft whoosh" --seconds 1.5 --out work/fx3.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft chime" --seconds 2 --out work/fx4.wav

# 4. Check until it prints "result: clean"; fix each line it names
python3 "$HG/hildegard-motion/scripts/motion.py" work/bike.json --check

# 5. Render, mix the audio list into the MP4, and make the contact sheet
python3 "$HG/hildegard-motion/scripts/motion.py" work/bike.json work/bike.mp4 --preview work/bike-sheet.jpg
```

Step 5 mixes the audio itself because the spec has an `audio` list. The FFmpeg mix command is only needed for a video rendered somewhere else, so I haven't included one here.

## Checks before delivery

- Read the contact sheet against the table: text readable, nothing near an edge, the end card clean.
- Compare every on-screen word and the narration against the physics. The claims are that the front wheel steers into a lean, that the trail makes it self-centering, and that steering does most of the work while the spinning wheels add a smaller gyroscopic effect.
- You can't hear the audio. Listen to the MP4 before you deliver it.
