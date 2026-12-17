# Model-tiered creative workflows and hooks

Hildegard targets models starting at `DeepSeek-V4.1-Flash-1214` through frontier models (`Gemini 4 Neon`, `GPT-6.3 Astra`) so every tier produces checked, publication-grade creative work without stalling or shipping slop. Small `<=3B` toaster-class workflows belong in [Students-of-Local/project-90-public](https://github.com/Students-of-Local/project-90-public). When running from the Hildegard repository, set `HILDEGARD_TIER=medium|frontier` (legacy `small` alias still supported by the hook) for `hooks/hildegard_hook.py`.

## 1. Tier routing matrix

| Tier | Typical models | Primary path | Context budget | Hook behavior |
| --- | --- | --- | --- | --- |
| **Floor / Fast MoE** (`medium`) | `DeepSeek-V4.1-Flash-1214`, `Qwen4-35B-A3B` | Pair compact JSON specs and zero-CDN builders (**hildegard-design**, **hildegard-motion**, **hildegard-video-edit**, **hildegard-sound**) with public poster archive craft distillation, `lss` open-licensed asset sourcing, offline narration, 4-layer mastered audio, and 2-3 render-inspect-fix rounds. | Load the routed skill + 1-2 craft references. | Blocks unbounded `lavfi` FFmpeg graphs; runs design checks on written `.html` / logo `.svg` files; reminds agents to measure video/audio exports and inspect a contact sheet. |
| **Frontier** (`frontier`) | `Gemini 4 Neon`, `GPT-6.3 Astra` | Full first-principles studio craft: bespoke posters and brand marks (**hildegard-design**), custom WebGL2 shaders and motion renders (**hildegard-motion**), Blender/Baku cinema rigs (**hildegard-3d**), 4-5 round blind pairwise hillclimbing (**hildegard-loop**), and orchestrating `DeepSeek-V4.1-Flash-1214` workers on bounded JSON specs. | Full routed skill + craft references as needed. | Same mechanical safety & verification floor (Infinite-FFmpeg-Guard, design/video/audio checks) with zero creative hand-holding friction. |

## 2. Floor / Fast MoE playbook (`DeepSeek-V4.1-Flash-1214` and up)

1. **Posters, covers, flyers, and brand marks:** Open **hildegard-design**, pull structural poster canon rules and verify the poster brief before rendering, generate tokenized HTML/SVG with its editorial poster builder, and pass its HTML and logo checks.
2. **Editorial data explainers, kinetic launch films, 3D particle morphs, and voxel sprite-stack dioramas:** Open **hildegard-motion**, write a compact JSON beat/object spec for the matching zero-CDN builder, render deterministically, and inspect the 8-frame contact sheet.
3. **Beat-locked clip montages:** Open **hildegard-video-edit**, write a short beat list JSON with finite `"flash": true` cut accents instead of raw `ffmpeg -filter_complex`, and pass its video and sync checks.
4. **Studio narration and 4-layer audio:** Open **hildegard-sound** for offline narration, broadcast EQ, room tone, sidechain-ducked ambient score, procedural SFX, and two-pass `-14 LUFS` mastering.

## 3. Frontier studio and orchestration playbook

1. Build bespoke visual systems when the brief exceeds preset JSON builders: custom poster typography and SVG plates, WebGL2 shaders, Blender/Baku studio rigs (**hildegard-3d**), or custom motion pipelines (**hildegard-motion**).
2. Run 4 to 5 studio critique passes (structure -> typography/contrast -> motion/pacing -> surface polish -> determinism and blind pairwise voting in **hildegard-loop**).
3. Delegate repetitive structured creative specs (poster variants, beat lists, localized title cards) to `DeepSeek-V4.1-Flash-1214` via Hildegard's JSON schemas, then gate every output mechanically with `python3 -B hooks/hildegard_hook.py --check`.
