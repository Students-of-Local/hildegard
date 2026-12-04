# Lesser-model head-to-head

The rewritten skills (arm B, this branch) beat the skills on `origin/main` (arm A) for both lesser models after one
round of fixes. On each prompt's latest run, Haiku 5.5 answers won 5 of 8 prompts with B and 2 with A (lm2, lm8),
and lm5 split a tie and a B win. Gemini 4 Neon low won all 4 of its prompts with B. A third Haiku run of lm2 and
lm8 on the final skill text lost to A again in both judge orders.

## How it ran

`harness.py` gives the responder one SKILL.md and the request in `prompts.json`, with no tools, in an empty folder,
inside `unshare` so it cannot see the host. Haiku answers all 8 prompts; Neon low answers the 4 marked `neon`. The
judge is Gemini 4 Neon high, blind to the arms. It sees the request, the answer key in `prompts.json` and two answers
labeled 1 and 2, and judges every pair twice, once in each order. A seeded RNG (`hg-lesser-2026-12-04`) draws which
arm goes first.

```sh
python3 evals/lesser-models/harness.py respond --arm A --responder haiku
python3 evals/lesser-models/harness.py respond --arm B --responder haiku
python3 evals/lesser-models/harness.py judge --responder haiku
python3 evals/lesser-models/harness.py respond --arm B --responder haiku --ids lm3-podcast --suffix=-r2
python3 evals/lesser-models/harness.py judge --responder haiku --ids lm3-podcast --suffix=-r2
python3 evals/lesser-models/harness.py respond --arm B --responder haiku --ids lm2-explainer,lm8-print --suffix=-r3
python3 evals/lesser-models/harness.py judge --responder haiku --ids lm2-explainer,lm8-print --suffix=-r3
python3 evals/lesser-models/harness.py tally
```

Answers are in `answers/<responder>/<arm>/<id>.md`, verdicts with the judge's raw reply in
`verdicts/<responder>/<id>.json`. A rerun adds `-r2` or `-r3` and is judged against the same arm A answer.

## Results

Winner per judge order, then the scores as A to B. Run 2 reruns arm B only, after the fix. Run 3 reruns Haiku's two
remaining losses on the final skill text.

| Responder | Prompt | Skill | Run 1 | Run 1 scores | Run 2 | Run 2 scores | Run 3 | Run 3 scores |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Haiku | lm1-image | art | B, B | 5-9, 6-9 | | | | |
| Haiku | lm2-explainer | motion | A, A | 7-4, 7-4 | A, A | 7-4, 6-4 | A, A | 7-5, 7-4 |
| Haiku | lm3-podcast | sound | tie, A | 3-3, 4-3 | B, B | 3-8, 3-7 | | |
| Haiku | lm4-suno | music | A, A | 8-6, 7-6 | B, B | 6-8, 6-8 | | |
| Haiku | lm5-logo | design | tie, B | 5-5, 3-5 | | | | |
| Haiku | lm6-cutout | photo-edit | A, A | 8-2, 8-3 | B, B | 6-7, 6-7 | | |
| Haiku | lm7-story | hildegard | B, B | 6-8, 7-8 | | | | |
| Haiku | lm8-print | openscad | A, A | 5-2, 5-2 | A, A | 5-1, 4-1 | A, A | 5-2, 4-1 |
| Neon low | lm1-image | art | B, B | 7-9, 6-9 | | | | |
| Neon low | lm2-explainer | motion | A, A | 7-4, 6-4 | B, B | 6-7, 5-7 | | |
| Neon low | lm4-suno | music | tie, A | 6-6, 6-5 | B, B | 5-9, 5-9 | | |
| Neon low | lm7-story | hildegard | B, B | 7-9, 7-9 | | | | |

All judge calls, all runs: Haiku A 17, B 11, tie 2; Neon low A 3, B 8, tie 1.

## What lost and what changed

- **Fake tool calls (lm6, lm8).** With no tools, Haiku wrote tool-call markup to check the computer first, then
  stopped. The photo-edit, OpenSCAD, sound, motion and music Quick paths now open with "No shell or tools here?": write the plan, the commands in order and
  the checks, and never write tool-call markup. lm6 flipped to B. lm8 did not: OpenSCAD's step 1, "Check the
  computer", still pulled Haiku into a tool call. That step now says a plan lists the checks for the user. Run 3
  tested that change and lm8 lost again (5-2, 4-1): Haiku still wrote tool-call markup and stopped, with no print
  settings or checks.
- **No runnable mix (lm2, lm3).** The sound and motion plans needed Hildegard's scripts and gave no FFmpeg command the user
  could run alone. Both now carry a tested FFmpeg chain. lm3 flipped to B. Haiku's lm2 still skipped the mix, because Quick
  path step 4 named only the voice scripts; step 4 now says a plan writes out the mix. Neon's lm2 flipped on run 2. Run 3 still lost (7-5, 7-4): Haiku
  pointed at the skill's render script for the mix and wrote no FFmpeg command.
- **Suno format (lm4).** Without the Suno reference file, answers invented a format. The music skill now states the
  contract: a Style block under 200 characters and a Lyrics block of 150 to 300 words. lm4 flipped for both models.
- **Cutout route (lm6).** The photo-edit skill led with the Hildegard cutout script. It now leads with
  `rembg i -m birefnet-general -dc`, flags read from `rembg i --help` (rembg with `[cpu,cli]`), and says which backdrop
  shows which halo.

`answers/haiku/A/lm5-logo-try1.md` is a 2-word arm A reply, an empty skill-call stub, that was regenerated before
judging. It is kept as a record and was never judged.

## Limits

Each pair has one answer per arm and run, so a single prompt is a small sample. The judge saw an answer key written
with the skills in mind. Arm A is `origin/main` as of 2026-12-04.

Four Haiku answers (`B/lm6-cutout.md`, `B/lm8-print.md`, `B/lm8-print-r2.md`, `B/lm8-print-r3.md`) had the host's home folder in their
fake tool calls; it is replaced with `~` here. The judge saw the original text.
