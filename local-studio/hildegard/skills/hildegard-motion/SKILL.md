---
name: hildegard-motion
description: Use when making animated video drawn in code, such as title cards, promos, explainers, kinetic type, data reveals, slideshows or lower thirds, from a JSON spec, rendered and checked.
---

# Motion: video drawn in code

## In Local Studio

The person's request is at the top of this message and after `</skill>`.

First pick the closest template in `<folder>/templates/` (the table below), copy it into your working folder (`cp <folder>/templates/promo.json promo.json`), change the copy, and run `python3 -B <folder>/scripts/motion.py promo.json --check` until it prints `result: clean`. Where this skill says `<skill>`, that is `<folder>`. If numpy or Pillow is missing, or neither ffmpeg nor PyAV is there, give the person the install line below and install nothing yourself.

`<folder>` is the folder on the "References are relative to" line above. Run its scripts as `python3 -B <folder>/scripts/<name>.py`, and a script of yours that imports from `<folder>/scripts` as `python3 -B yours.py`: `-B` keeps Python from writing into the plugin's folder, which Local Studio hashes: a changed plugin must be allowed again.

This skill makes video from a JSON spec: scenes, layers of text, shapes and photos, and named moves. `scripts/motion.py`
checks the spec, draws every frame (anti-aliased, sRGB) and encodes an MP4. No GPU, no browser, no model. The script
refuses the mistakes weak models make: text off the edge, text too brief to read, low contrast, overlapping words. The
user's request wins over every default here. For footage use **hildegard-video-edit**; for generated shots
**hildegard-film**.

