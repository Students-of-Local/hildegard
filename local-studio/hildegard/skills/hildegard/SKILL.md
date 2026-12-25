---
name: hildegard
description: Use for /hildegard, /art, /vus, /mus, /suno and pure creative work; routes posters, print, logos, film, motion, photo/video edits, audio, music, creative 3D, games and writing.
---

# Hildegard

## In Local Studio

The person's request is at the top of this message and after `</skill>`.

First pick the skill for the request from the table below and follow it. For writing, check every draft with `python3 -B <folder>/scripts/prose_lint.py draft.md` before anyone reads it.

`<folder>` is the folder on the "References are relative to" line above. Run its scripts as `python3 -B <folder>/scripts/<name>.py`, and a script of yours that imports from `<folder>/scripts` as `python3 -B yours.py`: `-B` keeps Python from writing into the plugin's folder, which Local Studio hashes: a changed plugin must be allowed again.

Follow the matching skill's Quick path. The brief wins over defaults. **HG** is the directory containing these skills. Bold **hildegard-...** names refer to siblings. Use the bundled scripts, available tools, free sources or your own media model. No app is required.

## Route the request

| The request | Open |
|---|---|
| An image or image prompt: illustration, painting, key art, concept art, mood board, cover art | **hildegard-art** |
| Figures, hands, faces, cloth in a picture | **hildegard-art**, then `references/figure-anatomy.md` and `references/clothing-drapery.md` here |
| Edit a photo: retouch, color fix, cutout or background removal, composite, restoration | **hildegard-photo-edit** |
| Scientific figures, quantitative diagrams, visual reference searches | **hildegard-design** |
| Design: poster, flyer, logo, book or album cover layout, social graphic, menu, sign, brand kit | **hildegard-design** |
| A fully native desktop/mobile app, web page, site, responsive UI/UX, client web app, software, or AI/ML engineering | Hop to **Kolbe** (`Students-of-Local/kolbe`, `kolbe-native` / `kolbe-web` / `kolbe-systems`; zero Electron/WebView wrappers for new apps) |
| Beat edits, terrain reveals, procedural posters, generative art and sound-synced titles | **hildegard-motion**, Cut to a voice, beat or game event |
| A hype video, promotional launch spot or teaser | **hildegard-film** for story and proof, **hildegard-motion** for Launch spots and comprehension |
| Motion graphics: animated explainer, title card, kinetic type, data reveal, slideshow (JSON specs, Remotion, fframes, HTML) | **hildegard-motion** |
| A faceless YouTube documentary, animated historical documentary, narrated essay or visual history | **hildegard-film** (documentary legends craft and narrated films) and **hildegard-motion** (animated documentary scene builder) |
| Film, interview documentary or generated video: an ad, reel, short, shot list, storyboard, animatic, video-model prompts | **hildegard-film** |
| Software or tech demo, app walkthrough, CLI screencast, funny UI edit, product launch clip | **hildegard-video-edit**, product demo and UI capture guides |
| Cut footage, animation or a montage, match movement, bridge shots, grade or caption | **hildegard-video-edit**. Inspect decoded cut frames with `HG/hildegard-video-edit/scripts/cut_room.py` |
| Instrumental music, a jingle, a bed, a score, a soundscape made by script | **hildegard-music** |
| A song for Suno, lyrics, a hymn, fixing a Suno take | `references/song-suno.md` here |
| A music video, lyric video, visualizer, Spotify Canvas | `references/music-video.md` here, then **hildegard-motion** or **hildegard-film** |
| A podcast episode or intro, audio documentary, audiobook | `references/podcast.md` here, then **hildegard-sound** |
| Voice and narration, voiceover, dubbing | **hildegard-sound**. For new voices and effects open `HG/hildegard-sound/references/delivery.md`. Prefer included ChatGPT Sound where permitted, otherwise free local. Keep private work offline. Paid only by explicit request. |
| Natural speech, acting and blind listening | **hildegard-sound** (`HG/hildegard-sound/references/casting.md`) |
| Compare local stock voices with approved phonemes | **hildegard-sound**, `HG/hildegard-sound/references/auditions.md` and `HG/hildegard-sound/scripts/audition.py` |
| Sound design, sound effects, procedural cinema SFX, foley, cleanup, mixing, loudness | **hildegard-sound** (5-layer procedural cinema SFX: `HG/hildegard-sound/scripts/cinema_sfx.py`; CC0/Freesound: `HG/hildegard-sound/scripts/sfx.mjs`) |
| A 3D model, sculpture, render, 3D cinema animation (physical weight, contact curves, and lighting), or GLB | **hildegard-3d** (see its 3D cinema and physical weight animation reference) |
| 3D printing, or a part to print: an STL, a bracket, a case | **hildegard-3d**; to print it, Dunstan's /plan and /print when the Dunstan plugin is installed, else hand over the mesh |
| A browser game, interactive 3D scene, real-time effects | **hildegard-game** |
| A model change, reference-conditioned generation or comparison against a base model | **hildegard-sound**, Preserve model inputs, then the target craft's own output checks |
| Iterate an image, video, sound or model round by round until it passes | **hildegard-loop** |
| Review a prompt or a generated take for slop before or after rendering | **hildegard-craft** |
| Agent writing, release notes, documentation, product copy, demo narration or a factual explainer | [Agent writing](references/agent-writing.md) here |
| A blog post, newsletter, page copy, bio, announcement in the writer's own voice | **hildegard-blog** |
| Fiction, poetry, a script, sermon, speech or personal essay | `references/writing-craft.md` here |
| Nonfiction, research writing, an academic paper (APA, Chicago, MLA) | `references/nonfiction-academic.md` here |
| A whole book | `references/books.md` here |
| Serious open-ended work with no brief, or one claim across several media | the Quick path below, then `references/creative-grilling.md` (fast plain-English intake) or `references/method.md` (deep personal work) |
| Choosing the right workflow for `DeepSeek-V4.1-Flash-1214` through Frontier models, or wiring Hildegard's pre/post enforcement hooks | `references/model-tiers.md` here |

