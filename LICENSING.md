# Licensing

Copyright 2026 Donovan Baney and Hildegard contributors.

- **Skills, scripts and tests** are licensed under the **GNU Affero General Public License v3.0 only**
  ([LICENSE](LICENSE)). That covers everything not listed below, including `skills/`, `tools/`, `scripts/`, `test/`,
  `evals/` and `local-studio/`.
- **The site templates and their design tokens** in the web skill (`skills/hildegard-web/templates/` and
  `skills/hildegard-web/references/tokens.css`, and their copies in `local-studio/hildegard/`) are licensed under the
  **Apache License 2.0** ([LICENSE-APACHE](LICENSE-APACHE)), as each file's SPDX line says, so a site built from one
  can carry any license.
- **Until the rest of the app is deleted** in this release's series of changes, its remaining folders keep their
  licenses: `presets/`, `packages/presets/` and `comfy-nodes/` are under the **Apache License 2.0**
  ([LICENSE-APACHE](LICENSE-APACHE)), and so is `voice-engine/`, with its own copy in `voice-engine/LICENSE`. Its
  speaker check follows Chatterbox's encoder (MIT), whose notice is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Third-party code and fonts** are listed with their licenses in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
  Regenerate it with `node scripts/notices.mjs`. Hildegard Sans, a font of the site, is a subset of Source Sans 3,
  renamed as its Reserved Font Name requires.

The skills tell an agent how to use programs that are not part of this repository, such as FFmpeg, ImageMagick,
OpenSCAD and Blender. You install them yourself, and they stay under their own licenses. Model weights are never
included: a skill that uses a model names it, and you accept that model's license from its publisher.

The Hildegard app (its server, studio, desktop shell, voice engine and ComfyUI nodes) was removed in 0.2.0. Its
licensing is in the history of this file and in the releases that shipped it.
