# End Grain intro (20 s)

## Script

> This is End Grain.
> Weekly notes from the bench: wood, tools, and the mistakes we keep making.
> Pull up a stool. Let's make some shavings.

Read it slowly, with a clear breath at each full stop. The pauses matter because the music comes back up in them.

## Timeline

| Time (s) | What you hear |
|---|---|
| 0.0 – 3.0 | Music bed only, fading in |
| 3.0 – 5.6 | "This is End Grain." |
| 5.6 – 6.5 | Pause. Music rises back up |
| 6.5 – 11.4 | "Weekly notes from the bench: wood, tools, and the mistakes we keep making." |
| 11.4 – 12.4 | Pause |
| 12.4 – 15.4 | "Pull up a stool. Let's make some shavings." |
| 15.4 – 17.0 | Music bed only |
| 17.0 – 20.0 | Music fades out |

The voice ducks the music by 16 dB while it speaks. Your timings will drift by a few tenths of a second, which is fine. The mix is built from the recording, and the total is fixed at exactly 20 s.

## Tools (all free)

- **ffmpeg** for recording, cleaning and mixing.
- **Music bed:** use a CC0 track from freesound.org or a Creative Commons track from Free Music Archive. Check the license and credit it if it asks. A placeholder pad is generated below.

## Commands

Run these in one folder, in order.

**1. Find your mic and record.**

```bash
arecord -l                       # note the card number if needed
arecord -D default -f S16_LE -r 48000 -c 1 voice_raw.wav   # Ctrl+C when done
```

If `arecord` doesn't see the mic, use PipeWire/Pulse instead: `ffmpeg -f pulse -i default -ac 1 -ar 48000 voice_raw.wav`.

Record the script two or three times and keep the best take.

**2. Trim the leading silence** so the voice starts about 0.1 s before the first word.

```bash
ffmpeg -hide_banner -loglevel error -y -i voice_raw.wav \
  -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1" \
  -ar 48000 voice_trim.wav
```

**3. Clean the voice.** Paste Recipe A from the skill into `clean_voice.sh` unchanged, then run:

```bash
IN=voice_trim.wav OUT=voice.wav TARGET=-16 PEAK=-1.5 bash clean_voice.sh
```

This removes hum, rumble and hiss, and levels the voice to -16 LUFS.

**4. Make the music bed** (placeholder; swap in a real track by saving it as `music.wav`):

```bash
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i "aevalsrc='0.12*(sin(2*PI*110*t)+sin(2*PI*138.59*t)+sin(2*PI*164.81*t))*(0.7+0.3*sin(2*PI*0.5*t))':s=48000:d=30" \
  -ac 2 music.wav
```

**5. Mix the intro.** Paste Recipe B from the skill into `intro_mix.sh` unchanged, then run:

```bash
VOICE=voice.wav MUSIC=music.wav OUT=end_grain_intro.wav \
START=3 FADEIN=3 FADEOUT=3 TAIL=3 TOTAL=20 TARGET=-16 PEAK=-1.5 \
bash intro_mix.sh
```

The script stops with a message if the voice runs past 20 s. If that happens, shorten the read or raise `TOTAL`.

**6. Check the result.**

```bash
ffprobe -v error -show_entries format=duration -of csv=p=0 end_grain_intro.wav   # should print 20.000000
ffmpeg -hide_banner -nostats -i end_grain_intro.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
```

The integrated loudness should be within 1 LU of -16, and the true peak should be -1.5 dBTP or lower. If either is off, run step 6 again after adjusting, and don't ship a miss.

Listen to the whole file once, start to end. Pay attention to the first 3 s (the music should swell, not pop), the pauses (the music should come back cleanly), and the fade-out.

## Notes

- I haven't run these commands on your mic. The recipes are the tested ones from the skill; the only steps you need to adapt are the file names and the recording itself.
- The final file is `end_grain_intro.wav` in the folder where you ran the commands. Export it as MP3 or AAC for upload if your host needs it: `ffmpeg -i end_grain_intro.wav -c:a libmp3lame -q:a 2 end_grain_intro.mp3`.
