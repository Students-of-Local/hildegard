# End Grain intro: 20 seconds, free, Linux + FFmpeg

I haven't run these on your files yet, so check the measured numbers at the end.

## Script (24 words, about 10 seconds spoken)

> Welcome to End Grain. Every week we cut, shape and finish wood, and we talk about what the grain tells us. Let's get to work.

Read it at a calm, even pace, with a short pause after "Grain."

## Sound bed and timeline

Make the music and the plane sound yourself or use CC0 sources (see Get the files below).

| Time | What you hear |
|---|---|
| 0.0 to 2.0 s | Music bed alone, fading in |
| 2.0 to 3.5 s | Hand plane pass, under the music |
| 4.0 to 13.6 s | Voice script; music ducks about 20 dB under it |
| 13.6 to 17.0 s | Music comes back up, no voice |
| 17.0 to 20.0 s | Music fades out |

The music must be at least 20 s long. Make it 25 s or more so the fade has room.

## Get the files

1. **Voice:** record it with your USB mic. Find the mic's name first:
   ```sh
   pactl list short sources
   ```
   Put that name in place of `default` in the first command below if `default` is not your USB mic. Record 10 s of room silence before you speak, and keep the mic a hand's width away. Record several takes and keep the best one.
2. **Music:** an instrumental you recorded yourself, or a CC0 track from freesound.org. Check the license before you use it. Avoid commercial songs unless you have a license.
3. **Plane sound:** record your own plane, or search freesound.org for "hand plane" and filter for CC0.

## Build it

Run these in the folder with `music.wav` and `fx.wav`:

```sh
# 1. Record 25 s from the mic (press q to stop early)
ffmpeg -f pulse -i default -ac 1 -ar 48000 -t 25 voice_raw.wav

# 2. Clean the voice: filter hum and hiss, compress, set to -16 LUFS
ffmpeg -i voice_raw.wav -af "highpass=f=80,lowpass=f=12000,afftdn=nf=-25,acompressor=threshold=-20dB:ratio=3:attack=5:release=100,loudnorm=I=-16:TP=-1.5:LRA=7" -ar 48000 voice.wav

# 3. Mix: voice enters at 4 s, plane at 2 s, music ducks under the voice, 20 s cut with a 3 s fade
ffmpeg -i music.wav -i voice.wav -i fx.wav -filter_complex "[1:a]adelay=4000:all=1,apad,asplit[vo][key];[0:a]volume=-6dB[m];[m][key]sidechaincompress=threshold=0.02:ratio=10:attack=20:release=400[duck];[2:a]adelay=2000:all=1[fx];[duck][vo][fx]amix=inputs=3:normalize=0:duration=first,atrim=0:20,afade=t=out:st=17:d=3,loudnorm=I=-16:TP=-1.5:LRA=11[a]" -map "[a]" -ar 48000 intro.wav

# 4. Measure: integrated loudness and true peak
ffmpeg -i intro.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):"

# 5. Export an MP3 for upload
ffmpeg -i intro.wav -c:a libmp3lame -b:a 192k intro.mp3
```

If your voice starts at a different time or the plane should land elsewhere, change the `adelay` values (in milliseconds) and the `st=17` fade start in step 3 to match the timeline.

## Check before you publish

- Integrated loudness should read close to **-16 LUFS** (within 1 LU).
- Peak should be **at or below -1.5 dBFS**.
- The file should be exactly 20.0 s long (`ffprobe -v error -show_entries format=duration -of csv=p=0 intro.wav`).
- Listen to the quietest part (the pause before "Let's") and the loudest word. If the voice is buried under the music, raise the voice level in step 2 and rerun steps 2 to 5.

Your voice is yours, not AI-generated, so no AI label is needed.
