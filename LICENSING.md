# Licensing

Copyright 2026 Students of Local and Hildegard contributors.

- **Skills, scripts and tests** are licensed under the **GNU Affero General Public License v3.0 only**
  ([LICENSE](LICENSE)). That covers everything not listed below, including `skills/`, `tools/`, `scripts/`, `test/`,
  `evals/` and `local-studio/`.
- **Third-party code and fonts** are listed with their licenses in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
  Regenerate it with `node scripts/notices.mjs`. Hildegard Sans, a font of the site, is a subset of Source Sans 3,
  renamed as its Reserved Font Name requires.

Web engineering, responsive site templates, and software craft moved to
[Students-of-Local/kolbe](https://github.com/Students-of-Local/kolbe) (`kolbe-web`, where the site templates and
`tokens.css` retain Apache-2.0).

The skills tell an agent how to use programs that are not part of this repository, such as FFmpeg, ImageMagick,
OpenSCAD and Blender. You install them yourself, and they stay under their own licenses. Model weights are never
included: a skill that uses a model names it, and you accept that model's license from its publisher.

The Hildegard app (its server, studio, desktop shell, voice engine and ComfyUI nodes) was removed in 0.2.0. Its
licensing is in the history of this file and in the releases that shipped it.
