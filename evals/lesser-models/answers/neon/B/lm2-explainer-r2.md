This is an **unrendered plan** for a 30-second, 1920×1080 animated explainer built in code.

---

### 1. Beat Table, Narration & Sound Cues (30.0 s total)

Narration is paced under **2.5 words/sec** (≤ 12 words per 5 s beat), and on-screen text stays at **4–7 words** per beat. The final beat leaves a **≥ 1 s static hold** at the end.

| Beat | Time (s) | Duration | On-Screen Words | Narration Script (word count) | Sound Cue (start time) |
|---|---|---|---|---|---|
| 1 | 0.0–5.0 | 5.0 s | Why does a moving bike stay upright? | "A parked bicycle tips right over, yet a rolling one balances itself." *(12 words)* | `fx1.wav` — bicycle chain whir (0.5 s) |
| 2 | 5.0–10.0 | 5.0 s | Not just spinning wheels. | "Most people credit spinning wheels, but the real trick is self-steering." *(11 words)* | — |
| 3 | 10.0–15.0 | 5.0 s | The front fork steers into lean. | "Its angled fork makes the front wheel turn toward any lean." *(11 words)* | `fx2.wav` — soft mechanical click (10.5 s) |
| 4 | 15.0–20.0 | 5.0 s | Front weight helps pull it back. | "Weight ahead of the steering axis also nudges the wheel sideways." *(11 words)* | — |
| 5 | 20.0–25.0 | 5.0 s | Wheels roll back under your weight. | "As you move forward, the tires roll right back underneath you." *(11 words)* | `fx3.wav` — tire rolling on pavement (21.0 s) |
| 6 | 25.0–30.0 | 5.0 s | Speed lets the bike catch itself. | "Keep moving, and the bicycle catches its own fall." *(9 words; ends ~28.8 s for a clean 1.2 s hold)* | `fx4.wav` — gentle bicycle bell ding (28.0 s) |

---

### 2. Free Voice & Sound Tools

- **Narration (Voice):** **Kokoro** (**Apache-2.0**, free, offline) via `hildegard-sound/scripts/voice.mjs`. Requires Node 22+ (downloads the model once on first run). *Note: label the narration as an AI voice when publishing.*
- **Sound Effects:** **Freesound** (**CC0** recordings) via `hildegard-sound/scripts/sfx.mjs --engine freesound`. Requires a free `FREESOUND_API_KEY`. *(Avoid the default `tangoflux` engine if this is for commercial use, as it is for personal and school work only.)*

---

### 3. Spec Changes (Starting from `kinetic.json`)

Copy `kinetic.json` as your base and update:
- **Canvas & length:** `1920x1080`, `duration: 30.0`.
- **Scenes:** 6 scenes of 5.0 s each (if using `crossfade` transitions of 0.5 s, lengthen scenes slightly so total duration minus overlaps equals `30.0` s).
- **Typography & colors:** Keep 2–3 colors (dark background, light text, one accent), type size 8–13% for headlines, 5% safe margin, and one entrance family (e.g., `rise` over 0.6 s).
- **Visuals (optional):** Add simple geometric vector shapes (`circle` for wheels, `line` for the angled fork) behind or beside the text, keeping contrast ≥ 4.5:1 for small text and ≥ 3:1 for large text.

---

### 4. Commands in Order

#### Step 1: Get the Hildegard scripts and check dependencies
```sh
git clone https://github.com/Students-of-Local/hildegard
export HG="$PWD/hildegard/skills"
mkdir -p work

python3 -c "import numpy, PIL; print('ok')" && (command -v ffmpeg >/dev/null && echo "ffmpeg ok" || python3 -c "import av; print('av ok')")
```

#### Step 2: Copy the template
```sh
cp "$HG/hildegard-motion/templates/kinetic.json" work/bike-explainer.json
# Edit work/bike-explainer.json with the 6 scenes, on-screen words, and timings above.
```

#### Step 3: Generate the narration (one file per beat)
Write each beat's narration line into `work/beat1.txt` through `work/beat6.txt`, then run:
```sh
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat1.txt --out work/vo1.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat2.txt --out work/vo2.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat3.txt --out work/vo3.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat4.txt --out work/vo4.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat5.txt --out work/vo5.wav
node "$HG/hildegard-sound/scripts/voice.mjs" --file work/beat6.txt --out work/vo6.wav
```

#### Step 4: Fetch the CC0 sound effects
```sh
export FREESOUND_API_KEY="your-free-key-here"

node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle chain whir" --seconds 2 --out work/fx1.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "soft mechanical click" --seconds 1 --out work/fx2.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle tire rolling pavement" --seconds 2 --out work/fx3.wav
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle bell ding" --seconds 1 --out work/fx4.wav
```

#### Step 5: Check and render the video
Run `--check` until it prints `result: clean`, then render and inspect the 8-frame contact sheet (`work/bike-sheet.jpg`):
```sh
python3 "$HG/hildegard-motion/scripts/motion.py" work/bike-explainer.json --check
python3 "$HG/hildegard-motion/scripts/motion.py" work/bike-explainer.json work/bike-silent.mp4 --preview work/bike-sheet.jpg
```

#### Step 6: Mix the narration and sound effects onto the finished video
This places each voice line at its beat start (+200 ms padding), drops sound effects by `-10dB`, normalizes the mix to `-14 LUFS`, and copies the video stream without re-encoding:
```sh
ffmpeg -i work/bike-silent.mp4 \
  -i work/vo1.wav -i work/vo2.wav -i work/vo3.wav -i work/vo4.wav -i work/vo5.wav -i work/vo6.wav \
  -i work/fx1.wav -i work/fx2.wav -i work/fx3.wav -i work/fx4.wav \
  -filter_complex "\
[1:a]adelay=200:all=1[v1];\
[2:a]adelay=5200:all=1[v2];\
[3:a]adelay=10200:all=1[v3];\
[4:a]adelay=15200:all=1[v4];\
[5:a]adelay=20200:all=1[v5];\
[6:a]adelay=25200:all=1[v6];\
[7:a]adelay=500:all=1,volume=-10dB[f1];\
[8:a]adelay=10500:all=1,volume=-10dB[f2];\
[9:a]adelay=21000:all=1,volume=-10dB[f3];\
[10:a]adelay=28000:all=1,volume=-10dB[f4];\
[v1][v2][v3][v4][v5][v6][f1][f2][f3][f4]amix=inputs=10:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,apad[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest work/bike-explainer.mp4
```

*(Alternatively, you can list the WAV files directly in the spec's `"audio"` array with `"start"` times and `"volume_db": -10` for effects, and `motion.py` will mix and normalize them to `-14 LUFS` during Step 5.)*
