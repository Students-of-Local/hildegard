# Working on Hildegard

For people and coding agents changing this repository: craft skills and the scripts that check their work. The
Hildegard app was retired in 0.2.0.

## Layout

| Path | What it is |
| --- | --- |
| `skills/` | The craft skills, one folder each: `SKILL.md`, `references/`, `scripts/`, and `models/` for notes to one model family. `skills/SHARED.json` lists files copied between skills (`node scripts/sync-skill-shared.mjs`) |
| `tools/` | Shared checks the skills and tests run: `review_media.py`, `review_mesh.py`, `review_web.js`, `voice_clean.py`, `export_film.py`, `poster.py` |
| `scripts/` | Repository checks and packers: `check-skills.mjs` (the scan rules are in `skill-scan.mjs`), `skill-standalone.mjs`, `sync-local-studio-skills.mjs`, `pack-skills.mjs`, `pack-listing.mjs`, `check-listing.mjs`, `notices.mjs`, `secret-scan.py` |
| `test/` | `node --test` tests for the skills' scripts, the tools and the repository scripts. `test/support/vitest.ts` gives them `describe`, `it` and `expect` on `node:test`; `test/prose/` holds the prose lint's corpus and baseline |
| `evals/` | Blind head-to-heads that decide whether a skill change ships (`creative/`, `writing/`) |
| `local-studio/hildegard` | The Local Studio plugin: the craft skills, made from `skills/` by `scripts/sync-local-studio-skills.mjs` (never edit the copies), and its commands in `plugin.toml` |
| `.claude-plugin/`, `.codex-plugin/` | The repository as a Claude Code plugin and marketplace, and as a Codex plugin |
| `brand/`, `site/` | The brand files and the website source. The manual Pages workflow uploads only `redirects/` |
| `licenses/` | License texts for vendored code and fonts |

## Run it

Node 22.18 or newer runs the TypeScript tests directly. The media tests need `python3` with PyAV, numpy, Pillow and
soundfile, and skip their ffmpeg and OpenSCAD parts where those are missing:

```sh
npm ci
python3 -m pip install av==19.0.1 numpy==2.5.3 pillow==12.3.0 soundfile==0.13.1
```

## Before you push

```sh
npm run lint && npm run check && npm test
```

`check` runs the skill scan, the standalone check, the Local Studio sync check, the notices, the store listings and
the secret scan. `test` runs `node --test` over `test/`, then the eval harness's own tests (Linux: they need bash and
bubblewrap). After editing a skill that `local-studio/hildegard` copies, run `node scripts/sync-local-studio-skills.mjs`.

If you touched the prose lint (`skills/hildegard/scripts/prose_lint.py` or `prose_rules.json`), run
`node test/prose/quality.mjs` before and after: a rule that fires on people's writing as often as on AI drafts is
noise. `test/prose-lint.test.ts` holds the numbers in `test/prose/baseline.json`; `quality.mjs --ratchet` raises
them. `test/prose/golden.json` freezes the lint's findings on the shared cases, so a rule change shows up there too.

CI runs lint and check once, and the tests on Linux, macOS and Windows.

## Review and merge

`main` requires a `baney-review` commit status on the PR's head, next to the CI checks. The Auto-merge workflow
(`.github/workflows/auto-merge.yml`) is disabled on purpose; setting `baney-review` does not merge a PR on its own.
Merge only with `gh pr merge <n> --merge --match-head-commit "$H"` once `baney-review` and every required CI check are
green: no `--admin`, no `gh api .../pulls/<n>/merge`, no direct push to `main`, no bypass in the web page.

1. Run the `baney-review` skill on the PR. Its picker sets the tier, and the tier sets the reviewers.
2. Put the review record in the PR body before merging:
   - Tiers 2 and 3: a Review block wrapped in `<!-- review-pr:begin -->` and `<!-- review-pr:end -->` with `- rN ...`
     lines, `- stop: ...`, and `- merge head: <full sha>`.
   - Tier 1: a `## Proof` section naming a check that could fail instead.
3. Set `baney-review` only when the skill's merge rule for that tier holds (its Tiers table; "settled" is defined there
   and never loosens it), on `H`, the exact head every counted verdict reviewed, with the base those verdicts reviewed
   (from the review brief, not today's `origin/main`). A fix after a SHIP is a new head: review it first. Who sets it:
   - Tier 1: the author's agent, after the tier's one check passes (`tools/rsi_gate.py` for an rsi PR).
   - Tiers 2 and 3: the author's agent once the rule holds.
   - Donovan, for `donovan_merges: true`, a tier 3 change with an open critical or high finding, or a tier 2 or 3
     change settled with any `disputed:` answer (skill Settled: "or Donovan after round 2"). An agent may do it only
     under his dated written authority for that PR, quoted in the PR body. That Donovan override is the only
     exception to the merge rule.

   ```sh
   gh api repos/Students-of-Local/hildegard/statuses/$H -f state=success -f context=baney-review \
     -f description="tier <n> <SHIP|settled r<round>|check <name> pass> base <reviewed base, 7 chars>"
   ```

4. Once `baney-review` and every required CI check are green on `H`, merge with:

   ```sh
   gh pr merge <n> --merge --match-head-commit "$H"
   ```

5. If the PR is updated from `main`, that is a new head. Re-status it without a new review only when
   `git diff <old base>...$H | git patch-id --verbatim` equals `git diff <new base>...$NEW | git patch-id --verbatim`
   (both sides non-empty, both `git diff` commands exit 0 under `set -o pipefail`), and the picker on `$NEW` returns
   the same or a lower tier. Whoever could set it under step 3 sets it again. Otherwise review again.
6. To take approval back (a late finding, a verdict that turned), always set failure in the same context on the PR's
   current head, `gh pr view <n> --json headRefOid -q .headRefOid`; the latest status in `baney-review` wins:

   ```sh
   gh api repos/Students-of-Local/hildegard/statuses/<head> -f state=failure -f context=baney-review -f description="revoked: <reason>"
   ```

   If the PR has already merged, open a revert PR and an issue instead of re-statusing.

This gate is honor-system. Anyone with write access can set the status, so it records that the reviewing agent
believes the tier rule held; it is not proof a review ran. A dedicated review-only GitHub App is out of scope for
now (issue #49). PR CLAIMs that rely on this gate must say the same: honor-system, not cryptographic proof.

## Rules

- **No regressions.** Every fix comes with a test that fails without it. Never skip or loosen a test to get green.
- **Skills are code.** A skill is instructions an agent follows on someone's own computer. Every skill change passes
  `scripts/check-skills.mjs`, and `CODEOWNERS` puts `skills/` and the scan under the owner's review.
- **Erasable TypeScript only:** no enums, namespaces or parameter properties, so Node runs the tests as they are.
- **Pin everything.** Dependencies to exact versions, downloads to SHA-256, actions to a commit.
- **Licenses in files.** Each code file starts with its `SPDX-License-Identifier` line. After vendoring code or a
  font, run `node scripts/notices.mjs` to regenerate the notices (CI checks them).
