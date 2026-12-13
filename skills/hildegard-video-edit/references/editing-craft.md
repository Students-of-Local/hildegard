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

## 3. Triptychs, zooms, and end-cards with `stage_demo.py`

Use `scripts/stage_demo.py` to assemble multi-shot demos and rhythmic edits from one JSON timeline:
- **Smoothstep camera zooms (`"zoom"`):** Zoom into the exact UI region before the click (`1.4x` to `1.8x`), finish the ease before the result appears, and hold completely still while the viewer reads the settled answer (so `scripts/check_demo.py` confirms zero drift).
- **Split-screen triptychs (`"kind": "triptych"`):** Stack 2 or 3 vertical/portrait clips cleanly side-by-side inside a 16:9 frame with crisp dark gutters (`"gap": 12`) to open with visual energy or compare before/after states.
- **Minimal end-card (`"kind": "card"`):** Deep slate or brand backdrop above black-frame threshold (`#1b2432` or `#16324f`, never near-black `#090b10` that trips `check_video.py`), crisp product name, and at most one monospace install line or URL held steady for 1.5 to 2.5 s.

Verify every final edit with `scripts/check_video.py`, `scripts/check_sync.py`, and (for software demos) `scripts/check_demo.py`, then inspect the generated contact sheet before delivering.
