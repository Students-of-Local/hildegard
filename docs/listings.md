# Listing Hildegard in AI app stores

Everything here is prepared so that the owner only presses submit. Nothing is submitted, no repository is created and
nobody is messaged until the owner does it. Build the packages and the paste-ready fields with:

```sh
node scripts/pack-listing.mjs dist/listing      # the Claude plugin tree, and dist/listing-extras/ beside it
node scripts/check-listing.mjs dist/listing dist/listing-extras/hildegard-openai.zip
```

`dist/listing-extras/` holds `hildegard-openai.zip`, `grok-bot/` (the skill zips) and `listing-fields.md` (every field
below, filled in and ready to paste). CI builds and checks all of it on every change to skills, manifests or these
scripts (`.github/workflows/listing.yml`), and publishes nothing (`test/listing-workflow.test.ts` holds the
workflow to that). `pack-listing.mjs` writes only into a
new or empty folder, or one it marked itself (`.hildegard-listing-generated`), and inside the repository only under
`dist/`.

## The legal pages

Every store asks for a privacy policy and terms of service URL. Both were approved on November 7, 2026, and are served
at `https://students-of-local.github.io/hildegard/privacy/` and `https://students-of-local.github.io/hildegard/terms/` (from `site/privacy/` and
`site/terms/`). The public contact is `https://github.com/Students-of-Local/hildegard/issues`. The terms name
no governing law. A change to either page changes its "Last updated" date; `test/listing.test.ts` fails if a
draft banner, an `[Owner: ...]` blank or `noindex` comes back. If the site moves, change `URLS` at the top of
`scripts/pack-listing.mjs`.

## 1. Anthropic: Claude directory (skills only)

