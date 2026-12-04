Here is a production plan for a **30-second, 1920×1080 (30 fps, 900 frames)** code-drawn explainer following the `hildegard-motion` spec rules.

### Visual & Motion Spec Defaults
- **Canvas:** 1920×1080, 30 fps, deterministic `seed: 42`, closed-form `renderAt(t)` (no carried velocity state).
- **Safe margin:** 5% on all sides (96 px left/right, 54 px top/bottom).
- **Palette (3 colors, ≥ 4.5:1 contrast):** Background `#14161A` (deep slate), text `#F4EFE6` (warm off-white), accent `#E89B3C` (amber, used only for the steering axis, trail distance, and lean arrows).
- **Type scale (% of 1080p height):** Headline `9%` (97 px, `Space Grotesk` or `Inter`), label/caption `3.8%` (41 px, `Inter`).
- **Motion:** `rise` (0.6 s, `cubic-bezier(0.16, 1, 0.3, 1)`) for headlines, `fade` (0.5 s) for diagrams, `crossfade` (0.5 s) between scenes. Final **1.5 s static hold** (28.5–30.0 s) with nothing moving.

---

### 1. Beats, Timing, and On-Screen Words

| Beat | Time (Frames @ 30 fps) | On-Screen Words | Visual Action | Read Time Check |
| :--- | :--- | :--- | :--- | :--- |
| **1. Hook** | `0.0–5.0 s` (0–150) | **Why does a moving bike stay up?** *(7 words)* | Minimal line-art bicycle rolls in from left; wheels spin. | 4.4 s on screen (≥ 3.0 s floor) |
| **2. Myth** | `5.0–10.0 s` (150–300) | **Not just spinning wheels.** *(4 words)* | Front wheel highlights with a gyro-spin arrow, then dims out. | 4.4 s on screen (≥ 2.0 s floor) |
| **3. Core Idea** | `10.0–16.0 s` (300–480) | **It steers into every fall.** *(5 words)* | Top-down/front-angle diagram: bike leans left, front wheel automatically turns left. | 5.4 s on screen (≥ 2.0 s floor) |
| **4. Geometry** | `16.0–22.5 s` (480–675) | **Fork geometry pulls the wheel.** *(5 words)*<br>Label: `Trail` | Side close-up of angled head tube; amber line shows contact patch trailing behind steering axis (caster effect). | 5.9 s on screen (≥ 2.0 s floor) |
| **5. Recovery** | `22.5–27.0 s` (675–810) | **Speed slides the wheels underneath.** *(5 words)* | Curved path shows wheels sweeping back under the center-of-mass dot, straightening the frame. | 3.9 s on screen (≥ 2.0 s floor) |
| **6. Takeaway** | `27.0–30.0 s` (810–900) | **Balance is constant steering.** *(4 words)* | Bike locks upright; clean centered title. **Static hold 28.5–30.0 s (1.5 s).** | 2.4 s on screen (≥ 2.0 s floor) |

---

### 2. Narration Script (Timed to Beats)

~72 words total (~145 WPM), leaving ~0.4 s of breathing room at scene changes and silence during the final hold:

- **0.3–4.6 s (Beat 1):** *"A parked bicycle falls right over. So why does it stay upright the moment you start moving?"*
- **5.3–9.6 s (Beat 2):** *"Spinning wheels help a little, but gyroscopes aren't the main reason."*
- **10.3–15.6 s (Beat 3):** *"A moving bike stays up because it automatically steers into the direction it starts to fall."*
- **16.3–22.1 s (Beat 4):** *"Its angled fork places the tire's contact patch behind the steering axis—just like a shopping cart caster."*
- **22.8–26.6 s (Beat 5):** *"When the bike leans, that geometry turns the wheel, and forward speed slides it back underneath you."*
- **27.2–28.6 s (Beat 6):** *"Balance isn't stillness—it's constant steering."*
- **28.6–30.0 s:** *(Silence for the final visual hold.)*

---

### 3. Sound Effects & Exact Landing Times

Per the motion-sync rule (`audio_frame = visual_frame + 1`), each sound lands **1 frame (+33 ms at 30 fps)** after its visual cue:

| # | Sound Effect | Visual Cue | Audio Landing Time | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Freewheel click-tick** | `0.50 s` (frame 15) — bike begins rolling | **`0.533 s`** (frame 16, `533 ms`) | Grounds the motion immediately |
| 2 | **Soft filtered whoosh** | `5.00 s` (frame 150) — transition to Beat 2 | **`5.033 s`** (frame 151, `5033 ms`) | Punctuates the myth-busting turn |
| 3 | **Low pitch-bend hum** | `11.50 s` (frame 345) — bike leans left | **`11.533 s`** (frame 346, `11533 ms`) | Signals gravity / lean |
| 4 | **Crisp geometric snap** | `17.50 s` (frame 525) — amber `Trail` line locks | **`17.533 s`** (frame 526, `17533 ms`) | Highlights the caster geometry |
| 5 | **Warm two-note chime** | `27.60 s` (frame 828) — bike rights itself & title settles | **`27.633 s`** (frame 829, `27633 ms`) | Clean resolution before the 1.5 s hold |

