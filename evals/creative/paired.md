<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Compare instruction layers on identical briefs

Run from `evals/creative`. Python 3.10+ can grade saved trials and run negative controls offline. Sampling needs a signed-in Codex CLI with the listed model and flags. It sends synthetic briefs and the selected public instructions to that model. Keep private media, credentials and customer copy out of fixtures.

```sh
python3 paired.py control
python3 paired.py sample /tmp/creative-run-1
python3 paired.py score /tmp/creative-run-1
```

All nine briefs run from this checkout. By default, the clip and client briefs use sections of the motion and web skills. Add `--production` to both sample and score to use the launch film, Inkfield localization and provider guides instead. Run `python3 paired.py control --production` first in a tree containing those guides. Missing guides fail that mode. Scores cannot be mixed across instruction sets.

Use a fresh directory per run. Pass `--skills PATH` to sample or grade against a staged skills tree. Both arms use the same model, low effort, schema, brief, timeout and empty working directory setup. Each turn starts a separate ephemeral session. The bare arm receives no added Hildegard reference text. The guided arm adds only the named sections. The CLI can still provide common runtime instructions and skill names. The sampler rejects tool events and retains only the two answers or errors, model settings and prompt hashes per case.

Any passing field lost on any case vetoes the change, even with a compensating gain. The control swaps a dropped reference recording for a corrected seed. The checker also rejects stale prompts, missing or duplicate results, timeouts, failed turns and malformed answers. Read the failed fields even if neither arm passed them. Any missed required field in the guided answer also fails the check, even when both arms missed it.

The small PCM fixture checks sample arithmetic. The other fixtures check structured production decisions. They cannot establish rendered quality, fluency, accessibility, a working payment provider or whether any audience understood the result. Run the real adapters and inspect the exported work separately. Use fresh held-out briefs before tuning. Repeat the full suite to estimate variation. A single tie establishes no advantage.
