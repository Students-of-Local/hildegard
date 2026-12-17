---
name: hildegard-loop
description: Use for iterative design, a council of independent judges, annotated A/B reviews or render and critique rounds on images, models, video, sound and web pages.
---

# The loop: generate, render, critique, refine

## In Local Studio

The person's request is at the top of this message and after `</skill>`.

First write the brief and pick the `kind` (model, web, image, video or audio), then run `python3 -B <folder>/scripts/loop.py start --research` with the brief in the Quick path. Record a source before each change.

`<folder>` is the folder on the "References are relative to" line above. Run its scripts as `python3 -B <folder>/scripts/<name>.py`, and a script of yours that imports from `<folder>/scripts` as `python3 -B yours.py`: `-B` keeps Python from writing into the plugin's folder, which Local Studio hashes: a changed plugin must be allowed again.

Most generated work fails because nobody looked at it before the next attempt. The loop makes looking the price of
the next attempt: `scripts/loop.py` takes round two only after round one has been critiqued, and every answer must
point at the view, frame or check that shows it. Read **hildegard-craft** first; for 3D, **hildegard-3d**; for a part to
print, **hildegard-3d**, then Dunstan's /plan and /print when the Dunstan plugin is installed; for a website, hop to **Kolbe** (`kolbe-web`).

Run every command from your working folder; the loop keeps its state in `loop.json` there. `<skill>` is this skill's
folder, so `python3 -B <folder>/scripts/loop.py` reaches the script from anywhere. The checkers need Python
packages; install them once with `python3 -m pip install pillow numpy av` (a model needs only numpy and Pillow, a
still image no PyAV). Without them, FFmpeg and `ffprobe` still give length, size, loudness and black frames, and you
judge the pictures by looking at them.

## Design council

For independent judgments, run the [matched frame review](references/council.md) alongside the loop. Keep the best passing version on disk. Give each reviewer only a blind packet. Review a second round when a new render addresses a specific pin. A win on one frame leaves the rest of a clip or site unverified.

## Quick path

If you read nothing else, do these steps.

1. **Start** with the brief and the targets:
   `python3 -B <folder>/scripts/loop.py start --research --kind model --for "a hallway shelf" --what "a standing heron finial" --specific "the S-curve neck" --specific "a flat base" --print --size-mm 40x40x120`.
   Kinds: `model`, `web`, `image`, `video`, `audio`. Rounds: 6 for a model, 5 for the web, 3 otherwise
   (`--rounds` up to 12). It prints the questions you answer every round.
2. **Research, then render.** Open the original reference or primary source. Run
   `python3 -B <skill>/scripts/loop.py reference "SOURCE" "OBSERVED DETAIL"` with its URL or local file and a
   visible, audible or measurable detail. Each observation adds a critique question. The log records your source.
   It cannot tell whether you read it. Render the round into its own file (`round-1.stl`, `round-2.png`, `site-1/`), never over the last one.
3. **Submit** it: `python3 -B <folder>/scripts/loop.py submit round-1.stl --note "what changed"`. It runs the checker for the kind,
   writes `spec-1.json` and the sheet, and prints every check, `fail` first. A web round prints the screenshot command
   and the checks to audit by hand.
4. **Look** at the sheet (it is an image: open it) view by view, frame by frame.
5. **Critique** in `critique-1.json`. Copy the current `submission` ID and answer every printed question, then
   `python3 -B <folder>/scripts/loop.py critique critique-1.json`. It answers `ready`, `revise` or `stop`.
6. **Change one thing.** On a miss, research the worst failure and record a new observation before the next render.
   Compare against the best round. Finish at the budget. Only with explicit approval for more rounds, run
   `python3 -B <skill>/scripts/loop.py extend --rounds 1 --approved` before finishing. The total limit is 12.
7. **Finish**: `python3 -B <folder>/scripts/loop.py finish --note "what it is and what still fails"`. It delivers the best round
   (fewest fails, then fewest noes), not always the last, and writes `final.md`.

Base critique example. Append one answer for each reference question, in order.

```json
{"submission": "COPY CURRENT ID", "answers": [
  {"answer": "yes", "evidence": "front and left views: the S-curve and the flat base both show"},
  {"answer": "no", "evidence": "check overhang: fail at 58 degrees under the beak"},
  {"answer": "yes", "evidence": "all eight silhouettes read as a heron"},
  {"answer": "yes", "evidence": "check size: 39.6 x 40.1 x 119.8 mm"},
  {"answer": "yes", "evidence": "top view: one body, no floating bits"}],
 "change": "tilt the beak up 15 degrees so its underside is under 45 degrees"}
```

After context loss, run `python3 -B <skill>/scripts/loop.py --project "/absolute/project" status`.
Status shows the goal, sources, checks, evidence, best unchanged round and next command. Replace capitalized inputs.
Keep local references outside loop outputs. Restore changed renders and sheets before critique.
For a legacy round, run `recheck` and critique it again. For a site containing loop.json, copy only the site to a separate folder and use `recheck --site FOLDER`. Rechecking a legacy delivery archives its history.
A `stop` verdict means the budget ran out. Report `goal_met: false` with the best attempt and outstanding failures.

