<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="site/img/lockup-horizontal-vellum.svg"><img src="site/img/lockup-horizontal-green.svg" alt="Hildegard" height="52"></picture>

[![CI](https://github.com/Students-of-Local/hildegard/actions/workflows/ci.yml/badge.svg)](https://github.com/Students-of-Local/hildegard/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-3451b2)](LICENSE)

</div>

Hildegard (`Hildegard (Creative)`) is a collection of pure creative-craft skills and verification scripts for AI agents starting at `DeepSeek-V4.1-Flash-1214` through frontier models (Gemini 4 Neon, GPT-6.3 Astra). Small `<=3B` local models live in [project-90-public](https://github.com/Students-of-Local/project-90-public). Each skill tells an agent how to do one kind of creative work well, and its scripts
measure the result (size, loudness, contrast, fit) so the agent checks the piece before you see it.


## 1-Minute Install & Default Stack (LSS / LSB / LSC)

```sh
npx skills add Students-of-Local/hildegard
```

Hildegard pairs with the open-source Students of Local default stack (with graceful fallbacks):
- **LSS** ([local-studio-search](https://github.com/Students-of-Local/local-studio-search)): default search, archival poster/reference discovery, and CC0 media sourcing (`lss`).
- **LSB** ([local-studio-use](https://github.com/Students-of-Local/local-studio-use)): default live browser visual verification.
- **LSC** ([local-studio-use](https://github.com/Students-of-Local/local-studio-use)): default desktop computer use for live creative app inspection.

## 6-Saint Domain Boundaries

Hildegard focuses on **pure creative works** (`Hildegard (Creative)`). Hop across the Students of Local saint suite when work spans domains:
- **Web design, software, AI/ML, ultrafast perf, reliability, security** -> [Kolbe (Software & AI)](https://github.com/Students-of-Local/kolbe)
- **Hardware, PCBs/Backplane, RTL/FPGA, CAD, 3D printing, DFM, enclosures** -> [Dunstan (Physical & Hardware)](https://github.com/Students-of-Local/dunstan)
- **Business, personal finance, tax, contracts, US state law** -> [Ivo (Business & Law)](https://github.com/Students-of-Local/ivo)
- **Academic research, citations, courses, Socratic study** -> [Aquinas (Academic)](https://github.com/Students-of-Local/aquinas)
- **Frontier chemistry, biology, physics, algorithmic discovery** -> [Albertus (Science)](https://github.com/Students-of-Local/albertus)

## The skills

Each folder in [`skills/`](skills/) is one skill: a `SKILL.md` the agent reads, plus the references and scripts it
names.

| Skill | What it is for |
| --- | --- |
| [hildegard](skills/hildegard/) | The router for any creative or writing request: it picks the one skill the task needs, and covers fiction, essays and papers itself |
| [hildegard-3d](skills/hildegard-3d/) | 3D models, sculptures, figurines, game assets, reliefs and lithophanes in Blender, OpenSCAD or code, measured and drawn each round |
| [hildegard-art](skills/hildegard-art/) | Art, illustration, key art, mood boards and a visual style |
| [hildegard-blog](skills/hildegard-blog/) | Blog posts, newsletters, emails, bios and announcements in a person's own voice, learned from their samples and edits |
| [hildegard-craft](skills/hildegard-craft/) | The brief before a piece and the review after it: lint the prompt, score against the rubric, decide whether to deliver |
| [hildegard-design](skills/hildegard-design/) | Posters (with public archive craft distillation via `poster_research.py`), flyers, social posts, covers, invitations, menus, signs and logos, built in HTML and SVG and verified |
| [hildegard-film](skills/hildegard-film/) | Shot lists for video and the [documentary kit](tools/documentary/plutarch/) for real recordings. The kit needs the full checkout |
| [hildegard-game](skills/hildegard-game/) | Interactive 3D scenes and browser games in Three.js, with procedural effects, a fixed-timestep simulation and spatial audio |
| [hildegard-loop](skills/hildegard-loop/) | Several rounds on one piece: generate, render, critique and refine, by hand or as an agent run |
| [hildegard-motion](skills/hildegard-motion/) | Animation drawn in code: title cards, promos, explainers, kinetic type, data reveals and lower thirds, rendered and checked |
| [hildegard-music](skills/hildegard-music/) | Music, jingles, beds, sound effects, ambience and nature soundscapes from recipes, rendered and loudness-checked |
| [hildegard-openscad](skills/hildegard-openscad/) | Exact parametric parts in OpenSCAD: brackets, mounts, boxes, snap fits, clips, threads, knobs and gears |
| [hildegard-photo-edit](skills/hildegard-photo-edit/) | Photo edits: straighten, crop, color, retouch, denoise and resize, with tested Python tools and ImageMagick recipes |
| [hildegard-print](skills/hildegard-print/) | Functional 3D prints from a brief, photo or listing: fits checked, sliced with time, grams and cost, and a print sheet |
| [hildegard-sound](skills/hildegard-sound/) | Voice cleanup, hum and hiss removal, podcast and sermon audio, music under a voice-over, mixing and mastering with FFmpeg |
| [hildegard-video-edit](skills/hildegard-video-edit/) | Video edits with FFmpeg: reels from clips, short films from long recordings, titles, grade, captions, vertical cuts and loudness |

The skills call programs you install yourself, such as FFmpeg, ImageMagick, OpenSCAD, Blender and Python with numpy
and Pillow. Each skill names what it needs.

## Install

Install all Hildegard skills with one command:

```sh
npx skills add Students-of-Local/hildegard
```

For folder installs with agy, the Gemini CLI or T3 Code's Antigravity provider, see
[GEMINI.md](https://github.com/Students-of-Local/hildegard/blob/main/GEMINI.md).

## How to use

Ask for the work in plain words ("cut these three clips into a 30-second reel", "a poster for Saturday's bake sale").
The agent loads the matching skill, follows it, runs its checks and tells you what passed.

## Scripts

[`tools/`](tools/) holds the shared checks the skills and their tests run. Each takes a JSON spec or a file and prints
JSON.

| Script | What it does |
| --- | --- |
| `tools/review_media.py` | Checks a video, image or sound file for the technical marks of slop, and draws a contact sheet |
| `tools/review_mesh.py` | Checks a 3D model for the faults that sink a print or a viewing model, and draws a turntable sheet |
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

The skills, scripts and tests are AGPL-3.0-only ([LICENSE](LICENSE)). Web engineering and site templates moved to [Students-of-Local/kolbe](https://github.com/Students-of-Local/kolbe) (`kolbe-web`). Third-party
code and fonts are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and the details in [LICENSING.md](LICENSING.md).
