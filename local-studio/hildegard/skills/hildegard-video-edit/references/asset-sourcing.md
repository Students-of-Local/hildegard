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

### Minimal `beats.json` schema

```json
{
  "size": "1080x1920",
  "fps": 30,
  "grade": "cinema",
  "caption_position": "lower",
  "foreground": { "path": "icon.png", "scale": 0.45, "y": 0.42 },
  "voice": { "path": "vo.wav", "start": 0.2, "volume_db": 0 },
  "music": { "path": "bed.wav", "volume_db": -14, "fade_in": 0.3, "fade_out": 0.8 },
  "beats": [
    { "path": "clip1.mp4", "in": 1.0, "duration": 1.5, "speed": 0.8, "push": 1.08, "phrase": "Hold the line.", "sfx": "hit.wav", "sfx_db": -6 },
    { "path": "still2.jpg", "duration": 1.25, "grade": "warm_gold", "phrase": "Build what lasts." }
  ]
}
```

`foreground`, `voice`, `music`, `in`, `speed`, `push`, `phrase`, `caption_position`, `sfx`, and `sfx_db` are all optional.

## 4. Public domain, open licenses, and fair use

Track every external asset in `credits.txt` before export so nothing ships with mystery rights:

- **Public domain and CC0 (safest for any commercial or personal edit):** US federal government works (NASA space/Earth photography, NOAA, Library of Congress), expired-copyright archives, and CC0 Wikimedia/Openverse/Freesound assets. Still note source URL and date in `credits.txt`.
- **CC-BY and CC-BY-SA:** Free to remix and publish commercially when you copy the author, title, source URL, and license into credits (and keep CC-BY-SA outputs share-alike). Never use `CC-BY-NC` or `NC` clips in commercial client deliverables.
- **Fair use (commentary, criticism, parody, news, and transformative edits):** If a transformative edit, essay, or satire quotes copyrighted clips or brand UI, keep each excerpt brief and necessary for the point, add clear original commentary/transformation, never mislabel copyrighted material as public domain or CC0, and list fair-use excerpts separately in `credits.txt` so the publisher can review them before posting.