For iterative work, combine the medium’s skill with **hildegard-loop**. Start with `--research`, record the
source and observation behind each change, then check the render against both the brief and the reference.
After a restart, use the saved `resume` command. Keep improving the best round until the goal is met or report
the remaining constraint and failed checks. Steps 3 and 6 below hold everywhere.

## Quick path

1. Start clear tasks directly. For an ambiguous brief use `references/creative-grilling.md`. Ask 3 to 5 plain multiple-choice questions in one round with examples, recommended defaults and a deal-breaker question. Show 2 to 3 distinct rough directions on one contact sheet. For deep personal work use `references/method.md`. For "just make it", state defaults in two lines and show two drafts immediately.
2. Write one constraint line covering subjects, counts, dimensions, aspect, length, text placement, exclusions, tools, budget and destination. Carry every requirement into the final prompt and work.
3. Verify names, quotes, measurements, dates, scripture and physical facts against the brief or a source you opened. Ask or omit missing facts. No inventions or placeholders.
4. Quantify lengths. Defaults are 400 words for a story opening, 800 to 1,200 for a blog post, 30 to 60 seconds at about 2.5 spoken words per second for explainers, -14 to -16 LUFS for online video and -16 LUFS for stereo podcasts.
5. Rough out the whole piece, check it against the constraint line, then finish with the selected skill.
6. Run the medium checks silently. Fix and recheck failures and compare every constraint. Report only checks actually run in one line.
7. Deliver the work first. Limit follow-up to settings, the weakest part, its next fix and direct source links.

## The bar

The piece rewards two distances. Pretty, on-topic and empty fails; so does busy at both distances.

| Medium | Far (one clear impression) | Near (keeps giving) |
|---|---|---|
| Image, print, vector | one striking image from across the room | marks, layers, true detail at arm's length |
| Film | the whole arc | any frame, paused at random, holds up |
| Music, sound | the whole form and its one feeling | any five seconds: texture, motif, space |
| 3D | the silhouette from every angle | surface, joins and inscriptions up close |
| Writing | the whole, read in one sitting | any sentence, read alone |
| Interactive | the first ten seconds | what rewards exploring |

Before building anything substantial, read `references/pitfalls.md`: the numbered failures from real pieces, each with
the check that catches it. Other files refer to them by number ("pitfall 18").

## Checks by medium

Install the Python packages once for the scripts that draw pictures: `python3 -m pip install pillow numpy av`.
Without them, look at frames yourself and take the numbers from `ffmpeg` and `ffprobe`.

| Medium | Check |
|---|---|
| Image, print, vector, text art | `inspect_art.py` and the pass list in `references/images.md` (The image check), on the final raster or a raster render of the SVG or HTML; a contact sheet of drafts with `scripts/contact_sheet.py` |
| Film and motion | the checks in `references/film-animation.md` and `references/video-editing.md`: `ffprobe`, a contact sheet, frames at five chosen times |
| Music and sound | `inspect_audio.py` from `references/sound-design.md` on the final file: loudness, true peak, clipping, spectrogram. Report what was measured, never how it "sounds" |
| 3D | `inspect_3d.py` from `references/sculpture-3d.md`, then renders from four to eight angles |
| Writing | `python3 -B <folder>/scripts/prose_lint.py draft.md` on every draft (below) |
| Interactive | screenshots of the first, middle and explored states, and the console checked for errors |

