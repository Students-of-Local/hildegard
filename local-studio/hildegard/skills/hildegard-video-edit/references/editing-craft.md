# Shape an edit around the change

Name what the audience should anticipate, what actually happens and what they need time to absorb. Mark the shortest honest proof in the source. Edit a plain version first. Make a rival that changes one thing. Compare the same passage at delivery size, once muted and once with the mix. Keep the clearer result. A still question, an interrupted gesture or an answer shown first can each open a film.

## Protect the brief through a recut

Carry forward the audience, destination, deliverables, reference frames, approved sound and every essential claim. Use supplied answers. Only ask about an unresolved choice that changes the work. Keep a source and a timecode for each claim. At its **first appearance** and every repeat, show the rate alongside who or what was measured, the denominator, units, time window and limits. Keep the hypothesis label visible with a proposed explanation. A total across groups cannot establish one group's result. If a number lacks support, flag it for resolution. Check the picture, captions and spoken wording separately.

Try opening on the instant before an irreversible action, then try its consequence first. Compare the same footage with the titles off. Can someone point to the change and tell what caused it? Show the actual work, preserve enough setup to predict an outcome and let the result settle. In a portrait, stillness may be the point. In an abstract piece, test whether the intended shift in rhythm or light registers. Keep type, color and sound in service of that intention.

## When the cut works but feels flat

Make a second rough cut with a different order and point of view before spending more time on polish. Write down when the audience first sees a consequential choice or change. Screen the stretch before it with the sound off. If those shots only promise what follows, try dropping them. If the delay creates suspense, name the clue a viewer can use to predict the outcome. Test a shortened cut against the original at the same playback speed.

For an explanation, follow one concrete example through the action. In a repair film, the joint slips under load. Let us see the play. Keep the joint in the same place on screen through the intervention, then repeat the load. The click and the moment it holds may tell us more than a third title. In a comparison, identify what stayed fixed, what changed together, how success was judged and what failed. Show the same input in both conditions. Separate one demonstration from the measured population. Distinguish repeats from independent cases and availability from success. Leave causation open when several factors changed.

Give each shot a job. Try a version without the scoreboard, a version without narration and a version that stays close to the work. Keep the explanation viewers lose when a layer goes away. Cut redundant narration or let a breath, room sound or reaction complete the thought. An accessible description may intentionally repeat a visual fact. Keep captions accurate. Inspect entrances and exits while the previous text is still visible. Track the smallest moving detail through the fastest frame and the landing. Preserve its context during a close-up or reestablish it before asking viewers to compare.

For a substantial revision, ask a fresh reviewer to argue for dropping the costliest sequence. Ask what happened, what evidence changed their mind and what they still cannot tell. Record the first time they lost the thread. Change structure, staging or performance at that point and replay with a fresh viewer. A longer cut, another effect or louder mix earns its place only if it improves the intended experience without losing a requested detail.

## Rehearse the move and the read

- **Camera.** Keep a locked take. For a rival, mark the starting composition, the event that draws the eye and the landing. Trace one landmark at entry, fastest travel and settle. On a push, ease out before the crucial detail appears. On a follow, match screen direction and velocity across the cut. Scrub the path in both directions for jumps, drifting horizons, edge collisions and a second correction after landing. Compare at normal speed. Keep the move only if it reveals something.
- **Voice, when wanted.** Preserve approved takes. If casting is open, use permitted free options unless the user requests a paid source. Audition the same short passage with a hard name, a number and a turn of feeling. Compare level-matched, unnamed takes solo and in the phone mix. Listen for stress, breathing, pronunciation and whether the line lands with the picture. Keep a continuous read as the control. For pickups record the surrounding sentence, match distance and room, crossfade in room tone and check the join with eyes closed. Recut around a breath before compressing a performance. If no take holds up, keep an optional track out or flag a required one as unfinished.

## Find the right comparison

Start with supplied references. When public search is allowed, use LSS to find the original creator, production notes or raw footage. Search by mechanism and viewpoint, such as a dolly past a foreground column or a hand rotating a tool. Compare with a different medium, such as an open movie from the Blender Studio film catalog (search its title and “production logs”). Mark the version and timestamps where direction, depth or focus changes. Distinguish what is visible from an inferred technique. Record source and reuse rights. Study the idea, then test it with original material.

## Choose a bridge

- **Movement.** Mark approach, contact, load and release. Match the phase across cameras. Compare the object's displacement on each side of the join. A repeated contact feels like a bounce. A missing one loses weight. A reverse angle may invert screen direction. Show the turn or give the viewer a landmark.
- **Graphic correspondence.** Register the outline, location and scale of one feature. Try carrying its motion into a different material or replacing it in a held composition. A motif can return with a changed meaning. Check the negative space around it. Remove a match if it implies a false association in factual work.
- **Occlusion.** Let a foreground edge reveal a different place. Follow its path across frames and check the matte at partial coverage. Inspect hair, reflections, motion blur and the edges of a narrow crop. In 3D check depth, lens and parallax. A planted foot or pivot must stay fixed in world space under camera movement.
- **Contrast.** Follow a dense passage with a still, uncluttered image. Try a deliberate change of scale, texture, palette or sound density. Leave reading time for actual words. Contrast loses force if every cut gets the same treatment.
- **Continuity.** For conversation or a demonstration, let an expression or result finish. Keep geography, correspondence and causality. With `scripts/stage_demo.py`, hold a zoom still for the result. Try a triptych only if simultaneous views answer a question. Show the consequence before the end card.

