# Craft, not slop

Hildegard should never produce slop. This page defines it and lists the gates that keep it out. The agent-facing
version is the **hildegard-craft** skill (`skills/hildegard-craft/`), which every other skill builds on.

## What slop is

Slop is generated work whose choices were left to the model's defaults: nobody decided what it is for, what is in the
frame, or what to cut, and nobody looked hard at it before it shipped. You can see it in the result three ways:

1. **The average look:** glossy, oversaturated, centred, glowing, waxy skin, "epic" for no reason.
2. **Mistakes nobody fixed:** melting hands, garbled lettering, flicker, faces that change between shots, frozen
   frames, blown highlights, sound that clips.
3. **Filler:** more takes, shots, words and music than the idea needs.

The full catalogue is `skills/hildegard-craft/references/slop.md`.

## The gates

| Gate | When | What does it | Where |
| --- | --- | --- | --- |
| 1. Brief | Before rendering | The agent writes who it's for, what it is, three specifics, constraints and references (qualities, not names) | hildegard-craft skill |
| 2. Prompt lint | Before rendering | The agent checks its prompt against the rules below | hildegard-craft skill |
| 3. Review | After every render | `python3 tools/review_media.py spec.json`: technical checks and a nine-frame contact sheet; then the rubric | `tools/review_media.py`, hildegard-craft skill |
| 4. Delivery | Before showing anyone | Final-bar checks (`--final`), at most three rounds per shot, honest notes on what still fails | hildegard-craft skill |

### Prompt lint

Fails: quality words ("8k", "masterpiece", "cinematic", "trending on …"), tag salad (comma lists instead of
sentences), fewer than 12 words, stock phrases in words, lyrics and voice ("tapestry", "testament to").
Warns: camera words in the prompt when the camera field sets them, more than 140 words, negations (models draw what
they're told not to), too many beats for one shot, dashes, mood without anything visible, a named living artist.

The words a person will read (a post, an email, a page) have their own lint: see [writing.md](writing.md).

### Technical checks

| Check | Fails when | Warns when |
| --- | --- | --- |
| `size` | Short side under 720 px for a final video (1024 for an image), 320/512 for drafts | |
| `length` | More than 15% off the length asked for | |
| `highlights` | A tenth of frames have a quarter of the picture pure white | |
| `shadows`, `contrast` | | Crushed blacks in a tenth of frames, or almost no tonal range |
| `colour` | Final, and mean saturation over 0.62 or a fifth of pixels over 0.9 | The same, on a draft |
| `black_frames` | Over a tenth of frames black, past the first and last half second | |
| `frozen` | | Over a second without motion in a shot of 3 s or more |
| `flicker` | Frame-to-frame brightness jitter over 0.03 | Over 0.015 |
| `clipping` | Peak over 0 dBFS, or over 0.01% of samples at full scale | |
| `loudness` | Louder than −9 LUFS or quieter than −30 (ITU-R BS.1770, matches FFmpeg's ebur128) | Outside −18 to −12 |

`--film` relaxes flicker at cuts for an edited film.

### The rubric

Yes or no questions about things you can point at, so a small model can answer honestly: intent, subject, a specific
detail, anatomy, text, light, motion, continuity across shots, sound and words. Each "no" comes with what to change.
The agent answers each as `id: yes|no, the frame or time that shows it`, changes one thing per round, and stops after
three rounds with an honest note.

## Skills

The skills, one line each, are in the [README](../README.md#whats-in-it).

## The loop

A piece that needs several tries goes through the loop in the **hildegard-loop** skill: write the brief and its
targets, make a version (a 3D model, a web page, an image, a take or a sound), run its checks, answer every rubric
question with evidence, and change one thing per round. 3D models are measured and drawn by `tools/review_mesh.py`:
watertight, manifold, winding, volume, bodies, debris and size, and for prints units, bed, base, overhang and balance,
on a sheet of eight views, a top or bottom view and silhouettes; for prints it also measures fits between parts and
likeness to a photographed outline. Web pages are audited by `tools/review_web.js`, evaluated in the rendered page at
phone, tablet and desktop width, light and dark. Images, video and sound are checked by `tools/review_media.py`.