**HG** in a command is the folder that holds the Hildegard skills (this skill's folder sits in it).

You need `python3` (3.10 or later), `numpy`, `Pillow`, and either `ffmpeg` on PATH or PyAV. Check once:

```sh
python3 -c "import numpy, PIL; print('ok')" && (command -v ffmpeg >/dev/null && echo "ffmpeg ok" || python3 -c "import av; print('av ok')")
```

If something is missing, say so and give the install line (`python3 -m pip install "numpy>=1.26" "pillow>=10.1" "av>=12"`;
leave out `"av>=12"` when `ffmpeg` is on PATH); do not install for the user. These are minimums, not pins; the script's
tests pass on Python 3.10 through 3.13. Fonts download once from Google Fonts (pinned, checked, cached) the first time a
template needs them.

## Explain a difficult idea through action

For a mechanism, thought experiment or visual argument, start with
[what the viewer can predict](references/visual-reasoning.md) before choosing a template.
Stage the consequence in the scene. When the timing of a clue matters, use
`scripts/check_reveal.py` on a pair of lossless renders. The guide includes a short worked example.

## Cut to a voice, beat or game event

For custom edits skip the template steps. Mark the stressed syllable or contact frame. Keep a face anchored
through cuts. Fill a word with the action it describes. Reverse colors on the payoff, then hold for reading.
For 3D block the poses first with the Baku guide in **hildegard-3d**.

In `cut.json` give frame, word (or `null` for text-free art), MIDI root and palette reversal. Add a local `"font"` path for custom type.

```json
{"fps":30,"frames":90,"size":[1280,720],"colors":["#121221","#fff6e3","#ff592d"],"cues":[[0,"WAVE",45,false],[36,"FORM",52,false],[54,"PHASE",55,true]]}
```

```sh
python3 -B <folder>/scripts/cues.py cut.json take
ffmpeg -n -framerate 30 -i take/%06d.png -i take/keys.wav -i take/hits.wav -filter_complex 'amix=inputs=2:normalize=0' -pix_fmt yuv420p cut.mp4
python3 -B <folder>/scripts/cues.py cut.json print --poster 84
```

Match framerate to the spec. Cut or replace either stem separately. Inspect frames either side of every accent,
then play at speed and muted. Check flicker and type at thumbnail size and final trim. Vary the contour math.

## Launch spots and comprehension

For a hype video, [cut a 12-second spot](references/hype.md) with `scripts/reel.py`. It pairs an original score
and ink animation with the product in use. Change the type, timing and artwork to suit the brief.

**Temporal contiguity** means presenting corresponding words and pictures together.
[Mayer and Anderson](https://doi.org/10.1037/0022-0663.84.4.444) tested narrated mechanical explanations.
Try placing each label on its change frame, then compare a delayed version. After one viewing ask which action
produced the result. Repeat muted with captions. This is a hypothesis for a promo. The study did not test sales.
For an interactive version provide a stationary equivalent and honor reduced motion.

## Quick path

If you read nothing else, do these steps.

**No shell or tools here** (a chat, or tools turned off)? Then you are writing a plan: give the user the commands
in order, with their file names, and the checks to run after. Never write tool-call markup or claim a result you
did not get.

1. **Write the beats.** One idea per beat, each with a start and end in seconds, adding up to exactly the length asked
   (default: the template's length). On-screen words per beat: 12 at most, held as long as the timing table below
   says. Narration runs about 2.5 words per second, so a 5 s beat holds about 12 spoken words, never more.
2. **Copy the closest template** from the table below into your working folder, for example
   `cp <skill>/templates/promo.json work/promo.json`. Never start from a blank file.
3. **Change only the words, the colors and the timings.** Keep the structure, layer order, fonts, sizes and move names
   unless a rule below says otherwise. Use only facts the user gave.
4. **Add voice and sound if asked**, free: narration with `node "$HG/hildegard-sound/scripts/voice.mjs"`, effects with
   `node "$HG/hildegard-sound/scripts/sfx.mjs"`, placed by second in the spec's `audio` list (see Narration and sound
   below). A plan, or audio onto a finished video, writes out that section's FFmpeg mix in full, one input and
   `adelay` per line or effect.
5. **Check** until it prints `result: clean`: `python3 -B <folder>/scripts/motion.py work/promo.json --check`. Read each
   line and do what its `Fix:` says. Never use `--force` to get past a problem.
6. **Render and look:** `python3 -B <folder>/scripts/motion.py work/promo.json work/promo.mp4 --preview work/promo-sheet.jpg`.
   Open the 8-frame sheet and answer Looking at the sheet below. Fix the spec and render again (`--scale 0.5` for
   drafts).
7. **Deliver** the MP4 first, then one line on what you checked (the `--check` result and the sheet) and what you
   couldn't (you can't hear audio; motion is judged from frames).

Planning only (no render): give the beat table (start, end, on-screen words, narration, sound cue at a second), the
spec changes and the commands in order, and say it is unrendered.

| The request | Template | Length |
|---|---|---|
| a title, an opener, a name and role over a photo | `title-card.json` | 9 s |
| a short ad for an event, product, ministry or app | `promo.json` | 15 s |
| a verse, a quote, a line of poetry, a thought for the day | `quote-card.json` | 10 s |
| numbers that need to be seen: a chart and one takeaway | `data-reveal.json` | 10 s |
| photos with slow moves and captions, a memory reel | `slideshow.json` | 16 s |
| an announcement in big type, a lyric, one phrase per beat | `kinetic.json` | 13 s |
| custom motion, physics, data-driven batches, in Rust | `templates/fframes-title/src/main.rs`, with `references/fframes.md` | any |
| launch film, 60 fps canvas/WebGL/CSS UI motion, mixed-media reel | `scripts/build_launch_reel.mjs` -> `scripts/render_web.mjs`, with `references/launch-film.md`, `references/threejs-webgl.md`, and `references/procedural-engines.md` | any |
| fake-3D voxel sprite-stacking diorama or orbiting turntable (from JSON spec) | `scripts/build_sprite_stack.mjs` -> `scripts/render_web.mjs`, with `references/procedural-engines.md` | 2 to 30 s |
| bioluminescent 3D particle-morphing showcase (from JSON spec) | `scripts/build_particles.mjs` -> `scripts/render_web.mjs`, with `references/threejs-webgl.md` | any |
| editorial data explainer, map/chart animation, documentary vertical reel | `scripts/build_explainer.mjs` -> `scripts/render_web.mjs`, with `references/data-explainers.md` and `references/master-explainer-styles.md` | any |
| 2.5D animated documentary or visual essay compositor (multi-plane parallax over real art-directed plates, rack focus, 3D perspective-tilted relief maps, diagonal split panels, 2.5D archival highlights; zero programmer-art clipart) | `scripts/build_doc_scene.mjs` -> `scripts/render_web.mjs`, gated by `HG/hildegard-film/scripts/check_documentary.py` and `HG/hildegard-film/references/documentary-legends-craft.md` | any |
| animated historical battle or geopolitical map (Kings and Generals, HistoryMarche, Epic History TV, OverSimplified) | `scripts/build_battle_map.mjs` -> `scripts/render_web.mjs`, with `references/master-explainer-styles.md` | any |
| visual math, physics, vector-field, or linear-transform proof (3Blue1Brown, Physics and Animation, Rational Animations) | `scripts/build_math_proof.mjs` -> `scripts/render_web.mjs`, with `references/master-explainer-styles.md` | any |
| Bayer-dithered CRT/kinetic looping GIF (and matching MP4) | `scripts/make_gif.py` | 1 to 6 s |

`templates/README.md` says which words, colors and numbers each one takes. The photos in the slideshow, promo and title
card are `sample:` placeholders drawn in code. **Replace them with the user's photos** (`"file": "photos/one.jpg"`,
relative to the spec), and say so in the delivery if you could not: a video still showing sample landscapes is not
finished.

