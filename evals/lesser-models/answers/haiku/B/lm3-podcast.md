I can't run anything in this session, so the commands below are a plan. The timings come from reading Recipe C's code, and the loudness and true-peak numbers are unmeasured until you run `measure.py`.

## 1. The script (31 words, about 12.5 s at speaking pace)

> This is End Grain, the weekly woodworking podcast. Every week we cut, shape and finish real wood, with the mistakes left in. Pull up a stool and let's get to work.

Read it aloud once before you record. If your take runs past about 14 seconds, the recipe stops and tells you how many seconds over, so shorten the script then.

## 2. Timeline (20.0 s)

| Time (s) | Music bed | Voice | Sting |
|---|---|---|---|
| 0.00 to 3.80 | Full level, music only | Silent | Silent |
| 3.80 to 3.95 | Ramps down 16 dB before the line | Silent | Silent |
| 3.95 to about 16.5 | Held 16 dB down | "This is End Grain … get to work." | Silent |
| 16.5 to 16.7 | Ramps back up | Ends | Silent |
| 16.7 to 18.4 | Full level | Silent | Silent |
| 18.4 to 19.9 | Full level | Silent | Wood-block knock (1.5 s) |
| 19.1 to 20.0 | Fades out | Silent | Its own fade is 19.5 to 19.9 |

The line starts at 4 s (`FIRST=4`). The sting is placed so it ends 0.1 s before the total. The exact line start and sting start are printed by the script on its `lines start at … sting at … total …` line.

## 3. Build it

**Sources:**
- **Voice:** your own, recorded with the USB mic.
- **Sting:** your own mallet tap on a bench, or a CC0 wood-block knock.
- **Bed:** your own track, a CC0 track, or instrumental music made with **hildegard-music**. Brief it as: instrumental, about 30 s, 84 BPM, soft fingerpicked guitar and brushed snare, sparse, no lead melody.

**Steps:**

1. Record 10 s of room silence, then the line, in one take. Stay silent for the first 10 s, then speak. Stop with `q`.
   ```bash
   ffmpeg -f pulse -i default -ac 1 -ar 48000 voice_raw.wav
   ```
   If the mic isn't the default input, run `pactl list short sources`, pick the USB mic's name, and use `-i <name>` in place of `default`.

2. Clean the voice (Python 3 path; the script lives in the skill's `scripts/` folder):
   ```bash
   python3 scripts/clean_voice.py voice_raw.wav voice.wav --lufs -16 --peak -1.5
   ```

3. Record the sting on your bench, then trim it to 1.5 s:
   ```bash
   ffmpeg -f pulse -i default -ac 1 -ar 48000 knock_raw.wav   # knock once, then q
   ffmpeg -i knock_raw.wav -t 1.5 sting.wav
   ```
   Or, for a CC0 knock: `FREESOUND_API_KEY=... node scripts/sfx.mjs --engine freesound --prompt "wood block knock" --seconds 1.5 --out sting.wav`

4. Save Recipe C from `references/recipes.md` as `process.sh`, changing only the `LINES` line to:
   ```bash
   LINES=(voice.wav)
   ```

5. Mix:
   ```bash
   OUT=end_grain_intro.wav TOTAL=20 FIRST=4 MUSIC=bed.wav STING=sting.wav bash process.sh
   ```
   Note the `lines start at … sting at … total …` line the script prints, and check that the total is 20.

6. Measure:
   ```bash
   python3 scripts/measure.py end_grain_intro.wav --lufs -16 --peak -1.5
   ```

## 4. Check before you publish

- Integrated loudness within 1 LU of -16 LUFS, and true peak at or under -1.5 dBTP.
- Length is 20.0 s.
- No `CLIPPING`.
- If the script fails with "seconds over", shorten the line and rerun.

## 5. What to deliver

- `end_grain_intro.wav`, with the measured loudness and true peak from the last two lines.
- Sources and licences for the bed and sting. The voice and the knock are your own recordings.
- Please listen to the quiet parts (the duck and the gap before the sting) and the loudest moment, since I can't hear the result.