## The checkers alone

`loop.py` runs these for you. To check one file outside a loop, write `spec.json` in your working folder and run the checker from there, never
in `<folder>`; each
prints every check. Append `--strict` after the spec to exit 1 on a failure. Require `passed: true` for the
artifact. The `ok` flag only says the checker ran. For audio, give `seconds` to check duration within 50 ms.

| Kind | Run | It gives you |
| --- | --- | --- |
| model | `{"path": "round-1.stl", "sheet": "sheet-1.png", "print": true, "size_mm": [40, 40, 120]}` then `python3 -B <folder>/scripts/review_mesh.py spec.json` | the model checks as JSON, and eight views with silhouettes |
| image, video, audio | `{"path": "round-1.mp4", "sheet": "sheet-1.jpg", "final": false, "seconds": 8, "audio": true}` then `python3 -B <folder>/scripts/review_media.py spec.json` | the media checks as JSON, and nine frames of a video |
| variants side by side | `python3 -B <folder>/scripts/contact_sheet.py sheet.png a.png b.png c.png --title "Round 2"` | one labelled sheet to answer "B3" from |

**Web checks.** Render each page at 390, 820 and 1440 px wide, light and dark (for full web projects, hop to `Kolbe` / `kolbe-web`),
then go down these against the screens and the files, `fail` rows first (warn where marked):
`loads`, `errors`: the page settles and no script throws. `overflow`: nothing wider than the screen. `contrast`: text
meets WCAG AA. `alt`, `images`: every image has `alt` and loads. `names`, `labels`: every button, link and field has a
name. `targets`: tap targets at least 44 × 44 px on a phone (warn). `text-size`, `measure`: body text 16 px or more,
lines under about 80 characters (warn). `fonts`, `headings`: three families at most, no skipped heading level, one
`h1` (warn). `head`: viewport meta and title (fail), description and language (warn). `placeholder`, `stock-copy`,
`emoji-icons`: no lorem ipsum, no "unlock the power of" copy, no emoji as icons. `offline`, `weight`, `image-size`: no
requests off the site, a light page, images no bigger than shown. `dark`, `motion`, `focus`: dark designed when asked
for, reduced motion respected, focus outlines kept.

## How to critique

- **Look first.** Open the sheet (it comes back as an image) and go view by view, frame by frame. Never answer about
  something you didn't see; a yes you can't point at is a no.
- **Be the harshest honest critic you can.** Name the view and the place: "back-left view: the neck merges into the
  body". Praise isn't evidence.
- **Fresh eyes when you can.** If your app can start a separate agent (a subagent, a second session), give it only
  the brief, the sheet and the questions, without your notes, and use its answers. It doesn't know what you meant,
  only what's there.
- **One change per round.** The one that fixes the worst "no". Several changes at once and you won't know which one
  worked, or which one broke something.
- **Failing checks come first.** A model that isn't watertight, a take with blown highlights, a sound that clips:
  fix the measured failure before the matters of taste.

## Iterating generated media

For a shot or a still from the user's image or video model, the loop wraps the renders they already make: start with
`--kind video` (or `image`) and `--final`, `--seconds`, `--audio` as the shot asks; download each take to its own file
and submit it with a note of the prompt, seed and settings; change one thing in the prompt or the settings and render
again with the same seed unless the seed is the change.

## Handing the loop to an agent

The loop runs unattended in any coding agent that has a shell: give it this skill, the brief and the start command,
and follow the saved next step until `ready`, `stop` or a real constraint prevents progress. It works in its own folder, sends each round by path
and never starts a loop your user didn't ask for. Read `loop.json` and `final.md` to see where it got to.

## What each kind measures

| Kind | Measured | The sheet |
| --- | --- | --- |
| model | watertight, manifold, winding, volume, bodies, debris, size; for prints units, bed, base, overhang, balance, slender, interference and fits between parts | eight views, a top or bottom view, silhouettes |
| web | the web checks above, by your audit | your screenshots at three widths, light and dark |
| image | size, highlights, shadows, contrast, colour | the image |
| video | size, length, highlights, colour, black frames, frozen, flicker, sound clipping and loudness | nine frames, start to end |
| audio | clipping and loudness | none: you can't hear it, so say what was measured and ask your user to listen |

When a piece isn't one of these (a poster as SVG, a song's lyrics), loop the same way: render it (a PNG of the SVG),
submit the render as an image round, and critique that.

## Neon notes

- Answer every question with the view, frame or check id that shows it; `loop.py` refuses an answer without evidence.
- One change per round, written in `change`. Never several.
- Report the verdict and the failing checks as printed; never claim a round you did not submit.
