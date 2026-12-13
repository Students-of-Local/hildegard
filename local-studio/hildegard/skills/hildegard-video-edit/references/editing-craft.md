# Rhythmic editing craft

Good footage feels amateur when the edit drags, cuts late, or uses uniform crossfades. Tight editing turns raw UI recordings, 3D clips, and live camera shots into a launch-grade film.

## 1. Hook, cadence, and contrast

- **Visual hook inside 1.5 seconds:** Never start with a black fade or a static 3-second intro title. Open directly on action, a live UI move, a split-screen triptych, or a bold frame that changes by 1.2 to 1.6 seconds.
- **Cut on motion, never on dead air:** Cut while a hand is moving, a panel is snapping open, or a command just printed output. Trim silent pauses, typing stalls, and idle cursor travel.
- **Vary shot scale on every cut:** Alternate wide context (framed app or workspace) -> tight zoomed detail (the exact button, diff, or waveform) -> reaction/result or full-frame visual beat. Two consecutive shots at the same scale read like a jump cut.
- **Hard cuts win over crossfades:** Straight cuts carry energy and clarity. Use a dissolve only when time passes; never use spins, flashes, or stock wipe transitions.

## 2. Audio-visual lock (J-cuts, L-cuts, and SFX hits)

- **J-cut (audio leads video):** Bring the next shot's voice or sound in 150 to 400 ms before the picture cuts (`"audio_lead": 0.25` in `scripts/stage_demo.py`). The viewer's ear pulls them smoothly across hard cuts.
- **L-cut (audio trails video):** Let a speaker's final syllable or room tone carry 150 to 400 ms into the reaction or UI proof shot (`"audio_trail": 0.25`).
- **SFX 1 frame after impact:** Place UI clicks, whooshes, or slam accents one frame (`1 / fps`, e.g., `+0.033 s` at 30 fps) after the visual snap so the sound feels locked rather than early.
- **Anti-click fades and loudness:** Keep 15 ms audio fades on every edit boundary, duck music 14 to 16 dB under voice, and master to `-14 LUFS` (`-16 LUFS` for speech-only) with true peak under `-1.5 dBTP` (re-check after AAC encode).

### The 4-layer frontier audio stack
Small and fast models routinely deliver videos that feel flat because they ship raw dry TTS over silence or an un-ducked track. Build every serious edit with four deliberate audio layers:
1. **Processed Voice:** Local speech generated with explicit sentence pauses and natural cadence, high-pass filtered at `80 Hz`, lightly presence-lifted (`+2 dB` around `3 kHz`), and gently compressed so every consonant cuts cleanly.
2. **Continuous Room Tone / Atmospheric Bed:** A quiet `-34` to `-40 dB` ambient layer spanning cut boundaries so the track never drops into jarring digital zero silence between lines.
3. **Dynamic Music Bed:** Sidechain-ducked `-14` to `-18 dB` under speech (`attack=20ms`, `release=250ms`) so it steps aside for clarity and breathes up warmly during visual reveals and end-cards.
4. **Risers and 1-Frame-Offset Impact SFX:** Pair major visual reveals or chapter shifts with a subtle `0.5` to `1.0 s` pre-cut riser and a crisp impact/whoosh placed `+1 / fps` after the visual cut.

## 3. Triptychs, zooms, and end-cards with `stage_demo.py`

Use `scripts/stage_demo.py` to assemble multi-shot demos and rhythmic edits from one JSON timeline:
- **Smoothstep camera zooms (`"zoom"`):** Zoom into the exact UI region before the click (`1.4x` to `1.8x`), finish the ease before the result appears, and hold completely still while the viewer reads the settled answer (so `scripts/check_demo.py` confirms zero drift).
- **Split-screen triptychs (`"kind": "triptych"`):** Stack 2 or 3 vertical/portrait clips cleanly side-by-side inside a 16:9 frame with crisp dark gutters (`"gap": 12`) to open with visual energy or compare before/after states.
- **Minimal end-card (`"kind": "card"`):** Deep slate or brand backdrop above black-frame threshold (`#1b2432` or `#16324f`, never near-black `#090b10` that trips `check_video.py`), crisp product name, and at most one monospace install line or URL held steady for 1.5 to 2.5 s.

## 4. Infinite-FFmpeg-Guard (never ship a runaway encode)

Never attach an unbounded synthetic `lavfi` input (`color=`, `anullsrc=`, `sine=`, `anoisesrc=`) to an FFmpeg graph without a hard duration cap; an uncapped white flash or silence stream will keep encoding gigabytes past the end of the film until killed.

- **Always cap synthetic inputs at the source:** Pass `:d=<seconds>` inside `lavfi` (e.g. `color=c=white:s=1920x1080:r=30:d=0.14`) OR `-t <seconds>` immediately before `-i`.
- **Prefer finite in-graph flashes over overlay streams:** In `scripts/montage.py`, set `"flash": true` (or a duration like `"flash": 0.12`) on a beat to apply a strictly bounded `fade=t=in:st=0:d=0.12:color=white` directly on the finite beat stream with zero extra `lavfi` source.
- **Always bound the final mux:** Pass `-t <total_seconds>` (or `-shortest` when every finite stream matches) on the final output encode so a stray filter cannot overrun the runtime.

Verify every final edit with `scripts/check_video.py`, `scripts/check_sync.py`, and (for software demos) `scripts/check_demo.py`, then inspect the generated contact sheet before delivering.
