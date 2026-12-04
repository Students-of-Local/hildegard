# Explainer plan: why a bicycle stays upright (30 s, 1920×1080, 30 fps)

I haven't opened the skill's `references/spec.md` or run any commands, so the spec field names below are not confirmed. Check them with `--check` before rendering.

## 1. Beats and on-screen words

Visuals: a dark background (`#14161a`), off-white text (`#f4efe6`), and one orange accent (`#e8833a`) for the wheel and the steering line. Use Inter, and start from `templates/kinetic.json`. Draw a simple side view of a bike with lines, circles and a polygon for the tilted fork.

| # | Time | On-screen words | Visual |
|---|---|---|---|
| 1 | 0.0–5.5 s | Why doesn't a bike fall over? | Bike drawn in outline, tilting |
| 2 | 5.5–10.5 s | The front wheel steers itself. | Steering axis drawn, tire trailing behind it |
| 3 | 10.5–16.5 s | Lean left. Wheel turns left. | Bike leans, front wheel swings into the lean |
| 4 | 16.5–21.5 s | Steering under the lean rolls it upright. | Wheel moves under the center of mass, bike rises |
| 5 | 21.5–26.5 s | Spinning wheels help a little. | Small spinning-wheel accent, then fades |
| 6 | 26.5–30.0 s | Keep rolling. It stays up. | Bike upright, final hold from 29.0 s |

The explanation is accurate. Steering geometry (trail) does most of the work, and the spinning wheels' gyroscopic effect is real but small. Beat 5 says so.

## 2. Narration script

Each line is placed at its beat's start time. Total speech is about 61 words, so pace is roughly 2 words per second.

| File | Starts | Line |
|---|---|---|
| `01.wav` | 0.4 s | "Stop pedaling, and a bike tips. Keep rolling, and it stays up. Why?" |
| `02.wav` | 5.9 s | "The steering axis is tilted, so the tire trails behind it like a shopping cart wheel." |
| `03.wav` | 10.9 s | "When the bike leans, the front wheel turns into the lean." |
| `04.wav` | 16.9 s | "Steering under the lean rolls the bike back upright." |
| `05.wav` | 21.9 s | "Spinning wheels help a little. Steering does most of the work." |
| `06.wav` | 26.9 s | "Keep rolling, and it stays up." |

Line 2 is 15 words, which is long for a 4.6 s slot. Shorten it to "The steering axis tilts, so the tire trails behind it." if the length check fails.

## 3. Sound effects

Four effects, placed on the sound's landing frame.

| Effect | Lands at | Level | Meaning |
|---|---|---|---|
| `tick.wav`: soft tick | 0.3 s | −6 dB | Title appears |
| `swoosh.wav`: soft swoosh | 5.5 s | −8 dB | Cut to beat 2 |
| `click.wav`: ratchet click | 11.0 s | −6 dB | Front wheel steers |
| `chime.wav`: soft settle chime | 21.9 s | −6 dB | Bike back upright |

## 4. Free tools

- **Narration:** Piper (`piper-tts` on PyPI, MIT code, runs offline on CPU). Voice models are downloaded separately, so check each model card for its license before you publish. Kokoro-82M (Apache-2.0) is an alternative if you can run Python ML models.
- **Sound effects:** Freesound.org (filter to CC0), or Sonniss GDC free packs (read their license). For the tick and click you can synthesize with `sox` instead.
- **Rendering and mixing:** ffmpeg (you already need it for the skill).

## 5. Commands

**Install Piper and download a voice** (I have not run this; install it yourself):

```sh
python3 -m pip install piper-tts
python3 -m piper.download_voices en_US-lessac-medium
```

**Render the narration:**

```sh
mkdir -p work/vo work/sfx
echo "Stop pedaling, and a bike tips. Keep rolling, and it stays up. Why?" | piper -m en_US-lessac-medium.onnx --output_file work/vo/01.wav
# repeat for 02 to 06 with the lines above
```

**Check each line fits its slot** (each duration must be less than the gap to the next start):

```sh
for f in work/vo/*.wav; do echo "$f $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")"; done
```

**Synthesize two effects with sox** (optional; use Freesound for the others):

```sh
sox -n work/sfx/tick.wav synth 0.08 sine 2200 gain -10
sox -n work/sfx/click.wav synth 0.03 square 1500 gain -12
```

**Render the silent 30 s video:**

```sh
python3 <skill>/scripts/motion.py work/bike.json work/bike-silent.mp4 --preview work/bike-sheet.jpg
```

Check that the scene durations add up to 30 s and that the video is 1920×1080.

**Mix narration and effects onto the video.** Input 0 is the video, 1–6 are the narration lines, 7–10 are the effects. `adelay` places each clip at its start in milliseconds. `loudnorm` brings the mix to −14 LUFS with a −2 dBTP peak ceiling:

```sh
ffmpeg -y -i work/bike-silent.mp4 \
 -i work/vo/01.wav -i work/vo/02.wav -i work/vo/03.wav -i work/vo/04.wav -i work/vo/05.wav -i work/vo/06.wav \
 -i work/sfx/tick.wav -i work/sfx/swoosh.wav -i work/sfx/click.wav -i work/sfx/chime.wav \
 -filter_complex "[1:a]adelay=400:all=1[v1];[2:a]adelay=5900:all=1[v2];[3:a]adelay=10900:all=1[v3];[4:a]adelay=16900:all=1[v4];[5:a]adelay=21900:all=1[v5];[6:a]adelay=26900:all=1[v6];[7:a]adelay=300:all=1,volume=0.5[s1];[8:a]adelay=5500:all=1,volume=0.4[s2];[9:a]adelay=11000:all=1,volume=0.5[s3];[10:a]adelay=21900:all=1,volume=0.5[s4];[v1][v2][v3][v4][v5][v6][s1][s2][s3][s4]amix=inputs=10:duration=longest:dropout_transition=0,loudnorm=I=-14:TP=-2:LRA=11[a]" \
 -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -t 30 work/bike.mp4
```

**Check the result:**

```sh
python3 <skill>/scripts/check_sync.py --video work/bike.mp4 --max-freeze 0.5 --post-aac-lufs -14 --post-aac-peak -2.0
```

The final 1 s hold will probably be flagged as a freeze. That is expected, since you chose the hold.

## Caveats

- I did not listen to the audio or view a contact sheet. Piper's voice quality, the sound effect levels, and whether the narration sits well against the visuals all need a listen and a look at `work/bike-sheet.jpg`.
- The `--check` rules may flag some lines, especially line 2 and the on-screen word counts. Fix them in the spec, then render again.
