---
name: hildegard-film
description: Use when planning or making a faceless YouTube essay, a narrated explainer, an interview documentary, generated video, an ad, reel, short film, scene, shot list, storyboard or video-model prompts.
---

# Film

## In Local Studio

The person's request is at the top of this message and after `</skill>`.

First pick the route below for a plan or a finished film.

`<folder>` is the folder on the "References are relative to" line above. Run its scripts as `python3 -B <folder>/scripts/<name>.py`, and a script of yours that imports from `<folder>/scripts` as `python3 -B yours.py`: `-B` keeps Python from writing into the plugin's folder, which Local Studio hashes: a changed plugin must be allowed again.

For a plan only, stop after planning on either route. Plan from the supplied material without a checkout.
For an interview documentary plan, return the story,
the event timeline, proposed quotes with source credits, and gaps to verify. Mark unverified quotes
as candidates. Stop before downloading, recording, generating footage or rendering.

For a faceless documentary, narrated essay or visual history, start with
[narrated films](references/narrated-films.md). Use the interview kit only for the recorded
material that needs it. Keep a plan-only request at the planning stage.

For generated footage, follow the Quick path. Review each clip before generating the next.
For documentary production only, use the documentary kit below.

To produce a film from real recordings, start with the [documentary kit](https://github.com/Students-of-Local/hildegard/tree/main/tools/documentary/plutarch).
It needs a Hildegard checkout with its fonts. From the project folder run
`python3 -B /absolute/path/to/hildegard/tools/documentary/plutarch/scripts/next.py`.
Follow one step at a time. Stop on missing dependencies. Use original recordings and sourced facts.
Keep the supplied performance, language, approved pronunciations and locked timings.
Use a stock narrator only if narration is wanted, no compatible take exists and the brief permits it.
If a tool cannot retain the performance, keep the original track and use a compatible workflow.
Only hand over the MP4 after the final check passes. Report any visual or listening checks you could not do.

You direct; the user's video model renders. That is whatever they already use (a hosted tool such as Veo, Kling, Runway
or Sora) or an open model on their own GPU through ComfyUI (LTX-2, Wan 2.2). This skill turns a request into a shot
list someone can render, prompts the model can follow, and checks on every clip. The user's request wins over every
default here. For footage they already have, use **hildegard-video-edit**; for titles and graphics drawn in code,
**hildegard-motion**.