---

### 4. Free Tools for Voice & Sound

- **Narration (Voice):** **[Piper TTS](https://github.com/rhasspy/piper)** — 100% free, MIT-licensed, offline neural TTS that runs fast on CPU. Use a clear English voice model such as `en_US-lessac-medium` or `en_US-ryan-high`. *(Alternative: **Kokoro-82M**, Apache 2.0, also local and free.)*
- **Sound Effects:** **FFmpeg (`-f lavfi`)** — already required to encode your MP4, and can synthesize clean procedural clicks, filtered-noise whooshes, pitch sweeps, and chimes with zero external downloads. *(Optional alternative for recorded foley: **Freesound.org** filtered to **CC0 / Public Domain**.)*

---

### 5. Commands to Generate Narration, Synthesize SFX, and Mix Audio

#### A. Generate the narration with Piper TTS
Save the narration lines to `narration.txt`, then run:

```bash
# Install Piper (one-time)
python3 -m pip install piper-tts

# Download a free voice model (one-time)
python3 -m piper.download_voices en_US-lessac-medium

# Render narration WAV (adjust --length-scale slightly if needed, e.g. 0.95 for faster, 1.05 for slower)
piper --model en_US-lessac-medium.onnx --output_file narration.wav < narration.txt
```

#### B. Synthesize the 5 sound effects with FFmpeg (48 kHz mono WAV)
```bash
# 1. Freewheel click-tick (short high-passed pulse burst)
ffmpeg -y -f lavfi -i "anoisesrc=d=0.06:c=white:a=0.4" \
  -af "highpass=f=2400,afade=t=out:st=0.01:d=0.05" -ar 48000 sfx_click.wav

# 2. Soft filtered whoosh (0.35s pink noise swell)
ffmpeg -y -f lavfi -i "anoisesrc=d=0.35:c=pink:a=0.35" \
  -af "bandpass=f=700:w=500,afade=t=in:st=0:d=0.12,afade=t=out:st=0.18:d=0.17" -ar 48000 sfx_whoosh.wav

# 3. Low lean tone (0.4s soft sine dip)
ffmpeg -y -f lavfi -i "sine=frequency=220:duration=0.4" \
  -af "volume=0.25,afade=t=in:st=0:d=0.05,afade=t=out:st=0.25:d=0.15" -ar 48000 sfx_lean.wav

# 4. Crisp geometric snap (short 1200 Hz ping)
ffmpeg -y -f lavfi -i "sine=frequency=1200:duration=0.08" \
  -af "volume=0.3,afade=t=out:st=0.01:d=0.07" -ar 48000 sfx_snap.wav

# 5. Warm settle chime (440 Hz + 660 Hz fifth, 0.7s decay)
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=0.7" -f lavfi -i "sine=frequency=660:duration=0.7" \
  -filter_complex "[0:a][1:a]amix=inputs=2:normalize=0,volume=0.22,afade=t=in:st=0:d=0.02,afade=t=out:st=0.15:d=0.55" \
  -ar 48000 sfx_chime.wav
```

#### C. Mix narration + timed SFX onto `video.mp4` and loudness-normalize
Delays each SFX to its exact millisecond (`visual_frame + 1`), mixes under the narrator, and normalizes to **-14 LUFS** / **≤ -2.0 dBTP** (with AAC headroom):

```bash
ffmpeg -y \
  -i video.mp4 \
  -i narration.wav \
  -i sfx_click.wav \
  -i sfx_whoosh.wav \
  -i sfx_lean.wav \
  -i sfx_snap.wav \
  -i sfx_chime.wav \
  -filter_complex "\
    [1:a]adelay=300|300,volume=1.0[vo]; \
    [2:a]adelay=533|533,volume=0.5[s1]; \
    [3:a]adelay=5033|5033,volume=0.45[s2]; \
    [4:a]adelay=11533|11533,volume=0.4[s3]; \
    [5:a]adelay=17533|17533,volume=0.5[s4]; \
    [6:a]adelay=27633|27633,volume=0.55[s5]; \
    [vo][s1][s2][s3][s4][s5]amix=inputs=6:duration=longest:normalize=0, \
    apad=whole_dur=30.0,atrim=0:30.0, \
    loudnorm=I=-14:TP=-2.0:LRA=11[aout]" \
  -map 0:v:0 -map "[aout]" \
  -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart \
  bicycle_explainer_final.mp4
```

#### D. Verify before delivery
After rendering, inspect a contact sheet (`--preview`) and run the post-AAC loudness/freeze check:
```bash
python3 scripts/check_sync.py --video bicycle_explainer_final.mp4 --max-freeze 0.5 --post-aac-lufs -14 --post-aac-peak -2.0
```
*(Note: a freeze warning on the intentional 1.5 s final hold is expected.)*
