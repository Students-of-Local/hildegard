# Choosing motion for an explainer

Choose the technique that makes the claim easier to check. These are optional examples.
Keep the user's language, existing footage, requested camera treatment, audio and model controls.
For a full narrated essay, use the narrated films lesson in the film skill if available.

## 1. Set the pace from the material

- Hold a map, quote or diagram until a first-time viewer can locate and read the relevant detail.
  In a rapid montage, try changes every 1.5 to 3 seconds. Remove moves that interrupt a comparison.
- If an English scratch read helps, try 145 to 165 words per minute. Time the final edit to
  the actual performance. The sound skill offers `--engine auto --accent en-US` for requested
  American English and `--audit-pronunciation` to find words to check by ear.
- Mark a few audible events. Use silence where the audience needs to think. Try `map_slide`,
  `data_tick`, `whoosh` or `bubble_pop` only when they clarify an action. Duck by ear under
  speech. Measure the delivery against its destination. A web preview might start at -14 LUFS
  and -1 dBTP. Keep any supplied delivery target.
- For deterministic web renders expose `window.render(t)` and `?t=<seconds>` where supported.
  Match the requested frame rate and resolution. Inspect the encoded result at playback size.

## 2. Eight master production archetypes

| Archetype | Reference craft bar | Primary Hildegard route | Palette & camera grammar | Music & SFX pairing |
| --- | --- | --- | --- | --- |
| **Illustrated historical documentaries** | The Armchair Historian, LEMMiNO, Vox, Johnny Harris | `scripts/build_doc_scene.mjs` (`chapter_card`, `parallax`, `tilted_map`, `split_panel`, `archival_doc`) -> `render_web.mjs`, gated by `HG/hildegard-film/scripts/check_documentary.py` | `2.33:1` CinemaScope (`1920x822`) or `2:1` Univisium; unified bande-dessinee ink + cel-shaded art bible, multi-plane 2.5D parallax with rack focus & live particles, diagonal graphic-novel split panels, 3D perspective-tilted maps with expanding territory & upright pawns, tilted archival highlight sweeps | `war_room_march.json` or `investigative_noir.json` + silence drops, `map_slide`, `battle_clash`, `page_turn` |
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