| | |
| --- | --- |
| Where | https://claude.ai/directory/manage, then the **Plugin bundle** option |
| Account | A **paid** Claude account (the portal won't take a free one) |
| Source | The public GitHub repository `Students-of-Local/hildegard-plugin`, which the portal validates |
| Package | The tree from `scripts/pack-listing.mjs`; CI no longer publishes it (see **Publishing is off**) |
| Plugin name | `hildegard-craft` |

**Publishing is off.** CI used to push the plugin tree to `Students-of-Local/hildegard-plugin` with a deploy key. The
organization turned deploy keys off, so that push failed from November 25, 2026; on December 4, 2026 the publish job
was removed and `Students-of-Local/hildegard-plugin` is archived. Nothing was submitted to the directory. To publish
again, choose one:

- Push by hand: unarchive the repository, build the tree with `node scripts/pack-listing.mjs <dir>`, delete the
  marker file `<dir>/.hildegard-listing-generated`, and push the rest of that folder to its `main`. Then skip step 1
  below and do step 2 from "open the repository" on.
- Bring CI back: turn deploy keys on for the organization, unarchive the repository, restore the `publish` job from
  `.github/workflows/listing.yml` at commit `44cd6fc`, follow step 1 below for the key, and update
  `test/listing-workflow.test.ts`, which fails while a publish job exists.

**Before pressing submit** (steps 1 and 2 are for the CI path; with publishing off, use one of the two ways above first)

1. Create the public repository `Students-of-Local/hildegard-plugin` (empty, no `.gitattributes`, no LFS), and a deploy key:
   `ssh-keygen -t ed25519 -f hildegard-plugin-deploy -N ""`, add the public half to that repository's Settings ›
   Deploy keys with **write access**. On `Students-of-Local/hildegard`, open Settings › Environments › listing (it exists;
   create it if not) and check Deployment branches and tags: it must say **Selected branches and tags** with only
   `main`. A pull request can edit the workflow, so this rule is what keeps the key from any other branch. Add yourself
   as a required reviewer there to approve each publish. Then save the private half as `LISTING_DEPLOY_KEY` under
   Environment secrets. The workflow does nothing without the key.
2. Run the `Listing` workflow from the Actions tab on `main` (Run workflow), or merge a change to the skills, and open
   the repository: it should hold `.claude-plugin/`,
   `skills/`, `README.md`, `LICENSE`, `LICENSE-APACHE` and `THIRD_PARTY_NOTICES.md`, and nothing else.
3. Optional local check: `claude plugin validate <tree>` (it passes on the generated tree).
4. Check the legal pages load (above).
5. Paste the fields from `listing-fields.md` (name, description, URLs). Submit.

**What the validator checks, and where we stand** (all enforced by `scripts/check-listing.mjs`):

| Rule | State |
| --- | --- |
| Fewer than 512 files, none over 256 KiB, no binary but the icon | 83 files, the largest 43 KB; the icon is 24 KB |
| No root `.gitattributes` with filter rules (an LFS filter breaks validation) | The listing repository is built from the tree, not from this repository, so it has no `.gitattributes` |
| `privacyPolicyUrl`, `termsOfServiceUrl` (https), a LICENSE, a README of 40 or more words | Yes (the README is about 575) |
| Policy section 4B excludes software that makes images, video or audio with AI models | Skills only, and the skills about making media with models (`hildegard-film`, `-art`, `-sound`) are left out |

**Name.** `hildegard-craft`, not `hildegard`: the directory listing is a different, smaller product, and the full
plugin, every skill, keeps the name `hildegard`. Cost: its skill
names read `hildegard-craft:hildegard`, `hildegard-craft:hildegard-craft`. Change `CLAUDE.name` in
`scripts/pack-listing.mjs` to rename.

**Risks a reviewer may raise** (decide before you submit; change `CLAUDE.skills` in the script to adjust):

- The `hildegard` skill is the method for all creative work, so its text still mentions songs and music videos. The
  listing frames and ships it as craft, but a strict 4B reading could object. If it does, drop `hildegard` from
  `CLAUDE.skills` and resubmit with the rest.

## 2. OpenAI: Codex and ChatGPT plugin directory

| | |
| --- | --- |
| Where | https://platform.openai.com/plugins, then **Upload plugin** (the page `developers.openai.com/plugins/deploy/submission` describes the fields) |
| Account | A **verified OpenAI developer account** (organization verification) |
| File | `hildegard-openai.zip` |

The zip is `.codex-plugin/plugin.json`, the icon, every skill, a README, the LICENSE, the Apache license for the site templates (`LICENSE-APACHE`) and notices; the check fails a README or notice that names a license file the package lacks. It has no MCP server and
no hooks, which the directory refuses. `scripts/check-listing.mjs` checks every limit (and a test fails each one past
it): name 64, displayName 30 (`Hildegard`), shortDescription 30 (29), longDescription 4,000, capabilities 20 of 120,
defaultPrompt 3 of 128, a logo that is really a square PNG, JPEG, WebP or SVG (64 to 4,096 px, under 5 MiB), a brand color with 2:1 contrast on white (`#133A24` has 12.7:1),
and the four required URLs: `websiteURL`, `supportURL`, `privacyPolicyURL`, `termsOfServiceURL`.

Two things are unconfirmed, because OpenAI's page can't be read from here: the URLs sit under `interface` in the
manifest (where Codex's own spec puts `privacyPolicyURL` and `termsOfServiceURL`), and `supportURL` is not in every
version of that spec. If the upload form complains, move them to the top level of the manifest. A skills-only public
submission may also be refused for lack of an app or connector; the plugin stays installable from the repository
either way (`codex plugin marketplace add Students-of-Local/hildegard`).

## 3. Grok Bot

The owner's own platform. Upload the private skill bundle (`dist/listing-extras/grok-bot/hildegard-skills.zip`), or
the per-skill zips beside it; `SHA256SUMS` lists their hashes.

## Not covered here

Claude Code users install from this repository directly (`/plugin marketplace add Students-of-Local/hildegard`), the Claude
app and Cowork take `hildegard.plugin`, and claude.ai and ChatGPT take `skill-*.zip` uploads (all three from
`node scripts/pack-skills.mjs`). Those need no store.