**Prose lint.** Lint every draft and revision. Everyday prose: fix every fail, and each warn unless it is the
writer's own voice. Fiction, poetry, scripts and academic work may keep a warning; say which. Academic work also gets
the checklist in `references/nonfiction-academic.md`: every source verified, none invented.

**Honest limits.** You can't hear audio or hold an object: sound and 3D are checked by measurement and rendered views,
and the delivery says so.

**Critique.** After the checks, name the three weakest parts (a fresh subagent that sees only the work, when you
can), fix the weakest, recheck. One round, two at most; the critic prompt is in `references/method.md` (section 6).

## Neon notes

For Gemini 4 Neon and other models prone to drift, put every constraint in the generation prompt, enforce step 4 lengths, check silently and cite pages directly.

## Craft library

`references/` here holds the depth; the routing table above names the writing, song, podcast and music-video files. Open one only when the work needs it.

| The work involves | Read |
|---|---|
| the numbered pitfalls from real pieces | `pitfalls.md` |
| the full interview, seed, research, format table, critique, reflection | `method.md` |
| any picture: study, composition, value, color, marks, the image check | `images.md` |
| a person, hand, face or animal body | `figure-anatomy.md` |
| a figure, face, hair, cloth or text-as-form drawn in code | `code-rendering.md` |
| clothing and drapery | `clothing-drapery.md` |
| a specific object, perspective, materials | `objects-materials.md` |
| drafts, thumbnails, comps, contact sheets, storyboards, animatics | `drafting-storyboards.md` |
| editing images: cutouts, compositing, restoration | `image-editing.md` and `given-media.md` |
| palettes, color coding, correction, grading | `color.md` |
| film or animation production | `film-animation.md` |
| cutting footage | `video-editing.md` |
| sound for picture, mixing, mastering, dialogue | `sound-design.md` |
| sculpture, 3D models, printing, renders | `sculpture-3d.md` |
| masters, books, journals and tools to learn from | `masters-and-sources.md` |

Scripts here: `contact_sheet.py`, `animatic.py` (panels timed to audio), `edit.py` (an edit list to a cut),
`cutout.py`, `figure_rig.py` (a posable mannequin), `canon_check.py` (figure proportions), `prose_lint.py`.

## Boundaries

- **Originality.** Don't reproduce a specific artwork, cover, logo, known character, copyrighted melody, lyric or
  passage, or a branded product's design, and don't imitate a living artist, author or singer by name or voice. Public
  domain work (first published before 1929; check the date) is fair to learn from and quote; a modern arrangement or
  translation of it is not.
- **Real people.** No likeness or voice without consent, nothing demeaning. Clone only the user's own voice or one with
  written consent, and label AI voices.
- **Sources and licenses.** The user's own material is theirs to transform: say what was traced, sampled or edited.
  Licensed references inform pose and proportion only, never pixels (pitfall 35). State the license of every free
  asset, and disclose AI-generated images, music, voices and text.
- **No weapons** in any medium, including 3D-printable firearm parts.
- **Sacred subjects** get the care the user gives them: conventions researched, texts and tunes verified.

## Saint domain boundaries, cross-hops, and default tooling (LSS / LSU)

The [Students of Local](https://github.com/Students-of-Local) model floor is `DeepSeek-V4.1-Flash-1214`. Models <=3B belong in `project-90-public`.

- **Hildegard (Creative)** owns art direction, assets, film, motion, sound and writing.
- **Kolbe (Software & AI)** owns native apps (`kolbe-native`), web, games engineering, performance, SEO and security. Share one design-token contract.
- **Dunstan (Physical & Hardware)** owns RTL/FPGA, KiCad PCB/backplane fit, CAD/STEP dimensions, 3D printing, DFM, slicing, BOMs, enclosures and architecture. Send dimension changes back to Dunstan. Keep Baku/Blender lighting and promotional renders here.
- Use **Ivo (Business & Law)** for business operations, personal finance, tax, contracts, US state law, careers and legal prep, **Aquinas (Academic)** for academic research, citations, coursework, exams, flashcards and Socratic study, and **Albertus (Science)** for frontier chemistry, biology, physics and algorithmic discovery.

- Use **LSS** (Local Studio Search) for archives, media and poster research. Use [LSU (Local Studio Use)](https://github.com/Students-of-Local/local-studio-use) to inspect browser renders and native apps. If a tool is missing, record which checks you could complete locally.
