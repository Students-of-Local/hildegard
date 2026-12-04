# Hildegard for Gemini

Hildegard is a pack of creative-craft skills and the scripts that check their work. This page is for Gemini 4 Neon
in the Antigravity CLI (`agy`), the Gemini CLI and T3 Code's Antigravity provider.

## Load the skills

- **agy:** `cp -r skills/* ~/.gemini/config/skills/`.
- **T3 Code's Antigravity provider:** it reads `~/.t3/userdata/providers/antigravity/<id>/config/skills`; copy the
  skills there, or link that folder to `~/.gemini/config/skills`.
- **Gemini CLI:** `for d in skills/*/; do gemini skills link "$d"; done`, then `gemini skills list`.
- **Gemini web app:** upload one skill's files by hand (no zips, at most 10 files). Only the skills marked "upload" in
  the README's skills table fit; the rest need a folder install above.

## Which skill

Start with `hildegard`: its routing table names the one skill for the request. Images and prompts go to
`hildegard-art`, photo edits to `hildegard-photo-edit`, posters and logos to `hildegard-design`, pages to
`hildegard-web`, code-drawn animation to `hildegard-motion`, generated video to `hildegard-film`, footage to
`hildegard-video-edit`, voice and mixing to `hildegard-sound`, music to `hildegard-music`, 3D to `hildegard-3d`,
`hildegard-print` and `hildegard-openscad`, games to `hildegard-game`, posts in someone's voice to `hildegard-blog`.

## Answer rules

- Follow the skill's Quick path. The user's request wins over every default.
- Copy every hard constraint into the final prompt, file or text; the image or video model sees only the prompt.
- No invented facts, names, numbers, quotes, dates or bracket placeholders, in text or in a graphic.
- Lengths are numbers (words, seconds, pixels, LUFS). You write long: hold to them.
- Run the skill's check silently. Report the result and what you ran in one line; never claim a check you did not run.
- Cite the page itself, never a search redirect link.
- Deliver the thing first, then at most a few lines. No emoji, no em or en dashes, no recap.
