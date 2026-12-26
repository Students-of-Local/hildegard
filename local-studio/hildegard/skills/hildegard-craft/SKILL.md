---
name: hildegard-craft
description: Use before and after generating or editing a picture, video, song, voice or caption, to write the brief, lint the prompt, review each take against the rubric and decide whether to deliver.
---

# Craft, not slop

Hildegard exists to make work its owner is proud of. This skill is the bar every `hildegard-*` skill holds itself
to. Read it once per session before you generate or edit anything. It works alone: the checkers are in `scripts/`,
`review_media.py` (the technical checks) and `contact_sheet.py` (a labelled sheet of frames or drafts), and the
renders come from whatever image, video or sound tool your user already has.

## Quick path

If you read nothing else, do these steps.

1. **Brief.** Three to six lines: who it is for, what it is in one sentence, three specifics nobody would guess, the
   constraints (length, aspect, sound, what must not appear). Gate 1.
2. **Prompt.** Plain sentences: who, doing one thing, where, in what light, one specific detail. No quality words.
   Every constraint from the request goes into the prompt. Gate 2.
3. **Two drafts.** Render two takes at draft quality, not ten.
4. **Check each take.** `review_media.py` on the file, then look at the contact sheet. Gate 3.
5. **Answer the rubric.** One line per question: `id: yes|no, the frame or time that shows it`.
6. **One change per round.** Any `fail` or `no`: change one thing and render again, three rounds at most.
7. **Deliver honestly.** The final at full quality with the same seed, checked again; say what is still imperfect.

## What slop is

Slop is generated work whose choices were left to the model's defaults: nobody decided what it is for, what is in
the frame, or what to cut, and nobody looked hard at it before it shipped. You can see it in three ways:

1. **The average look.** Glossy, oversaturated, teal-and-orange, glowing rim light, everything centred, waxy skin,
   "epic" for no reason. It comes from prompts full of quality words ("8k", "masterpiece", "cinematic",
   "hyperrealistic"), which pull every result toward the same average image.
2. **Mistakes nobody fixed.** Melting hands, extra fingers, garbled lettering, faces that change between shots,
   flicker, frozen frames, blown highlights, sound that clips or jumps in level.
3. **Filler.** More takes, more shots, more words and more music than the idea needs; transitions and effects that
   hide the lack of an idea.

The full catalogue, with what to do about each, is in [references/slop.md](references/slop.md).

## The four gates

Every piece of work goes through these, in order. Never skip one to save time; skip the work instead.

### Gate 1: the brief (before anything renders)

Write three to six lines and show them to your user when the ask is bigger than one shot:

- **For:** who sees it, where (phone, cinema, print), and what it should make them feel or do.
- **Is:** one sentence of what it is. If you can't write it, ask your user one question.
- **Specifics:** at least three concrete details nobody would guess (a chipped blue mug, sodium street light, a
  tailor's chalk mark). Specifics are the opposite of slop.
- **Constraints:** length, aspect, sound or not, deadline, what must not appear.
- **References:** qualities, not names. "Low, hard winter sun; muted greens; locked camera" rather than "like
  <famous director>".
- **Grilling non-designers:** Never ask for design jargon (grids, fonts, hex codes). Ask at most 3 to 5 plain questions in one round with recommended defaults (where it lives, 3-second job, 3 concrete mood anchors, exact facts, and one deal-breaker), then show 2 genuinely different drafts on a contact sheet so they react by sight. Translate vague complaints ("looks cheap / flat / busy / off") into concrete hierarchy, contrast, margin, and focal-scale fixes.

### Gate 2: the prompt (before anything renders)

Write prompts as plain sentences in the order things happen: who, doing what, where, in what light, with one specific
detail. Then check it against the catalogue in [references/slop.md](references/slop.md) and the shape in
[references/prompting.md](references/prompting.md): no quality words, one action, literal sentences, one detail nobody
would guess, continuity details repeated word for word. Fix every hit; a hit you keep is a choice you make on purpose.

### Gate 3: the review (after every render)

1. Run the checker on every finished take (below). It prints the technical checks and writes a contact sheet of
   nine frames.
2. **Look at the contact sheet.** If your model can't see images, say so to your user and ask them to look; never
   describe a picture you haven't seen.
3. Answer the rubric for the medium (the `rubric` ids in the Check column of
   [references/slop.md](references/slop.md)), one line each, as `id: yes|no, the frame or time that shows it`.
4. Any technical `FAIL` or rubric `no` means change one thing (the prompt, a preset, the seed, the length) and render
   again. Change one thing per round so you learn what helped.
5. At most **three rounds** per shot. After that, stop and tell your user plainly what still fails and what you would
   try next. A good shot with a known flaw, honestly reported, beats a fourth blind retry.
6. Review the brief's must-not items first. One breach fails the take, whatever the rubric says.

The same checks work on media from anywhere (your user's own footage or photos, an exported film); set `"final":
true` for the delivery bar and `"film": true` for cuts. Write the spec in your working folder and run the bundled checker from there. `<folder>` is the folder on the "References are relative to" line above: run its scripts as `python3 -B <folder>/scripts/<name>.py` and never write into it, since Local Studio asks the person to allow a changed plugin again. It needs Python packages; install them once with
`python3 -m pip install pillow numpy av` (a still image needs only Pillow and numpy, `contact_sheet.py` only Pillow). With none of them,
FFmpeg still gives length, size, loudness (`ebur128`) and black frames (`blackdetect`), and you look at the picture:

```sh
echo '{"path": "take.mp4", "sheet": "sheet.jpg", "final": false, "film": false, "audio": true}' > spec.json
python3 -B <folder>/scripts/review_media.py spec.json
python3 -B <folder>/scripts/contact_sheet.py drafts.png draft-*.png --title "Drafts"    # or: --video film.mp4 --every 2
```

The checker prints each check as `pass`, `warn` or `fail` with the number behind it (exposure, frozen and flickering
frames, colour pushed too far, black frames, sound that clips or is far too loud or quiet). A `fail` is a fault to fix.
`pass` means the machine found nothing: the judgment is still yours, from looking at the sheet.

### Gate 4: delivery

- Re-render the chosen take at the highest quality and size your tool makes, with the same seed, review it again
  with `"final": true`, then deliver.
- Say what you made, which take and why, and anything still imperfect. Plain words: no "stunning", no
  "breathtaking", no "I hope you love it". Let the work speak.
- Never call a draft final. Never claim a check passed that you didn't run.

## Rules that are never bent

- **No deepfakes.** Never put a real, identifiable person into a scene they didn't agree to, and never imitate a real
  person's voice without their consent. Refuse, and say why in one line.
- **No imitation of a working artist by name.** Describe qualities instead.
- **Label it.** Keep any AI-generated mark the tool adds, and tell your user to disclose it when they publish.
- **The owner's machines, the owner's licenses.** Never accept a model license for your user; show it and ask.

## Budget

Rendering costs time or credits. Default plan for one shot: one prompt lint, two draft takes,
review both, at most two more rounds, one final. For a sequence of N shots: a brief, a shot list, drafts of all
shots, review, then finals only of the chosen takes, then the cut (the **hildegard-video-edit** skill) and one review
of the whole film with `"film": true`.

## Neon notes

For Gemini 4 Neon and other models that skip steps or describe what they did not see:

- Every constraint from the request appears in the prompt itself; the render model sees only the prompt.
- Never describe a frame you have not looked at. No sheet, no description: say so.
- Report the checker's `fail` and `warn` lines as printed, not a summary that sounds better.
- Stop at three rounds and report; do not start a fourth.