**HG** in a command is the folder that holds the Hildegard skills (this skill's folder sits in it).

## Quick path

For cinema-grade documentaries, animated visual essays, and studio short films (real visual medium mandate with zero programmer-art clipart, multi-plane 2.5D parallax over art-directed plates, 3D perspective-tilted relief maps, diagonal split panels, 2.5D archival highlights, silence-drop pacing, and 4-layer audio), read `references/documentary-legends-craft.md` and `references/cinematic-documentary-craft.md`. Composite real art plates with `HG/hildegard-motion/scripts/build_doc_scene.mjs` and `HG/hildegard-motion/scripts/render_web.mjs`, and gate both storyboard and rendered MP4 with `python3 -B <skill>/scripts/check_documentary.py --spec doc.json --video doc.mp4`.

If you read nothing else, do these steps.

1. **Facts first.** List every fact the brief gives: names, what happens, numbers, places, lines to be spoken. Voice-over
   and on-screen text use only these, in the person's own words. "About three cars a day" stays "about three cars a
   day"; never turn an estimate into a promise or add a claim.
2. **Set the limits once, then obey them.** The total length, the aspect (16:9, 9:16, 1:1) and the longest clip the
   model makes in one generation (LTX-2 about 10 s, Wan 2.2 about 5 s; check the user's tool). A longer shot is two
   generations joined on a cut or a match. Add the shot lengths and check they sum to the total.
3. **One shot, one idea.** For each shot: what we see, the camera (lens, height, move), the light, the length in seconds,
   and the prompt: one concrete paragraph of subject, action, place, light, camera, then what is heard. No
   "cinematic", "stunning" or "epic".
4. **An arc, not a row of shots.** Open, build, peak, close. Vary the shot size (wide, medium, close), angle and move
   from shot to shot; a reveal runs longer, a beat shorter. Every shot changes something. The last shot moves or lands.
5. **Continuity.** Write one continuity block (each person's age, build, face, hair and clothes; the place; the time of
   day) and paste it word for word into every prompt where it applies.
6. **Edit and sound.** Cuts in order with their reason (on action, on a look), the music's shape against the cuts, the
   voice-over timed to shots, and the ambience under each place.
7. **Check before you hand it over.** Every spoken line and on-screen fact is in the facts list, every shot is within
   the model's limit, the lengths add up, and nothing contradicts your own plan. Clips that come back get the checks in
   Review every clip.

A plan is the deliverable when nothing can render here: the facts list, the shot list with a prompt for each shot, the
cut and the sound plan, and what to set in the tool (aspect, length, seed).

## Make the promise visible

For a short film, track the brief through each recut. Keep the approved look, takes, sound, source credits
and every requested version. Verify that the opening works with the title removed. Compare a held frame
to a move that begins on a cue and settles before the detail needs reading. Preserve quiet when it carries
the scene. At each rate, show the population, denominator, units and scope together. Keep hypotheses
labeled. A later explanation cannot repair a misleading first impression. Verify facts against their sources
and inspect both the full frame and the destination crop on a phone. Leave unseen checks open.

For a hype video, name the audience, desired feeling, platform and next action. Open at the point of change.
Build anticipation with a sound or incomplete shape, escalate one beat at a time, then show the real action and
its result. End on the benefit, terms and one legible invitation. In **hildegard-motion**, use the launch example
to rehearse the timing with authorized captures. Avoid invented features, urgency or endorsements.

[Simons and Chabris](https://doi.org/10.1068/p281059) found that observers concentrating on a counting task
could miss a conspicuous event. Test the implication for this cut. Remove a competing flourish during the proof.
Show the two silent cuts once each to different viewers. Ask what changed and what they can do next. Record
missed details per version. Without viewers, report only what the encoded frames show.

## The shot list

One line per shot, then its prompt:

```
1. WIDE, static, 28mm f/8. The empty bakery before dawn; one light on behind the counter. (4 s)
2. MEDIUM, slow push-in, 50mm f/2. Mara ties her apron and looks at the clock. (4 s)
3. CLOSE, static, 85mm f/1.8. Her floury hands press dough on the dark wood counter. (3 s)
```

- Each shot has one action and a reason to exist. Vary size between consecutive shots.
- Replace vague adjectives with numbers: lens and aperture (`35mm f/2.8`), color temperature (`3200 K` key, `7500 K`
  rim), and the subject's width in frame (at least 170 px at 1080p in main shots, 95 px in wide group shots).
- Keep the light, palette and era the same across a scene unless the story changes them.
- Length: as short as the idea allows. Three good shots beat ten average ones.

For more than one shot, show the user the shot list before anything renders, unless they said to go ahead.

## Prompts

Write each prompt as one paragraph in plain sentences, in this order: subject (with the continuity block), the one
action, the place, the light, the camera and its move, then the sound ("rain on a tin roof, a kettle starting to
whistle"). Check it against `references/slop.md` here (quality filler, generic light, invented text on signs) and fix
what it finds. Put the aspect and length in the tool's own settings as well as the prompt.

**People seen twice.** Make one reference still of each person first (the **hildegard-art** skill), get the user's yes
on it, then use it as the start frame for image-to-video and repeat the continuity block word for word. Only invented
people: a real person's likeness needs their own consent.

**Continuous shots.** When two shots are continuous in time, take the last frame of the first clip
(`ffmpeg -sseof -0.1 -i shot1.mp4 -frames:v 1 last.png`) as the start frame of the next.

## Review every clip

Look at every clip before you use it, and never describe a clip you haven't checked.
Run the checks from your working folder, where spec.json and the sheet go; `<skill>` is this skill's folder (install the packages once with `python3 -m pip install pillow numpy av`; without them,
`ffprobe` still gives length and size, and you look at frames yourself):

```sh
echo '{"path": "film.mp4", "sheet": "sheet.jpg", "final": true, "film": true, "audio": true}' > spec.json
python3 -B <folder>/scripts/review_media.py spec.json
```

It prints each check (exposure, frozen frames, flicker, color, black frames, sound) as pass, warn or fail, and writes a
sheet of nine frames. `python3 -B <folder>/scripts/contact_sheet.py sheet.png --video film.mp4 --every 2` makes a denser,
time-labeled sheet. Look at the sheet: hands, faces, text, continuity against the block. For the finished film, check
freezes and loudness after the AAC encode (it raises true peak):

```sh
python3 -B <folder>/scripts/check_sync.py --video film.mp4 --max-freeze 0.5 --post-aac-lufs -14 --post-aac-peak -2.0
```

Two takes per shot, then think. A failing clip: change one thing and render that shot again, three rounds at most,
then report what still fails.

| Problem | Change |
| --- | --- |
| Hands or faces break | Less motion; a simpler action; frame tighter or wider; another seed |
| Flicker or morphing | Another seed; a shorter clip; less motion; a start frame |
| Looks generic | Add one specific detail to the prompt |
| Oversaturated | Remove quality words; name a muted palette; grade later |
| Continuity breaks | Paste the continuity block word for word; the same start frame or reference still |
| Text on a sign is garbled | Ask for no text in the prompt and add titles in the edit |

Keep each final clip's seed and prompt so it can be rendered again.

## Sound

Some video models make sound with the picture (LTX-2 does; Wan 2.2 doesn't). For optional new English narration:
`node "$HG/hildegard-sound/scripts/voice.mjs" --file vo.txt --out vo.wav` (Kokoro, Apache-2.0). Effects:
`node "$HG/hildegard-sound/scripts/sfx.mjs" --engine freesound --prompt "door creaks open" --seconds 3 --out door.wav`
(CC0, free key), or `--engine mmaudio --video clip.mp4` for foley that follows a clip (non-commercial only). Engines and
licenses: `HG/hildegard-sound/references/free-voice-and-sfx.md`. Join the clips, mix the sound under the voice and set
the loudness with **hildegard-video-edit**.

## Code-directed and beat-locked films

When shots are drawn in code (a title, a chart, a lyric, a Rust or HTML renderer), use **hildegard-motion**; fframes, for
custom motion graphics in Rust, is in `HG/hildegard-motion/references/fframes.md`. For scripted 3D shots in Blender
(including an optional warm headless Blender daemon and `ba edit` PNG/WAV conform + BS.1770-4 verify via [Baku](https://anoma.ly/baku/) `ba` when installed), use **hildegard-3d**. When a film or documentary needs real archival footage, open-licensed photos, or CC0 B-roll/audio, search with **LSS** (Local Studio Search) (`lss search "<query>" --sources assets,broll,sfx --json`, `lss decide`) and keep attribution in `credits.txt`; otherwise make shots programmatically.

For narrated work, use the recorded timing and specified cue placement, including simultaneous
picture and sound. Only for beat-locked work, derive the beat grid from `frames_per_beat = fps * 60 / bpm`.
Delay an impact by one frame only if requested. Close frames 0 through N-1 cleanly for a requested loop.
For a camera contract in the motion skill, validate with
`python3 -B <folder>/scripts/check_sync.py --camera spec.json`.

## Neon notes

- Every prompt carries the full continuity block and every hard constraint from the request; the video model sees
  only the prompt.
- Shot lengths are numbers that add up to the total; show the sum.
- No invented lines, names or numbers in voice-over or on-screen text.

## Never

- Never put a real, identifiable person into a shot without their consent; never fake a real event.
- Never describe a clip you haven't reviewed.
- Never queue dozens of takes hoping one works.