For physical camera pullbacks, environmental lettering and sound perspective, use the [terrain reveal exercise](references/terrain-reveal.md).

## Strict rules

**Words.** Use only the words the brief gives you. Do not invent names, dates, prices, quotes, statistics or claims. If the
brief lacks a piece a template needs (a date, a place), ask the user, or cut that layer. Numbers in a chart are the user's
numbers, never rounded or made up. Scripture and quotations are word for word from a source you name.

**One idea per scene.** A scene says one thing. Two ideas are two scenes. No scene has more than about 12 words, and
`--check` warns past 3.6 words per second.

**Timing.** How long words must be fully on screen (animation time does not count):

| Words in the scene | At least | Comfortable |
|---|---|---|
| 1 to 3 | 1.5 s | 2.5 s |
| 4 to 6 | 2.0 s | 3.5 s |
| 7 to 10 | 3.0 s | 5.0 s |
| more than 10 | split the scene | |

The hard floor `--check` enforces is 0.25 s per word and never under 1.2 s. A whole video: 15 s for an ad, under 10 s for a
card, never longer than the words need. Hold the final frame 1 s with nothing moving (`--check` warns if you do not).

**Type sizes** are percent of the frame height, so they hold at any resolution:

| Use | `size` |
|---|---|
| a giant word or two (condensed fonts like Bebas Neue) | 16 to 34 |
| a title or headline | 8 to 13 |
| a subhead or a name | 4.5 to 6 |
| a line of body or a caption | 3.4 to 4.2 |
| the smallest anything may be | 3 |

At most three sizes in one scene. A headline is at least twice the size of the line under it. Text stays inside the 5%
safe margin on every side. Left-aligned or centered, never mixed in one scene.

**Color.** Two or three colors per video: a background, a text color, one accent. Text is light on dark or dark on light;
never mid-tone on mid-tone. On a photo, put a dark gradient under the text (the title-card template shows how) or use
`"dim"`. Contrast is checked: 4.5:1 for small text, 3:1 for large.

**Motion.**
- Ease every move. Every preset has a good default easing; do not set `linear` except for typing and counters.
- Nothing moves without a reason: an entrance shows what to read next, a camera move gives a photo life, a transition
  marks a change. Do not add spin, bounce or shake for energy.
- One entrance family per video, two at most (for example `rise` for headlines and `fade` for the line under).
- Entrances take 0.5 to 0.9 s. Stagger words 0.08 to 0.2 s apart. Camera moves are slow: a 10% push-in over 4 s.
- Transitions: `crossfade` (0.6 s) for mood and continuity, `slide` for a sequence of steps, `wipe` and `cut` for energy,
  `dip` for a hard break. Use one or two kinds in a video.
- Everything is on screen long enough to read before the next thing moves.

## Narration and sound

All free. Write the narration per beat, then make one file per beat so a bad line can be redone alone:

```sh
node "$HG/hildegard-sound/scripts/voice.mjs" --file beat1.txt --out vo1.wav    # Kokoro, Apache-2.0, offline
node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "bicycle chain whir" --seconds 2 --out fx1.wav
```

Kokoro needs Node 22 or newer; its first run downloads the model once. Freesound returns CC0 recordings and needs a free
`FREESOUND_API_KEY`; the default `tangoflux` engine is for personal and school work only. Engines, licenses and exit
codes: `HG/hildegard-sound/references/free-voice-and-sfx.md`; premium voices through the listener's own account:
`HG/hildegard-sound/references/puter-voice.html`. Label an AI voice as AI.

Place every file by second in the spec, and the script mixes and normalizes it:

```json
"audio": [
  {"file": "vo1.wav", "start": 0.5},
  {"file": "fx1.wav", "start": 4.0, "volume_db": -8},
  {"file": "music.wav", "start": 0, "volume_db": -14, "fade_in": 1, "fade_out": 2}
]
```

The mix is normalized to -14 LUFS unless `"loudnorm": false`.

**A video rendered elsewhere, or a plan the user runs with FFmpeg alone:** give this tested command, never a script
they don't have. Each narration line and effect starts at its beat's second (`adelay` in ms), effects sit 10 dB under
the voice, the mix is normalized to -14 LUFS, and the picture is copied, not re-encoded:

```sh
ffmpeg -i explainer.mp4 -i vo1.wav -i vo2.wav -i fx1.wav -filter_complex "[1:a]adelay=500:all=1[v1];[2:a]adelay=5500:all=1[v2];[3:a]adelay=4000:all=1,volume=-10dB[f1];[v1][v2][f1]amix=inputs=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,apad[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest out.mp4
```

