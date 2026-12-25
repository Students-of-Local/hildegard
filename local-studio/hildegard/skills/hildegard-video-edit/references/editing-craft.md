# Shape an edit around the change

Name what the audience should anticipate, what actually happens and what they need time to absorb. Mark the shortest honest proof in the source. Edit a plain version first. Make a rival that changes one thing. Compare the same passage at delivery size, once muted and once with the mix. Keep the clearer result. A still question, an interrupted gesture or an answer shown first can each open a film.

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

## Bound the render

Never attach an unbounded synthetic `lavfi` input (`color=`, `anullsrc=`, `sine=`, `anoisesrc=`) to an FFmpeg graph without a hard duration cap; an uncapped white flash or silence stream will keep encoding gigabytes past the end of the film until killed.

- **Always cap synthetic inputs at the source:** Pass `:d=<seconds>` inside `lavfi` (e.g. `color=c=white:s=1920x1080:r=30:d=0.14`) OR `-t <seconds>` immediately before `-i`.
- **Prefer finite in-graph flashes over overlay streams:** In `scripts/montage.py`, set `"flash": true` (or a duration like `"flash": 0.12`) on a beat to apply a strictly bounded `fade=t=in:st=0:d=0.12:color=white` directly on the finite beat stream with zero extra `lavfi` source.
- **Always bound the final mux:** Pass `-t <total_seconds>` (or `-shortest` when every finite stream matches) on the final output encode so a stray filter cannot overrun the runtime.

Verify every final edit with `scripts/check_video.py`, `scripts/check_sync.py`, and (for software demos) `scripts/check_demo.py`, then inspect the generated contact sheet before delivering.