## Work on both sides of a seam

Slip the incoming source while keeping the cut fixed, then roll the cut while preserving total duration. Check handles before a dissolve or a retime. Step through speed ramps for skipped contact, doubled edges and optical-flow tearing. Compare the original motion. Convert color and levels into a common working space before matching skin, neutrals and highlights. Verify the delivered transfer and range on the intended display.

For a J-cut, start incoming audio under the outgoing picture. For an L-cut, let the outgoing sound continue after the picture changes. Set the gap by the breath, footfall, reaction or room. Preserve purposeful quiet. Line up the actual transient with its intended event using presentation timestamps. Avoid a universal one-frame delay. Keep voice, effects, room and any requested music on separate stems. Listen before and after processing at equal levels.

## Inspect the export

Run `python3 -B <folder>/scripts/cut_room.py film.mp4 seam.zip 42 81` on a finished local MP4, MOV, M4V, MKV or WebM. Replace the sample marks with zero-based frame indices in the first non-cover video stream. Use a trusted local working directory on a local disk. Give a new, plain ZIP name without a path. Open the archive and inspect the neighboring PNGs and `report.json`. If writing fails, leave any incomplete file untouched and retry with a new name. Verify source hash, index and actual presentation time. Frame numbers distinguish repeated timestamps. Mean absolute RGB change measures decoded pixel differences from the previous frame, on a scale of 0 to 255. A spike followed by a return merits a flash check. A zero may be an intentional hold. Neither tells you what moved. These previews cannot verify HDR grading.

Inspect the entire transition at normal speed and frame by frame. Cover the middle of long blends, first and last frames, captions, sound tails and any hidden geometry revealed by the move. Without playback, return exact unresolved time ranges for review. Recut the source and compare again.

## Can the viewer follow the subject?

Use LSS to find the current placement rules in the destination's own help center. Look up “How to share and watch videos on X” or YouTube's “Video resolution & aspect ratios” for those destinations. Record the primary URL, date, placement and device. Match the upload format, then check the actual player with its overlays. A center crop below is a stress test. Some players fit or pad instead. Leave any unseen placement open.

Copy `sha256` from the first review of this exact encode. Open the frame’s `display_file` at `display_size`. The original `file` can still be sideways. If the upright reference is unavailable or the pixels are non-square, normalize a copy first and start over. In `picture.json`, mark the subject as left, top, width and height in upright display pixels. Choose one to four preview sizes up to 1024 pixels per side. For a moving target, repeat over short intervals with new boxes. This example compares a source-approved line with a faulty transcription of what the film actually shows.

```json
{
  "sha256": "replace with the source digest",
  "subject": [180, 120, 260, 140],
  "previews": [[320, 180], [180, 320]],
  "approved": {"yield": "14 of 20 tiles survived the first firing"},
  "seen": [["yield", 42, "14 tiles survived"]]
}
```

```sh
python3 -B <folder>/scripts/cut_room.py film.mp4 phone.zip 0 42 81 --picture < picture.json
```

Use PyAV 19 and Pillow, at most 24 marks and a 64 KiB brief. Use square pixels and ordinary quarter turns. The archive includes the brief. Keep it local. For each approved claim, independently transcribe each appearance from a saved frame as ID, frame and complete simultaneous text. Include any new claims. `claim_differences` lists exact wording changes apart from whitespace and unobserved lines. It compares your records. It cannot read the film. Without a reliable transcript, omit both text fields and leave verification open.

- Read `report.json` at presentation times. Compare `subject_mean_abs_rgb` and `outside_mean_abs_rgb` against the preceding picture. If only the surroundings change during a promised action, replay without overlays and restore the missing action. A quiet hold may be deliberate.
- `crop_ltrb` gives display pixel edges. A `subject_fraction` below one means the centered preview cuts the box. Restage, reframe or make a separate crop. Repeat for the caption and essential qualifiers. Step from first readable through first obscured frame using decoded times, then play once muted at phone size without pausing. Try less copy or a longer hold while retaining the required meaning.
- Compare the repaired export to the prior verified cut with a fresh digest, marks, transcript and ZIP. Retain the earlier package for rollback. Report technical checks separately. Pixel changes, OCR, synchronization and loudness cannot establish comprehension, taste or performance. Without eyes or ears, report measurements and the exact passages awaiting review.

## Bound the render

Never attach an unbounded synthetic `lavfi` input (`color=`, `anullsrc=`, `sine=`, `anoisesrc=`) to an FFmpeg graph without a hard duration cap; an uncapped white flash or silence stream will keep encoding gigabytes past the end of the film until killed.

- **Always cap synthetic inputs at the source:** Pass `:d=<seconds>` inside `lavfi` (e.g. `color=c=white:s=1920x1080:r=30:d=0.14`) OR `-t <seconds>` immediately before `-i`.
- **Prefer finite in-graph flashes over overlay streams:** In `scripts/montage.py`, set `"flash": true` (or a duration like `"flash": 0.12`) on a beat to apply a strictly bounded `fade=t=in:st=0:d=0.12:color=white` directly on the finite beat stream with zero extra `lavfi` source.
- **Always bound the final mux:** Pass `-t <total_seconds>` (or `-shortest` when every finite stream matches) on the final output encode so a stray filter cannot overrun the runtime.

Verify every final edit with `scripts/check_video.py`, `scripts/check_sync.py`, and (for software demos) `scripts/check_demo.py`, then inspect the generated contact sheet before delivering.
