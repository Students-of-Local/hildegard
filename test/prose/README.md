# Prose lint corpus

The corpus and ratchet behind the prose lint (`skills/hildegard/scripts/prose_lint.py`). `quality.mjs` lints every
piece in both profiles; `baseline.json` holds the counts `test/prose-lint.test.ts` compares against.

```sh
node test/prose/quality.mjs            # the counts, default and strict
node test/prose/quality.mjs --ratchet  # write baseline.json when nothing got worse
```

`golden.json` holds the lint of each shared case in `fixtures.json` as the TypeScript twin of the script gave it
before the app was removed (the two agreed to the column). Update it in the same change as a rule that moves a case.

## Corpora (`corpus/`)

- **Human** (`corpus/human`, 220 pieces, `manifest.json`). Everyday writing by real people, 190 pieces dated 2020 or
  earlier in their sources and 30 18F site pages that carry no date (`undated` in the manifest; their repository first
  holds them in June 2024 and changes them through January 2025, so they are not claimed to predate language models):
  18F and Digital.gov blog posts, announcements, guides and site pages (CC0, US public domain), NASA posts (US government
  work), Creative Commons staff posts (CC BY 4.0), Global Voices articles (CC BY 3.0), Stack Exchange answers on
  gardening, cooking, repairs, music, pets, parenting and money (CC BY-SA 3.0 and 4.0), and Project Gutenberg (public
  domain): D. L. Moody and C. H. Spurgeon sermons, and the letters of a woman homesteader and of a Chicago packer to his
  son. Each piece records its source URL, author, license and the SHA-256 of the text as saved. Every license allows
  copies, so the pieces are committed; It skips any page with a date of 2021 or later and any page of filler text (`test/prose-lint.test.ts` fails on a
  later date). The NASA pages come from the site's current HTML, so `htmlToMd` cuts the site's own chrome (the share bullets, the details box, "Explore More" cards with their relative times, "Related links" and the "archived project" note) at the first such block; `nasa-04`, `-09`, `-10`, `-14` and `-15` carried it and were rebuilt, and all five kept 181 to 332 words of a project's own prose. **What it does not cover:** small-business pages. No site of that kind carries a license that allows copies,
  so the 18F and Digital.gov pages (a team describing itself and its services) stand in for them.
- **AI** (`corpus/ai`, 176 pieces). Twenty-two briefs (a bakery post, a parish newsletter item, a congregation email, a
  plumber's About page, a sermon, a 4-H newsletter and so on) drafted by Claude Haiku, Sonnet and Opus (`claude -p`) and
  GPT-6 Luna (`codex exec`), with no skill, no settings and no instructions file. The Claude runs also get no tools, an empty working folder and a
  neutral system prompt, because Claude Code puts the signed-in account's email in the model's context and an earlier
  run signed seven drafts with the owner's name; `test/prose-lint.test.ts`
  fails if any file in `corpus/` holds the owner's name. Each brief is drafted twice: with the
  writer's facts (`<id>.md`) and with the topic alone (`<id>-generic.md`), the way most people prompt.

Every piece has a `split`:

- `dev` pieces are read one at a time to design rules.
- `test` pieces, about a third, are read only as totals, so they say whether a change generalizes. Three were looked at:
  `stackexchange-30` when the first test run showed a false fail, and `18f-pages-08` and `18f-pages-15` when web pages
  were added late and failed. (A fourth, an old `digitalgov-guides-01`, left the corpus when pages dated 2021 or
  later were dropped; the guides were renumbered.)
- `holdout` pieces (73 human, 48 AI, drafted from six briefs no rule was built on) were set aside for that reason and
  not measured until the rules were final. It then showed 3 human pieces failing (4.1 percent) and 33.3 percent recall,
  so two things were changed (bold in different forms counts as one kind of tell, and "Ultimately" opening a last
  paragraph only warns), after which the holdout is no longer untouched: 0.0 percent and 31.3 percent. Review then asked for a tighter placeholder rule and a corpus with no 2021-or-later pages and no draft that knew the owner's name; with both, the holdout reads 0.0 percent and 33.3 percent.
