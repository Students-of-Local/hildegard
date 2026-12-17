# Cinematic Investigative Documentary Craft (Studio Production Bar)

Production blueprint for high-retention, cinema-grade narrated documentaries, visual essays, and launch films. Every technique below works with Hildegard's local tools (Blender/Baku 3D dioramas, deterministic HTML/Canvas/SVG motion plates, FFmpeg, and 4-layer mastered audio) from `DeepSeek-V4.1-Flash-1214` through frontier models.

## 1. Frame, aspect ratio, and color language

- **2:1 Univisium cinema framing (`1920x960` or `3840x1920`):** Prefer 2:1 Univisium for investigative documentaries and long-form stories (or 16:9 `1920x1080` when strict broadcast/embed fit is requested; 9:16 `1080x1920` for vertical Plutarch shorts). 2:1 gives wide architectural breathing room for 3D environments and side-by-side archival evidence.
- **Controlled cinema palette:** Anchor every chapter to one atmospheric dark-mid shadow base (deep slate, archival charcoal, or midnight teal) contrasted with one warm practical light source (tungsten amber, candle gold, parchment cream) plus one disciplined signal accent (crimson or ochre for evidence highlights). Avoid saturated neon gradients or flat pure-white backgrounds.
- **Tactile finish:** Apply subtle 2-3% film grain, gentle vignette (`10-15%` corner falloff), and shallow depth-of-field separation between foreground documents/subjects and atmospheric backgrounds.

## 2. Cold-open reversal hook (first 35-60 seconds)

Never open with "In this video, we will talk about..." Open with cinema:
1. **In medias res human frame (0-12 s):** Open on one haunting, concrete scene with specific place/year and emotional stakes. Slow dolly-in, diegetic room ambience, sparse solo pulse or low drone.
2. **Establish stature (12-25 s):** Build why the subject, institution, or claim seemed unquestionable (fast 2-4 s visual proofs: archival plates, maps, monuments, math/diagrams).
3. **The silence drop & reversal (25-32 s):** Cut the music bed completely for **0.4 to 0.9 seconds** right before the pivot line ("Or it was. [pause] Until now."). Hit a subtle low sub-bass bloom or sharp foley cue on the reveal word.
4. **The investigation & primary voice (32-50 s):** Introduce the modern discovery with a primary-source document zoom or real interview voice clip, then land 2 to 3 escalating mystery questions before cutting cleanly to Chapter 1's date-and-place title stamp (`City, Country, Year`).

## 3. Three interlocking visual layers (never static slides)

Rotate purposefully across three visual modes so the frame evolves every **3 to 6 seconds**:
1. **Atmospheric 3D dioramas (Blender / Baku):** Stylized realistic or moody low-poly environments (rooms, streets, laboratories, archives, hardware benches) lit by volumetric shafts, practical lamps, and subtle slow camera drift (`1-3%` push/orbit per shot). Render at 24 fps with physical contact shadows; never use flat default ambient light.
2. **2.5D living archival documents & equations:** Tilt verified letters, papers, schematics, maps, or mathematical derivations slightly in 3D perspective (`3-8 deg`) with real paper texture and warm rim light. Animate a soft luminous highlight sweep across the exact sentence as the narrator reads it, paired with subtle underline draws and camera rack-focus from headline to signature.
3. **Clean kinetic diagrams, maps, and forensic network trails:** When explaining a mechanism, timeline, geographic trail, or money/conspiracy network, switch to high-contrast dark-ground schematic motion (clear visual hierarchy, animated spline/route reveals connecting verified nodes/cities/entities one beat at a time, subtle camera flythroughs across linked nodes, zero cluttered walls of text).

## 4. Four-layer cinema audio mix (measured, never guessed)

1. **Layer 1 - Intimate narration + primary voices:** Natural, unhurried pacing (~2.3-2.6 words/s) with deliberate pauses on twists. Clean room-tone bridge across every cut so edits never click or drop to digital zero. Target `-14` to `-16 LUFS` integrated, true peak `<= -1.0 dBTP`.
2. **Layer 2 - Dynamic tension score:** Sidechain-ducked cleanly under narration (`-18` to `-24 dB` relative to voice), rising smoothly at chapter transitions, and **dropping to total silence** on major reversals before re-entering with a fresh motif.
3. **Layer 3 - Diegetic world ambience:** Continuous subtle beds matching the scene on screen (quiet rain, archive room air, distant hall reverb, workshop hum) crossfaded across scene transitions (`L-cuts` and `J-cuts`: bring the next scene's ambience or voice in 0.5-1.5 s before the visual cut).
4. **Layer 4 - Synced micro-foley & transitions:** Paper rustle on letter reveals, soft pen/highlight sweep on quote callouts, subtle clock tick on tension counts, low sub-impact on chapter stamps. Keep SFX tasteful (`-12` to `-20 dB` under voice peak) so they feel physical, never gimmicky.

## 5. Pre-delivery cinema verification gate

Before handing over any rendered film or documentary:
- Inspect a multi-frame contact sheet covering the opening hook, every chapter title, archival callout, 3D diorama, and final hold (verify readable contrast, zero clipping/cutoff text, zero black frames).
- Verify audio loudness (`-14` to `-16 LUFS`), true peak (`<= -1.0 dBTP`), zero dead-air gaps outside intentional `< 1.0 s` dramatic pauses, and frame-accurate cut sync (`check_sync.py`, `review_media.py --strict`).
- Confirm every date, quote, name, and archival image attribution traces to an opened primary source (researched via `lss` or verified public archives).

## 6. Broadcast color spaces, HDR mastering, and delivery standards

- **SDR vs HDR container discipline:**
  - *1080p SDR:* Conform and tag in `ITU-R BT.709-6` (D65 white, studio display reference `ITU-R BT.1886` EOTF). Never pass BT.709 SDR footage through Rec.2020 or PQ transforms without explicit color-space conversion.
  - *UHD / HDR:* Conform 10- or 12-bit masters in `ITU-R BT.2020` primaries (`D65` white) under `ITU-R BT.2100` (`PQ` EOTF for streaming HDR, `HLG` for broadcast TV compatibility). Never apply an SDR/sRGB transfer curve to PQ or HLG code values, and watch saturated graphics when converting between sRGB and Rec.2020.
- **Broadcast loudness & master delivery:** Verify integrated loudness and true peak against the target standard: `EBU R 128 v5.0` (`-23 LUFS` broadcast / `-14` to `-16 LUFS` web, `<= -1.0 dBTP`) or `ATSC A/85` (US television, `-24 LKFS`, `<= -2.0 dBTP`). For multi-territory studio mastering, follow `SMPTE ST 2067-21` (IMF Application #2E).
- **Rights hygiene for archival media:** Distinguish `reusable_asset` (`CC0-1.0`, `PD-USGov`, verified `PD-pre1931`) from `study_benchmark` (`In Copyright`, `CC BY-NC/ND`, or unclear rights: analyze and cite only, never redistribute). Note that public-domain silent/vintage films can still carry separately copyrighted restored scores or voice tracks.
