# Roadmap

What comes next for the skills, and what must be true before each step counts as done.

## Skill suggestions that can't be turned into an attack

Anyone can suggest a change to a skill with the "A skill" issue form. A skill is instructions an agent follows on
someone's own computer, so a suggested change is code, and a hostile one is an attack on everyone who updates.
Security comes before anything else here.

In place now:

- an issue is only data: no bot or workflow ever turns one into a change;
- a maintainer writes any change in their own words; CI scans every skill file (`scripts/check-skills.mjs`, with the
  rules in `scripts/skill-scan.mjs`), and `CODEOWNERS` puts `skills/`, the scan and `SCAN-ALLOW` under the owner's
  review;
- the plugins install from `main`, and nothing checks a signature on that path. `main` takes the owner's pull requests
  once every required check passes (`auto-merge.yml`), so a change merged there reaches plugin users before any
  release. The owner can't review their own pull request, so the `CODEOWNERS` review applies to other people's: the
  owner's own, including any an agent opens under the owner's account, merge on the checks alone;
- notes for one model family live in `skills/<skill>/models/` (`claude.md`, `claude-opus.md`, `qwen.md`).

The signed release workflow left with the app in 0.2.0, so no release signs the skill zips today. Step 3 starts by
bringing it back.

Next, in order:

1. **Try a change before anyone reads it as good.** When a maintainer opens a pull request that changes a skill, they
   can run it against fixed prompts in a sandbox with a throwaway folder and no keys of the owner's. Only a
   maintainer's pull request runs, never the text of an issue.
   - A change to the shared skill text runs on a local model with no network at all. That run is a smoke test:
     passing it is not evidence that the change is safe on every model family.
   - A change to one family's notes (`models/claude-opus.md`) runs on that family's model, through a proxy that lets
     through only that model's inference route (one method, one path) and refuses every other route on the host. The
     key has the least access the provider allows and lives only in the proxy, which adds it to outbound requests and
     caps spending. Nothing inside the sandbox can read it.
   - The before and after transcripts go in the pull request as fenced plain text, with links and HTML stripped and a
     length cap, so the owner judges results as well as words without the model's output acting on the reader.

   Done when a change that tries to reach any address but the one inference route, or any key, fails in the sandbox
   and says so, and the transcripts are attached as above.
2. **A second reviewer for intent.** A model in CI reads skill diffs for what the patterns miss, such as a step that
   quietly widens what an agent may touch. The diff is hostile input to that model too.
   - It runs on pull requests from this repository's own branches, and on a fork's only after a maintainer adds a
     label. The label approves one commit: the job runs only on the commit that was labelled, and a new push needs a
     new label.
   - Its key lives only in a separate job that receives the diff as a file, with no checkout, no write token and no
     other secrets.
   - GitHub has no token that can only comment, so a third job with `pull-requests: write` and nothing else posts the
     report, in a fenced plain-text block with links and HTML stripped and a length cap. That job runs no model and
     reads no diff and calls only the issue-comment endpoint. The report can never approve or merge anything: the
     repository setting that lets Actions approve pull requests stays off, and `auto-merge.yml` never counts an
     approval from a bot.

   Done when it flags every case in a fixed hostile set, including diffs addressed to the reviewer itself, and stays
   quiet on at least 9 of 10 cases in a fixed set of ordinary skill edits, with the Actions-approval setting off.
3. **Pull the plugin from a signed release.** The Claude Code plugin should take skills from a signed release, not
   from `main`.
   - The plugin from `main` carries only a small loader with Hildegard's public key pinned in it. The loader fetches
     the skills from the newest signed release and checks them before any agent reads them.
   - The signed bundle carries its version and its issue date. The loader refuses a bundle older than the last one it
     accepted, so an old release with a known-bad skill can't be replayed. It also refuses any bundle, fetched or
     cached, whose issue date is more than 30 days old, so a host that keeps serving a stale bundle can't freeze it.
     A scheduled workflow signs the current bundle again every 14 days and alerts the owner when it fails, which
     leaves two weeks to fix it before any loader runs out. With no fresh bundle it gives no skills and says why, never
     anything unsigned.
   - The loader and its pinned keys are the root of trust for every plugin user, and they still come from `main`
     unsigned: that is the risk this step accepts, kept small by keeping the loader short and under `CODEOWNERS`.
   - Two keys are pinned: the release key, and a recovery key kept offline. Only the recovery key can sign a new
     release key or revoke one, so a stolen release key can't rotate itself. A revocation also clears the stored
     version floor and every cached bundle signed by the revoked key, so a bundle signed with a stolen key and a huge
     version number can't lock out the real releases.

   Done when a bundle that fails the signature check, an older signed bundle, a bundle past 30 days and an unreachable
   release host each leave the agent with no unsigned skills and say why, `CODEOWNERS` covers the loader and both
   keys, and the 14-day signing workflow has run twice.
4. **Counts.** Suggestions per skill and per model, so the owner sees where skills fail most. Anyone can file an
   issue and name any skill or model, so the counts are advisory: they count distinct accounts, and a count never
   changes a skill by itself. Done when the counts appear in the release checklist with distinct-account totals,
   counted only against the known skill and model names, with anything else in one "other" bucket that echoes none of
   the filed text.
