# Model-tiered creative workflows and hooks

Hildegard scales across three model capability tiers so a 1.7B local model, a 35B MoE model, and a frontier model all produce checked, publication-grade creative work without stalling or shipping slop. When running from the Hildegard repository, set `HILDEGARD_TIER=small|medium|frontier` for the repository's pre/post enforcement hook (`hooks/hildegard_hook.py`) so the guard tailors its hand-holding automatically.

## 1. Tier routing matrix

| Tier | Typical models | Primary path | Context budget | Hook behavior |
| --- | --- | --- | --- | --- |
| **Small** (`1B` to `9B`) | `LFM3-1.7B`, `Qwen3-4B`, `LFM2.5-8B` | Emit compact 10-25 line JSON specs into the routed skill's zero-CDN builders (**hildegard-design**, **hildegard-motion**, **hildegard-video-edit**, **hildegard-sound**). Never hand-code 200+ lines of raw HTML, Canvas, or multi-stream FFmpeg filter graphs. | Load only the 1 routed skill + 1 JSON schema example. Keep system prompts lean. | Blocks unbounded `lavfi` FFmpeg graphs; runs design checks on every written `.html` or logo `.svg`; nudges back to JSON builders if raw HTML exceeds 120 lines. |
| **Medium** (`14B` to `35B` / fast MoE) | `Qwen4-35B-A3B`, `DeepSeek-V4.1-Flash` | Combine JSON builders with customized templates, `lss` open-licensed asset sourcing (**hildegard-video-edit**), offline Kokoro narration (**hildegard-sound**), 4-layer mastered audio, and 2-3 render-inspect-fix rounds. | Load the routed skill + 1-2 craft references. | Blocks unbounded `lavfi` FFmpeg graphs; checks every `.html` / logo `.svg` write; reminds agents to measure video/audio exports and inspect a contact sheet. |
| **Frontier** | `Gemini 4 Neon`, `GPT-6.3 Astra` | Full first-principles studio craft: custom WebGL2 raymarched SDF shaders and Rust renders (**hildegard-motion**), Blender cinema rigs (**hildegard-3d**), bespoke multi-section sites (**hildegard-design** and **hildegard-web**), 4-5 round blind pairwise hillclimbing (**hildegard-loop**), and orchestrating Small/Medium workers on bounded JSON specs. | Full routed skill + craft references as needed. | Same mechanical safety & verification floor (Infinite-FFmpeg-Guard, design/video/audio checks) with zero creative hand-holding friction. |

## 2. Small-model hand-holding playbook (`1B` to `9B`)

Small models fail when asked to freehand 300 lines of HTML, Canvas2D, CSS tokens, or multi-stream FFmpeg filters. They hit frontier-grade output when they output **one small JSON object** and let each skill's deterministic engine handle layout, typography, animation math, color grading, and `-14 LUFS` audio mastering:

1. **Websites, posters, and multi-section interactive showcases:** Open **hildegard-design**, write one compact JSON spec (`mode: "site" | "poster" | "showcase"`), run its editorial builder, and pass its HTML design check.
2. **Editorial data explainers, kinetic launch films, 3D particle morphs, and voxel sprite-stack dioramas:** Open **hildegard-motion**, write a compact JSON beat/object spec for the matching zero-CDN builder, render deterministically, and inspect the 8-frame contact sheet.
3. **Beat-locked clip montages:** Open **hildegard-video-edit**, write a short beat list JSON with finite `"flash": true` cut accents instead of raw `ffmpeg -filter_complex`, and pass its video check.
4. **Studio narration and 4-layer audio:** Open **hildegard-sound** for offline Kokoro voice synthesis, broadcast EQ, room tone, sidechain-ducked ambient score, procedural SFX, and two-pass `-14 LUFS` mastering.

## 3. Medium-model guided composition playbook (`14B` to `35B` / fast MoE)

1. Start from the closest JSON builder or template in the routed skill, then run 2 to 3 visual critique passes on the contact sheet or screenshots (`1440px` desktop and `390px` mobile for web).
2. Source open-licensed public-domain or CC0 footage and artwork locally with `lss` (**hildegard-video-edit**) before synthesizing placeholder stills.
3. Always pair video renders with narrated voice and 4-layer mastered audio (**hildegard-sound**), then verify loudness, true peak, cuts, and sync before delivering.

## 4. Frontier studio & orchestration playbook

1. Build bespoke visual systems when the brief exceeds preset JSON builders: single-function WebGL2 SDF shaders, Blender volumetric/architectural rigs (**hildegard-3d**), custom Rust video pipelines (**hildegard-motion**), or custom editorial pages.
2. Run 4 to 5 studio critique passes (structure -> typography/contrast -> motion/pacing -> surface polish -> determinism and blind pairwise voting in **hildegard-loop**).
3. Delegate repetitive structured specs (data beats, dossier cards, localized variants) to Small or Medium models via Hildegard's JSON schemas, then gate every output mechanically with `python3 -B hooks/hildegard_hook.py --check` (when running from the Hildegard repository).
