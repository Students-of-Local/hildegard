# Master Explainer, Documentary, and Editorial Motion Styles

Production blueprints for building cinema-grade educational, documentary, engineering, and historical videos programmatically with Hildegard. Pair every visual lane below with General American English SOTA narration via **hildegard-sound** (`--engine auto --accent en-US`), a loudness-checked programmatic music bed via **hildegard-music**, and sample-accurate editorial SFX via **hildegard-music**.

## 1. Visual rhythm & non-negotiables (every archetype)

- **Zero static slides:** trigger a purposeful visual change (camera push, unit maneuver, equation morph, highlight pulse, cutaway layer, or beat cut) every **1.5 to 3.0 seconds**.
- **Narration cadence:** write for the ear at **145 to 165 words per minute** in natural General American English. Run the **hildegard-sound** pronunciation audit (`--audit-pronunciation`) first so zero technical acronyms, foreign names, historical battles, units, or math symbols are mispronounced.
- **Audio-visual lock:** every visual transition gets a subtle frame-locked SFX hit (`map_slide`, `data_tick`, `whoosh`, `battle_clash`, `chapter_gong`, `bubble_pop`), ducking music to `-18` to `-22 dB` under speech with final broadcast loudness at `-14 LUFS` / `-1 dBTP`.
- **Deterministic frames:** every HTML/Canvas/SVG/WebGL builder exposes `window.render(t)` and `?t=<seconds>` so `render_web.mjs` captures jitter-free 60fps PNG sequences at 1080p or 4K.

## 2. Seven master production archetypes

| Archetype | Reference craft bar | Primary Hildegard route | Palette & camera grammar | Music & SFX pairing |
| --- | --- | --- | --- | --- |
| **Tactical battle & geopolitical maps** | Kings and Generals, HistoryMarche, Epic History TV | `scripts/build_battle_map.mjs` (`parchment` or `slate`), `render_web.mjs` | Topographic relief contours, rivers/cities, NATO infantry/cavalry/artillery blocks gliding along cubic Bezier maneuver paths, dashed flanking arrows, clash rings, phase HUD | `war_room_march.json` + `map_slide`, `battle_clash`, `data_tick`, `chapter_gong` |
| **Math, physics & visual proofs** | 3Blue1Brown, Physics and Animation | `scripts/build_math_proof.mjs` (or Manim CE when installed) | Deep slate canvas (`#0c1017`), smooth linear/nonlinear grid morphing, color-coded basis vectors (`#58c4dd`, `#fc6255`, `#ffff00`, `#83c167`), progressive visual intuition before formal equations | `math_contemplation.json` + `data_tick`, `ui_click` |
| **3D engineering & silicon cutaways** | Branch Education, Eugene Khutoryansky | **hildegard-3d** (Blender 5+ / optional warm Baku `ba` daemon) or Three.js WebGL | Exploded mechanical/PCB/transistor assemblies, glowing emissive signal/current/EM-field streamlines, smooth macro camera fly-throughs, floating hairline leader callouts | `explainer_pulse.json` or `math_contemplation.json` + `whoosh`, `data_tick` |
| **Atmospheric 3D investigative docs** | fern, Chuppl | **hildegard-3d** (Blender volumetric fog + stylized low-poly lighting / Baku `ba`) + `build_launch_reel.mjs` / `build_explainer.mjs` | Moody rim-lit environments, slow dolly pushes, animated dark-mode evidence cards/maps/headlines, sharp cold-open hook in first 8 seconds | `investigative_noir.json` + `chapter_gong`, `impact_hit`, `data_tick` |
| **Geometric flat-vector science & AI** | Kurzgesagt, Rational Animations | `build_explainer.mjs`, `motion.py`, `build_particles.mjs` | Saturated jewel tones with soft directional light, clean geometric rigs, spring-damped squash/stretch, dense visual metaphors, tight data-chart morphs | `explainer_pulse.json` + `bubble_pop`, `whoosh`, `data_tick` |
| **Minimalist & comedic storytelling** | CGP Grey, OverSimplified | `motion.py` + bold high-contrast SVG iconography | Ruthless word economy, instant icon/character reaction pops, animated political borders, crisp comedic beat stings, zero decorative clutter | `explainer_pulse.json` (light) + `bubble_pop`, `ui_click`, `map_slide` |
| **Archival photo & primary-source docs** | Ken Burns | `lss search --sources archives|assets|broll` + `motion.py` slow Ken Burns pan/zoom curves | High-res primary photographs, maps, and letters on unhurried 6-10s linear/ease pan-and-zoom moves, subtle period ambience underneath, dignified unhurried pauses | `archival_pastoral.json` + `map_slide`, `page_turn`, `chapter_gong` |

## 3. Blender + Baku (`ba`) 3D cinema workflow

For Branch Education cutaways, Eugene Khutoryansky EM-field visualizations, and fern volumetric environments:
- Check `command -v ba` first: when Baku (`anomalyco/baku`) is installed, run a warm headless Blender session (`ba --session <job>`) for multi-round look-dev, exact snapshots/rollback, and isolated GPU Cycles/EEVEE workers without cold-starting Blender every pass.
- When `ba` is not installed, run deterministic `blender --background --python scene.py` scripts with 16-sample draft contact sheets before final high-sample renders.
- Always grade exported 3D assets with **hildegard-3d**'s strict mesh review and render an 8-frame contact sheet with **hildegard-film** before full video encoding.
