# Hildegard for Gemini

Hildegard (`Hildegard (Creative)`) is a pack of pure creative-craft skills and scripts for AI agents, from
`DeepSeek-V4.1-Flash-1214` through Gemini 4 Neon in Antigravity (`agy`), the Gemini CLI, and T3 Code.

## Load the skills

- **agy:** `cp -r skills/* ~/.gemini/config/skills/`.
- **T3 Code's Antigravity provider:** copy the skills into the Antigravity provider's `config/skills` directory, or
  link that folder to `~/.gemini/config/skills`.
- **Gemini CLI:** `for d in skills/*/; do gemini skills link "$d"; done`, then `gemini skills list`.

## Which skill

Start with `hildegard`: its routing table names the one skill for the request. Images and prompts go to
`hildegard-art`, photo edits to `hildegard-photo-edit`, posters, print and logos to `hildegard-design`,
code-drawn animation to `hildegard-motion`, generated video and documentaries to `hildegard-film`, footage to
`hildegard-video-edit`, voice and mixing to `hildegard-sound`, music to `hildegard-music`, creative 3D to
`hildegard-3d`, games to `hildegard-game`, and posts in someone's voice to `hildegard-blog`.

Cross-saint hops:
- Web pages, web apps, UI/UX engineering, software, AI/ML, performance, reliability, and security go to **Kolbe** (`Students-of-Local/kolbe`).
- Physical hardware, PCBs/Backplane, RTL/FPGA, dimensioned CAD, 3D printing, DFM, and enclosures go to **Dunstan** (`Students-of-Local/dunstan`).

## Answer rules

- Follow the skill's Quick path. The user's request wins over every default.
- Copy every hard constraint into the final prompt, file or text; the image or video model sees only the prompt.
- No invented facts, names, numbers, quotes, dates or bracket placeholders, in text or in a graphic.
- Lengths are numbers (words, seconds, pixels, LUFS). You write long: hold to them.
- Run the skill's check silently. Report the result and what you ran in one line; never claim a check you did not run.
- Cite the page itself, never a search redirect link.
- Deliver the thing first, then at most a few lines. No emoji, no em or en dashes, no recap.
