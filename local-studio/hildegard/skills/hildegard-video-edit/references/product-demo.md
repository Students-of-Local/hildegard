# Software and tech demos

Show one job from the viewer's side. Write the last frame first. For “trim a recording to twelve seconds,”
the proof is the duration changing from 00:36 to 00:12 and a saved file. A pointer pressing Export proves little.

1. **Stage three to six results.** For each, name the starting state, the action and the visible answer.
   Use supplied footage or, when asked to record, an isolated app fixture with invented data, a fresh browser
   context or a disposable terminal project. Never capture a personal desktop. Keep accounts, paths, history,
   tokens and notifications out of frame. Label a mockup as a simulation. A claim about a real product needs a real run.
2. **Frame the answer.** Start with enough context to locate the control. For detail, cut to a steady crop
   containing both the action and its result. Set terminal width so the command and output fit without wrapping.
   For portrait, restage the window or stack the two crops. Reserve a plain margin for one line of text.
3. **Move with intent.** Let the cursor arrive before the click and park it off the result. Settle any push
   before text changes. Trim waits and repeated typing. Label a sped-up build and give the real elapsed time
   if speed matters. Leave the answer visible long enough to read aloud. End on the saved file or working output.
4. **Check the delivered MP4.** Watch muted at the smallest viewing size. Read each line, compare each claim
   with the actual result and inspect the whole take for private data. For audio, listen through once too.
   Run the skill's `check_video.py` with the brief's numbers and make a full-frame contact sheet.

For an app in a browser, [capture native states and check the encoded holds](ui-edit.md). Use a live recording for continuous action.

## Did the result appear and stay?

Use Python with PyAV, NumPy and Pillow. On a trusted MP4 with one unrotated video track, mark a tight, stationary
box around each answer. Exclude captions, the cursor and unrelated motion. Save one to 24 beats as `beats.json`.

```json
[
  {"before":3.1,"result":4.7,"box":[1057,267,125,48]},
  {"before":6.2,"result":7.8,"box":[98,564,450,59],"line":[152,570,388,48]}
]
```

```sh
python3 -B <folder>/scripts/check_demo.py final.mp4 beats.json proof.png
```

Times are seconds from the first picture. Mark the state just before the action and the settled result, up to
3 seconds apart. Leave 0.8 seconds of decoded pictures after each result before the next beat or end.
Both rectangles use [left, top, width, height] in final frame pixels. Optional `line` encloses one line inside
the box on a solid background, with a blank top row. The checker estimates ink height from the first through last row with pixels
at least 64 levels from the top row’s median on any RGB channel. Aim for at least 3.5% of frame height.

Read each row of the new PNG left to right. A nonzero exit flags bad inputs or a missed threshold.
Over 2% of box pixels must change by 32 levels on any RGB channel. At most a quarter of those pixels may
drift that far from the result in any picture during the hold. These are editing heuristics. A stable error
message can pass. Check the exact words and the action yourself. For scrolling or live output, choose a
stationary result such as the final test count, or inspect the moving passage frame by frame.

## Launch-grade staging and dynamic zoom

Raw full-screen recordings look flat and unreadable at social sizes. Use `scripts/stage_demo.py` to stage recordings onto a clean dark backdrop, ease smoothly (`3u^2 - 2u^3`) into the exact control or diff before the click, hold steady while the result settles, intercut triptych comparisons or reaction shots, and finish on a clean minimal end-card:

```sh
python3 -B <folder>/scripts/stage_demo.py timeline.json final.mp4 --preview sheet.jpg
python3 -B <folder>/scripts/check_video.py final.mp4 --size 1920x1080 --fps 30 --lufs -14
python3 -B <folder>/scripts/check_demo.py final.mp4 beats.json proof.png
```

Finish every zoom move before `result` in `beats.json` so the result box stays stationary during the 0.8 s hold. See `references/editing-craft.md` for J/L-cut overlaps, hook pacing, and SFX hit alignment.

For web previews, tabletop 3D, games, cartoons, spatial sound and presenter cuts, try the [reference studies](reference-studies.md).
