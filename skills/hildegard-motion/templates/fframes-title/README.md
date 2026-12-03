# fframes title card

A 5 second 1080x1920 (portrait, 30 fps) title card in [fframes](https://github.com/dmtrKovalenko/fframes) 1.4.2: a
glow drifts, a ring springs open with a dot orbiting it, the title rises in, an underline grows, the subtitle fades
in, a progress bar fills, and it all fades out. A music bed ducks under a voice line. It renders on the CPU backend,
so it needs no GPU.

| File | What it is |
| --- | --- |
| `Cargo.toml` | fframes 1.4.2 with H.264 (libx264) |
| `src/main.rs` | the video (`Video` trait) and its command line (`fframes::cli`) |
| `media/` | you make it: `bed.wav` and `voice.wav`, read at run time |

## Make it

Run every command from this folder; the video reads `media/` relative to it. `HG` is the Hildegard skills folder.

```sh
cp -r "$HG/hildegard-motion/templates/fframes-title" my-title && cd my-title
mkdir -p media
node "$HG/hildegard-sound/scripts/voice.mjs" --text "Hildegard. Free voice, sound and motion." --out media/voice.wav
ffmpeg -f lavfi -i "sine=frequency=220:duration=5" -f lavfi -i "sine=frequency=277.18:duration=5" \
  -f lavfi -i "sine=frequency=329.63:duration=5" -filter_complex "amix=inputs=3,volume=0.6" -ac 2 -ar 48000 media/bed.wav
cargo run --release -- render                          # writes out.mp4
```

The sine chord is a placeholder bed. Swap in real music (5 s or longer) under the same name, or make an
effect with `hildegard-sound/scripts/sfx.mjs`.

Change the words without editing code:

```sh
cargo run --release -- render --title "Spring Concert" --subtitle "Friday, 7 PM" -o concert.mp4
```

## Check it before you show it

```sh
cargo run --release -- inspect          # missing media or fonts, clipped text, panics
cargo run --release -- strip -n 8       # strip.png: 8 frames in one image
cargo run --release -- frame 1s,end     # frames/1s.png, frames/end.png
cargo run --release -- audio analyze    # loudness: aim for about -14 LUFS, true peak at or under -1 dBTP
ffprobe -v error -show_entries format=duration:stream=codec_type,width,height -of compact out.mp4
```

Measured here: renders in about 6 s on a laptop CPU; `audio analyze` reads -14.4 LUFS and -1.0 dBTP.

## If the build fails

`undefined reference: x264_encoder_open_163` means the prebuilt FFmpeg wants libx264 build 163 and the system
has another (Arch ships 165). See "Pitfalls" in `hildegard-motion/references/fframes.md` for the two fixes.