Add one input and one `adelay` per line or effect, and raise `inputs=`. Tested on a 10 s 1080p clip: -14.0 LUFS, true
peak -1.5 dB, video stream copied. The voice and effect scripts above come with the Hildegard skills
(`git clone https://github.com/Students-of-Local/hildegard`; **HG** is its `skills` folder).

## What --check says, and what to do

| It says | Do this |
|---|---|
| `unknown field "colour"` | spell it as the message suggests; field names are in `references/spec.md` |
| text `runs off the edge` or `sits inside the 5% safe margin` | set `"box"` (the message says what) so it wraps, lower `size`, or move `x` and `y` toward the middle |
| `the word ... is wider than its box` | widen `box`, lower `size`, or use a shorter word |
| `is fully on screen for X s but N words need Y s` | lengthen the scene, or shorten its entrance, or cut words |
| `has contrast X:1 ... needs 4.5:1` | change the text color, add `"backing": {"color": "#00000099"}`, or `"dim": 0.4` on the photo |
| `overlaps ...` | move one with `y`, or show them at different times |
| `is covered by ...` | move the covering layer earlier in `layers` (the last layer is on top) |
| `has animation running until X s but the scene ends` | lengthen the scene or shorten the animation |
| `the camera move shows past the edge of the photo` | lower the camera `amount` |
| `duration says X but the scenes add up to Y` | set `duration` to Y (scene lengths minus transition overlaps) |
| `font "Inter" is missing` | needs the network once; or give a font file in `"fonts"` |

A message that still fails after two fixes: read the layer it names in `references/spec.md`, and change one thing at a time.

## Looking at the sheet

Open the `--preview` sheet and answer each before you deliver:
1. Can I read every line at a glance? Is anything small, faint, cropped or crowded against an edge?
2. Does each frame look intended, or does a layer sit where it should not (a shape over a word, text on a busy part of
   a photo)?
3. Is the first frame good enough to be a thumbnail, and the last frame a clean hold?
4. Do the colors agree, and does the accent appear only where the eye should go?
5. Are the user's real words, names, dates and numbers on screen, spelled right? Compare to the brief letter by letter.

If any answer is no, fix the spec and render again.

## Sync, camera and animation contracts

When a brief asks for camera, zoom, shake, beat-to-frame, timing, framing, seam, animation-principle, logo sting or
review-pass numbers, or you drive procedural animation yourself, follow `references/sync-checks.md` and check with
`python3 -B <folder>/scripts/check_sync.py --camera spec.json` and `python3 -B <folder>/scripts/check_sync.py --video out.mp4`. Compute every
frame as `round(t * fps)` from the brief's own fps.

## Beyond the templates

Everything the script can draw is in `references/spec.md`: text with wrapping, letter spacing, shadow, outline and backing;
rectangles, circles, lines, polygons and paths; photos with cover or contain fit; a bar chart that takes real numbers;
counting numbers; typewriter and word-by-word text; keyframed moves with 21 named easings; crossfade, slide, wipe and dip
transitions; Ken Burns camera moves; SRT or inline captions; music with fades, mixed and normalized to -14 LUFS. A
weak model should add one of these to a template only when the brief needs it, and run `--check` after each change.

## Going further with code

For a strong model: when a request is past what a spec can say (real layout, a chart library, a shader, a physics
sim), write your own renderer and keep the spec path's bars: the 5% safe margin, `max(1.2, 0.25 * words)` seconds of
reading time, 4.5:1 contrast on rendered pixels, no overlap, eased moves, identical frame hashes on a rerun, and an
8-frame sheet you look at. `references/going-further.md` has a Playwright capture loop, a Pillow frame loop, the
ffmpeg line, and how to extend `scripts/motion.py` itself. A hybrid still uses the checker: render what a spec can say
as the base layer, then put your own frames over it with ffmpeg's `overlay`.

## Neon notes

- Make the beat seconds add up to the asked length exactly; list them in a table.
- Count narration words per beat against 2.5 words per second before you hand it over.
- A plan for the user names the free engine and its license (Kokoro, Apache-2.0; Freesound CC0) and gives the FFmpeg
  mix command itself.
- Never invent a statistic, a date or a name for a chart or a caption; leave the layer out instead.

## Fonts and licenses

Fonts are Google Fonts under the SIL Open Font License, pinned to one google/fonts commit and verified by SHA-256 in
`scripts/motion.py` (`python3 -B <folder>/scripts/motion.py --fonts` lists them and what is cached). Nothing is bundled: a font
downloads once into a cache and is never fetched again while the cached file matches its pin. Pinned families: Inter,
Montserrat, Space Grotesk, Playfair Display, Lora, EB Garamond, Bebas Neue, Oswald, DM Serif Display, JetBrains Mono (Latin
text). Any other font is a file the user has the right to use, named in `"fonts"`.
