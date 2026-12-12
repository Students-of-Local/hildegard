<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="site/img/lockup-horizontal-vellum.svg"><img src="site/img/lockup-horizontal-green.svg" alt="Hildegard" height="52"></picture>

[![CI](https://github.com/Students-of-Local/hildegard/actions/workflows/ci.yml/badge.svg)](https://github.com/Students-of-Local/hildegard/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-3451b2)](LICENSE)

</div>

Hildegard is a collection of creative-craft skills and scripts for AI agents: Claude, Gemini Neon, Codex and smaller
local models. Each skill tells an agent how to do one kind of creative work well, and its scripts measure the result
(size, loudness, contrast, fit) so the agent checks the piece before you see it.

> [!NOTE]
> **The Hildegard app is retired.** The app (its server, studio, desktop shell, voice engine and ComfyUI nodes) was
> removed in 0.2.0. The last app release stays on the
> [Releases page](https://github.com/Students-of-Local/hildegard/releases).
> If you rented a GPU with `hildegard cloud runpod up`, delete the pod with `hildegard cloud runpod down --delete`
> from the copy you have installed, or in Runpod's console: a stopped pod still bills for its disk.
> An app already installed gets no more updates. Its docs (the agent guide, terms for coding agents, safety, voice,
> how to check old release signatures and the move to Local Studio) stay readable as they last stood, in
> [docs/ at 9180348](https://github.com/Students-of-Local/hildegard/tree/9180348/docs).

## The skills

Each folder in [`skills/`](skills/) is one skill: a `SKILL.md` the agent reads, plus the references and scripts it
names.

| Skill | What it is for | Gemini web |
| --- | --- | --- |
| [hildegard](skills/hildegard/) | The router for any creative or writing request: it picks the one skill the task needs, and covers fiction, essays and papers itself | folder |
| [hildegard-3d](skills/hildegard-3d/) | 3D models, sculptures, figurines, game assets, reliefs and lithophanes in Blender, OpenSCAD or code, measured and drawn each round | upload |
| [hildegard-art](skills/hildegard-art/) | Art, illustration, key art, mood boards and a visual style | upload |
| [hildegard-blog](skills/hildegard-blog/) | Blog posts, newsletters, emails, bios and announcements in a person's own voice, learned from their samples and edits | upload |
| [hildegard-craft](skills/hildegard-craft/) | The brief before a piece and the review after it: lint the prompt, score against the rubric, decide whether to deliver | upload |
| [hildegard-design](skills/hildegard-design/) | Posters, flyers, social posts, covers, invitations, menus, signs and logos, built in HTML and SVG at their exact size and read back | upload |
| [hildegard-film](skills/hildegard-film/) | Shot lists for video and the [documentary kit](tools/documentary/plutarch/) for real recordings. The kit needs the full checkout | upload |
| [hildegard-game](skills/hildegard-game/) | Interactive 3D scenes and browser games in Three.js, with procedural effects, a fixed-timestep simulation and spatial audio | upload |
| [hildegard-loop](skills/hildegard-loop/) | Several rounds on one piece: generate, render, critique and refine, by hand or as an agent run | upload |
| [hildegard-motion](skills/hildegard-motion/) | Animation drawn in code: title cards, promos, explainers, kinetic type, data reveals and lower thirds, rendered and checked | folder |
| [hildegard-music](skills/hildegard-music/) | Music, jingles, beds, sound effects, ambience and nature soundscapes from recipes, rendered and loudness-checked | folder |
| [hildegard-openscad](skills/hildegard-openscad/) | Exact parametric parts in OpenSCAD: brackets, mounts, boxes, snap fits, clips, threads, knobs and gears | upload |
| [hildegard-photo-edit](skills/hildegard-photo-edit/) | Photo edits: straighten, crop, color, retouch, denoise and resize, with tested Python tools and ImageMagick recipes | folder |
| [hildegard-print](skills/hildegard-print/) | Functional 3D prints from a brief, photo or listing: fits checked, sliced with time, grams and cost, and a print sheet | upload |
| [hildegard-sound](skills/hildegard-sound/) | Voice cleanup, hum and hiss removal, podcast and sermon audio, music under a voice-over, mixing and mastering with FFmpeg | folder |
| [hildegard-video-edit](skills/hildegard-video-edit/) | Video edits with FFmpeg: reels from clips, short films from long recordings, titles, grade, captions, vertical cuts and loudness | folder |
| [hildegard-web](skills/hildegard-web/) | Web pages, sites, landing pages and UI mockups in real HTML and CSS, rendered at phone, tablet and desktop in both themes and audited | folder |

**Gemini web** says how the skill gets into the Gemini web app, which takes at most 10 files per skill and no zips:
"upload" fits as is; "folder" carries more files (scripts, presets, references) and needs a folder install in agy,
the Gemini CLI or another agent. [GEMINI.md](GEMINI.md) has the paths.

The skills call programs you install yourself, such as FFmpeg, ImageMagick, OpenSCAD, Blender and Python with numpy
and Pillow. Each skill names what it needs.

## Install

**Claude Code.** Add this repository as a plugin marketplace, then install the plugin:

```text
/plugin marketplace add Students-of-Local/hildegard
/plugin install hildegard@hildegard
```

**Gemini and Antigravity.** Copy the skill folders into the Antigravity CLI's skills folder, or link each one into
the Gemini CLI. [GEMINI.md](GEMINI.md) has the answer rules for Gemini 4 Neon; copy it to `~/.gemini/GEMINI.md` or
keep it at a project's root:

```sh
git clone https://github.com/Students-of-Local/hildegard
mkdir -p ~/.gemini/config/skills
cp -r hildegard/skills/* ~/.gemini/config/skills/            # agy
for d in hildegard/skills/*/; do gemini skills link "$d"; done  # Gemini CLI
```

**Local Studio.** Install the plugin in [`local-studio/hildegard`](local-studio/hildegard/), a copy of the craft
skills with Local Studio commands (`/hildegard`, `/film`, `/art`, `/sound` and others):

```sh
local-studio plugin install hildegard/local-studio/hildegard
```

**Any other agent.** Copy the folders in `skills/` to wherever your agent reads skills, or point it at one
`SKILL.md`. Each skill works on its own: `node scripts/pack-skills.mjs` writes one zip per skill for claude.ai and
ChatGPT, which take one skill folder at a time.

## How to use

Ask for the work in plain words ("cut these three clips into a 30-second reel", "a poster for Saturday's bake sale").
The agent loads the matching skill, follows it, runs its checks and tells you what passed. In Claude Code you can
also start with `/hildegard`.

## Scripts

[`tools/`](tools/) holds the shared checks the skills and their tests run. Each takes a JSON spec or a file and prints
JSON.

| Script | What it does |
| --- | --- |
| `tools/review_media.py` | Checks a video, image or sound file for the technical marks of slop, and draws a contact sheet |
| `tools/review_mesh.py` | Checks a 3D model for the faults that sink a print or a viewing model, and draws a turntable sheet |
| `tools/review_web.js` | The audit a headless browser runs inside a rendered page: contrast, overflow, unnamed buttons, small targets, placeholder text |
| `tools/voice_clean.py` | Speech cleanup and loudness for a recorded voice |
| `tools/export_film.py` | Joins takes, in order, into one H.264 and AAC MP4 |
| `tools/poster.py` | Writes a video's poster frame as a JPEG |

[`scripts/`](scripts/) holds the repository's own checks: the skill scan (`check-skills.mjs`), the standalone check
(`skill-standalone.mjs`), the Local Studio sync (`sync-local-studio-skills.mjs`), the packers and the notices.

## Evals

[`evals/`](evals/) holds blind head-to-heads that decide whether a skill change ships:
[`evals/creative`](evals/creative/README.md) for design, video and audio, and [`evals/writing`](evals/writing/README.md)
for everyday writing. [`test/prose`](test/prose/README.md) holds the corpus the prose lint is measured on.

## Develop

Node 22.18 or newer, and Python 3 with `av`, `numpy`, `pillow` and `soundfile` for the media tests:

```sh
npm ci
npm run lint     # Biome
npm run check    # skill scan, standalone, Local Studio sync, notices, listings, secret scan
npm test         # node --test, then the eval harness's own tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).

## License

The skills, scripts and tests are AGPL-3.0-only ([LICENSE](LICENSE)). The web skill's site templates and design
tokens are Apache-2.0 ([LICENSE-APACHE](LICENSE-APACHE)), so a site built from one can carry any license. Third-party
code and fonts are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and the details in [LICENSING.md](LICENSING.md).
