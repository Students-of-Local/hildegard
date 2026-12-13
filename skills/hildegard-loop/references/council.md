# Compare two matched frames

Use the same screen size, playback time, camera, crop and data. Inspect the actual render at its delivery size. For a demo, include the timestamp and expected visible result in the goal. For a logo include a small monochrome view. For a hand match the pose and inspect thumb attachment, joint bends, silhouettes and contact. Keep different views in separate jobs. Check the entire result before replacing a design. Preserve all earlier passing checks.

Use a private local folder. The lead runs each command with Python and Pillow. Replace PANEL below with the absolute path of scripts/council.py and JOB with the same absolute folder every time. One lead controls the job. This tool makes no model calls. Use only reviewers authorized to see the material.

1. Save a rubric like this as rubric.json. Give each judge a different independent session. Exclude authors. Use opaque 8-bit RGB PNG exports without profiles. Use a real reference with permission. Write down its origin and one visible property separately.

```json
{"goal":"At 7.8 s can a viewer see that export finished?","author":"editor","reviewers":["motion","accessibility"],"axes":{"clarity":"Read the filename at phone size","focus":"Attention lands on the outcome"},"checks":{"export":"Output file exists and decodes","hold":"Result stays visible for the required duration"}}
```

2. Run `python3 PANEL JOB init rubric.json reference.png baseline.png` then `python3 PANEL JOB stage challenger.png`. Change one thing. After a restart run `python3 PANEL JOB status`. It lists the best filename, target, packet folders and missing seats.
3. Send each judge only their packet folder. R is the reference. Inspect A and B independently against R before discussing. Give 0 to 10 on every axis. State what to fix or preserve and one test. Use one precise box per frame as fractions from the top left in x, y, width, height order. Return the packet ID from brief.json and replace all sample values.

```json
{"packet":"ID","A":{"scores":{"clarity":4,"focus":6},"blocked":true,"box":[0.1,0.8,0.4,0.1],"impact":"Filename disappears under controls","fix":"Move receipt above controls","retest":"Read full name at 390 px"},"B":{"scores":{"clarity":9,"focus":8},"blocked":false,"box":[0.1,0.6,0.4,0.1],"impact":"Filename stays visible","fix":"Keep this clearance","retest":"Check both light and dark backgrounds"}}
```

4. Run `python3 PANEL JOB vote 1 motion reply.json` once per reviewer with the right round and seat. Separately give a checker the original challenger, target and rubric. Have them inspect all actual outputs. Save the raw evidence and a JSON report with the exact `target` object, `results` mapping every check name to true or false, and `evidence` equal to the lowercase SHA256 of the evidence file. Verify the measurements yourself. The lead is responsible for independent identities, truthful reports and correct association with the source.
5. Run `python3 PANEL JOB close 1 report.json evidence.txt`. Promotion requires every check, a strict majority by score totals, no challenger blocker and no drop in any axis sum. A tie keeps the baseline. A missing judge leaves a round open. Use `python3 PANEL JOB cancel 1 "reviewer unavailable"` to record an incomplete attempt and keep the best.
6. Run `python3 PANEL JOB pin 1 motion A` to retrieve a marked image, digest and note. Keep disagreements. Fix the most consequential verified miss, render a fresh challenger and stage it. Stop when the brief and regression checks pass or the loop budget runs out. Report unresolved defects and return the best verified file.
