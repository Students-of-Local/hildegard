# Finding real clips and assets with Local Studio Search (`lss`)

When a film, documentary, or clip-to-message montage needs real archival footage, open-licensed photos, B-roll, or CC0 sound effects, decide per shot whether to **find it with `lss`** or **make it programmatically**.

[Local Studio Search (`lss`)](https://github.com/Students-of-Local/local-studio-search) is a single-binary local search, archive, media, and multimodal triage engine (MIT, zero API keys required).

## 1. Find vs make decision table

| Need | Route |
| --- | --- |
| Historical footage, landscapes, nature B-roll, public-domain paintings, architectural photography | **Find via `lss`**: `lss search "<subject>" --sources assets\|broll\|images --json` |
| Ambient beds, room tone, CC0 field recordings & foley | **Find via `lss`**: `lss search "<sound>" --sources sfx --json` |
| Matching a still, quote, or beat to a local footage library | **Search locally via `lss`**: `lss media` + `lss decide --file clip.mp4 --noul match="..."` (`d1-Omni-2B`) |
| 3D dioramas, interactive UI motion, kinetic type, shaders, looping Bayer-dither GIFs | **Make programmatically** with **hildegard-motion** or **hildegard-3d** |
| Local narration voiceover | **Generate locally** with **hildegard-sound** (offline Kokoro or self-hosted loopback TTS) |

## 2. Exact `lss` asset commands

```sh
# Open-licensed photos, videos, and audio with license + creator metadata (Wikimedia Commons, Openverse, Internet Archive)
lss search "gothic cathedral sunlit nave" --sources assets --limit 6 --json

# Archival video B-roll and Wikimedia Commons video clips
lss search "apollo launch" --sources broll --limit 6 --json

# Zero-key CC0 / Public Domain audio & SFX
lss search "thunderstorm rain" --sources sfx --limit 6 --json

# Inspect a clip or fetch its transcript before downloading
lss media info "<url>" --json
lss media transcript "<url>" --lang en --json

# Download safely (malware/prompt-injection scanned) and triage with local d1-Omni-2B
lss download "<asset_url>" --out-dir ./assets
lss decide --file ./assets/clip.mp4 --noul fits="Does this clip show calm ocean waves without text overlays?" --json
```

## 3. Clip-to-message montage workflow (`scripts/montage.py`)

For emotional, documentary, inspirational, or scriptural edits ("clips toward a message"):

1. **Lock the message and voice first.** Generate local narration or trim the spoken monologue, then mark every key phrase and musical drop timestamp.
2. **Source or generate one clip per beat.** Use `lss --sources assets|broll|images` (checking `meta.license` and recording every credit in `credits.txt`) or render bespoke 3D/canvas scenes.
3. **Assemble with `scripts/montage.py`.** Map each beat to its clip/still, duration, cinema grade (`cinema`, `moody_doc`, `warm_gold`, `high_contrast_bw`), subtle push-in (`1.06` to `1.12`), synchronized lower-third phrase (never colliding with a face or foreground icon), voiceover, auto-ducked music, and 1-frame-offset impact SFX:
   ```sh
   python3 -B <folder>/scripts/montage.py beats.json final.mp4 --preview montage-sheet.jpg
   python3 -B <folder>/scripts/check_video.py final.mp4 --size 1080x1920 --fps 30 --lufs -14 --cuts 3
   ```
4. **Look at `montage-sheet.jpg`**, confirm license credits in `credits.txt`, and verify the audio mix before delivering.
