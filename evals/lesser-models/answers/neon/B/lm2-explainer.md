This is a **planning-only** blueprint (**unrendered** — no video or audio files have been generated yet).

### Beat Table (30.0 s total, 1920×1080)

Every beat stays under 12 on-screen words and under the 2.5 words/sec narration ceiling, with a 1.0 s static hold on the final frame (29.0–30.0 s).

| Beat | Start – End (Length) | On-Screen Words | Narration Script (Word Count) | Sound Cue (Start, Level) |
|---|---|---|---|---|
| 1 | 0.0 – 4.5 s (4.5 s) | `Why doesn't it fall?` | "A parked bicycle falls over. A moving one stays upright." (10 words) | `0.2 s` — `fx1.wav`: kickstand metal tap (`-8 dB`) |
| 2 | 4.5 – 9.5 s (5.0 s) | `It steers into leans.` | "The main secret is steering. When it leans, the wheel turns." (11 words) | `5.0 s` — `fx2.wav`: bicycle chain whir (`-8 dB`) |
| 3 | 9.5 – 15.0 s (5.5 s) | `The fork geometry guides it.` | "The angled front fork pushes the wheel back under the falling frame." (12 words) | `10.0 s` — `fx3.wav`: soft mechanical whoosh (`-10 dB`) |
| 4 | 15.0 – 20.0 s (5.0 s) | `Spinning wheels help too.` | "Spinning wheels add a gyroscopic nudge, helping turn the front wheel." (11 words) | `15.5 s` — `fx4.wav`: spinning wheel spokes hum (`-9 dB`) |
| 5 | 20.0 – 25.0 s (5.0 s) | `Speed makes it work.` | "Forward speed lets those tiny corrections catch you before you tip." (11 words) | `20.5 s` — `fx5.wav`: tires rolling on pavement (`-10 dB`) |
| 6 | 25.0 – 30.0 s (5.0 s) | `Keep moving to stay upright.` | "A bike stays up by constantly steering under itself." (9 words; finishes by 29.0 s for 1 s hold) | `25.5 s` — `fx6.wav`: bicycle bell ding (`-8 dB`) |

---

### Free Voice & Sound Tools

- **Voice (Narration):** `hildegard-sound/scripts/voice.mjs` using **Kokoro** (Apache-2.0, free, offline). Requires **Node 22+**; downloads the model once on first run. Label the narration as an **AI voice** when publishing.
- **Sound Effects:** `hildegard-sound/scripts/sfx.mjs` with `--engine freesound` (returns **CC0** recordings; requires a free `FREESOUND_API_KEY`). *(Note: the default `tangoflux` engine is for personal/school use only.)*

---

### Spec Changes (Starting from `promo.json`)

1. Copy `$HG/hildegard-motion/templates/promo.json` to `work/bicycle.json` (never start from a blank file).
2. Set resolution to `1920x1080` and `"duration": 30` (accounting for transition overlaps so scenes add up to `30.0` s).
3. Replace the template's scenes with the 6 beats above:
   - Remove any `sample:` photo layers; use clean geometric shapes (circles/lines for the wheel, angled fork, and lean arrows) with 3 colors (dark background, light text, one accent).
   - Keep headline sizes in the `8–13` range, inside the 5% safe margin, and use one entrance family (`rise` at `0.6 s`) with `crossfade` (`0.6 s`) transitions.
   - Ensure the final scene's animations finish by `29.0 s` so the last frame holds still for `1.0 s`.
4. Add the `"audio"` array placing each voice and SFX file by second (normalized to `-14 LUFS` by default):

```json
"audio": [
  {"file": "vo1.wav", "start": 0.3},
  {"file": "vo2.wav", "start": 4.8},
  {"file": "vo3.wav", "start": 9.8},
  {"file": "vo4.wav", "start": 15.3},
  {"file": "vo5.wav", "start": 20.3},
  {"file": "vo6.wav", "start": 25.3},
  {"file": "fx1.wav", "start": 0.2, "volume_db": -8},
  {"file": "fx2.wav", "start": 5.0, "volume_db": -8},
  {"file": "fx3.wav", "start": 10.0, "volume_db": -10},
  {"file": "fx4.wav", "start": 15.5, "volume_db": -9},
  {"file": "fx5.wav", "start": 20.5, "volume_db": -10},
  {"file": "fx6.wav", "start": 25.5, "volume_db": -8}
]
```

---

### Commands in Order

1. **Check Python/FFmpeg prerequisites:**
```sh
python3 -c "import numpy, PIL; print('ok')" && (command -v ffmpeg >/dev/null && echo "ffmpeg ok" || python3 -c "import av; print('av ok')")
```

2. **Copy the template:**
```sh
mkdir -p work
cp "$HG/hildegard-motion/templates/promo.json" work/bicycle.json
```

3. **Generate narration per beat (Kokoro, offline):**
Put each beat's narration line into `work/beat1.txt` … `work/beat6.txt`, then run:
```sh
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat1.txt --out work/vo1.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat2.txt --out work/vo2.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat3.txt --out work/vo3.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat4.txt --out work/vo4.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat5.txt --out work/vo5.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat6.txt --out work/vo6.wav
```

4. **Fetch free CC0 sound effects (Freesound):**
```sh
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle kickstand metal click" --seconds 1 --out work/fx1.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle chain whir" --seconds 2 --out work/fx2.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft mechanical whoosh" --seconds 1.5 --out work/fx3.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle wheel spokes spinning" --seconds 2 --out work/fx4.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle tires rolling on asphalt" --seconds 2 --out work/fx5.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle bell ding" --seconds 1.5 --out work/fx6.wav
```

5. **Check the spec until it prints `result: clean`:**
```sh
python3 "$HG/hildegard-motion/scripts/motion.py" work/bicycle.json --check
```

6. **Render video + mixed audio and generate the 8-frame preview sheet:**
```sh
python3 "$HG/hildegard-motion/scripts/motion.py" work/bicycle.json work/bicycle.mp4 --preview work/bicycle-sheet.jpg
```

7. **Alternative: mux a separate mixed audio track (`mix.wav`) onto an already-rendered video without re-encoding the picture:**
```sh
ffmpeg -i work/bicycle-silent.mp4 -i work/mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest work/bicycle.mp4
```
