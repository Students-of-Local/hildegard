# 3D Cinema, Physical Weight, and Procedural SFX Craft

First-principles production craft for solo and agent-built 3D cinema, hard-surface action, architectural tours, mechanical cutaways, and atmospheric animated shorts using Blender 5+ (with optional warm Baku `ba` sessions), **hildegard-sound** (5-layer procedural SFX and 4-layer cinema mix), and **hildegard-film** video checks. Extrapolate these physical laws to any subject, era, or genre.

---

## 1. Weight, Momentum, and Contact Physics (Eliminating Floaty 3D)

Floaty, weightless 3D motion comes from symmetric default ease curves and ungrounded contacts. Real physical weight obeys four universal laws:

1. **Asymmetric impact curves (Anticipate -> Snap -> Absorb -> Settle):**
   - **Recoil, impacts, and heavy strikes:** Reach peak displacement in **2 to 3 frames** at 24 fps (`80-125 ms`), then recover with heavy overdamped follow-through over **8 to 14 frames** plus a subtle counter-settle. Avoid symmetric sine easing on kinetic events.
   - **Grounded contacts:** Plant feet, wheels, and props with **zero surface slip**. Compress mass downward (`2-4 cm` over 2 frames) on heavy landings, emit dust/sparks at the exact contact frame, and trigger a brief damped camera micro-impulse (`1.5-3 px`) only on massive physical impacts.
2. **Coiled silhouette holds:**
   - Before explosive motion (a breach, launch, leap, or strike), hold a legible coiled silhouette for **6 to 12 frames** (`0.25-0.5 s`) so the viewer reads the weight before release.
3. **Secondary physical lag:**
   - Cloth, cables, straps, ejected casings, smoke plumes, and debris lag behind primary rigid-body impulses by **2 to 5 frames** with conserved angular momentum.
4. **Visual storytelling first:**
   - Let posture, framing, timing, and diegetic sound carry meaning before adding exposition dialogue.

---

## 2. Cinema Framing, Lens Compression, and Action Cuts

- **Framing & shutter:** Match aspect ratio to the work (`2.39:1` CinemaScope `1920x804` for widescreen cinema, `2:1` Univisium `1920x960` for investigative drama, `16:9` standard) at **24 fps** with `180 deg` motion blur (`0.5` shutter).
- **Intentional lens shifts:**
  - **Monumental scale (`24mm-32mm` low angle):** Shoot from below waist height looking upward to make architecture, machinery, or figures loom with mass.
  - **Tactile tension (`75mm-135mm` telephoto, `f/2.0-f/2.8`):** Compress foreground/background depth and isolate hands, mechanisms, expressions, and sparks in shallow focus.
- **Motivated camera moves only:** Prefer locked frames, slow controlled dolly/track (`1-3%` drift), or physics-driven impact impulse. Never add continuous random handheld noise.
- **Cut on kinetic peaks:** Cut 1-2 frames before or directly on peak impact into the reaction angle so edits feel physical and seamless.

---

## 3. PBR Micro-Surface Variation & Chiaroscuro Lighting

Plastic-looking renders happen when materials have uniform roughness and flat omnidirectional ambient light:

1. **Layered PBR roughness and wear:**
   - Modulate `Roughness` (`0.18-0.72`) and micro-`Bump` with multi-scale procedural noise, ambient-occlusion crevice darkening, and bevel/pointiness edge wear along sharp corners and moving seams.
   - Ground objects in their environment with directional grime, heat discoloration, oxidation, or dust accumulation.
2. **Shadow-first practical lighting:**
   - Keep world ambient very low (`strength <= 0.03`) in interior or nocturnal scenes. Carve silhouettes with motivated practical fixtures, crisp rim separation, and restrained volumetric scatter (`Principled Volume`, anisotropy `0.55-0.72`, density `0.008-0.025`).
3. **1-2 frame practical light bursts:**
   - For flashes, arcs, or ignitions, keyframe real 3D point lights directly at the source (`0 W` -> peak burst illuminating nearby geometry and specular edges on frame N -> rapid decay by frame N+2) rather than pasting flat 2D lens flares over unlit scenes.

---

## 4. Universal Five-Layer Procedural SFX (**hildegard-sound**)

Build visceral computer-generated sound effects for any genre by stacking five acoustic layers and tuning `--pitch`, `--room-size`, `--intensity`, and `--duration`:

1. **Sub-bass weight (`30-75 Hz`):** Pitch-swept low impulse giving tactile chest punch.
2. **Material transient (`2-7 kHz`):** Sharp `4-18 ms` surface snap, latch, or strike defining crispness.
3. **Modal body resonance (`180-950 Hz`):** Inharmonic damped resonators matching steel, stone, wood, or hollow enclosures.
4. **Acoustic space reflection (`120-600 ms`):** Early slapback and decaying room tail placing the sound inside the scene's geometry.
5. **Dynamic headroom:** Keep ambient beds quiet (`-28` to `-34 dBFS`) and leave a brief pre-impact hush before major hits so transients land cleanly near `-1.0 dBTP`.

```sh
# Synthesize 48 kHz stereo physical cinema SFX stems (offline, parametric across any genre)
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --list
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset structural_breach --out breach.wav --pitch 0.9 --seed 7
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset sharp_crack --out impulse.wav --pitch 1.1 --intensity 0.95
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset heavy_impact --out thud.wav --pitch 0.75 --room-size 0.7
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset energy_riser --out riser.wav --duration 2.2
python3 -B "$HG/hildegard-sound/scripts/cinema_sfx.py" --preset room_ambience --out bed.wav --duration 12
```

---

## 5. Look-Dev & Contact-Frame Verification Gate

1. Block silhouettes and camera lenses first in a warm Baku session (`ba --session <job>`) or deterministic headless Blender script.
2. Render a **4-view look-dev sheet** plus a **5-frame contact strip** (`N-2 .. N+2`) around every impact, footstep, and practical flash at low sample count before final rendering.
3. Inspect pixels directly for foot sliding, floating geometry, unlit flashes, plastic materials, or dead static segments.
4. Run **hildegard-film**'s documentary, sync, and media checkers on the finished encode before delivering.

---

## 6. Studio Look-Dev, ACES 2.0 / OCIO Color & Asset Pipeline

Distilled from open-movie production pipelines, solo CG benchmarks, and normative interchange/color standards:

1. **Silent-read staging first:** Block every animated shot without dialogue or music first. If pose, silhouette, and camera intent do not read muted, fix the staging before touching shaders or audio.
2. **In-render optical physics & long-take pacing:** Compute motion blur and depth of field inside the renderer rather than faking them in post (reserve post for beauty and depth/atmosphere passes). On long single takes, introduce a fresh visual beat roughly every 7 seconds via secondary moving trajectories, and loosen or tighten camera stability as tension shifts. Budget per-frame workstation render cost and recycle camera-seen geometry instead of simulating unseen detail.
3. **2D/3D stylized discipline:** Lock painterly value shapes, brush scale, or ink/halftone treatment layers before final animation so surfaces read as illustration rather than uniform plastic noise. Reserve high-detail facial animation for emotional close-ups while keeping wide action silhouettes unmistakable.
4. **ACES 2.0 & single-config OCIO color pipeline:** Render CG/VFX in linear `ACEScg (AP1)`, write archive/interchange masters in linear `ACES2065-1 (AP0)`, and grade in `ACEScct`. Route every transform through one version-controlled OpenColorIO config (selecting output transform per display, e.g., separate HDR and SDR grades) rather than hand-stacking ad-hoc LUTs.
5. **Interchange, rigging & sculptural prep:** Round-trip real-time and print assets through normative formats (`glTF 2.0`, `OpenUSD`, `KTX 2.0`, `3MF`). Share one skeleton across modular rigged character/creature parts so animations retarget without re-rigging. For sculptural/relief models, enforce relief depth hierarchy (highest plane for primary figure, lower for attendants), keep slab backs or feet joined into one flat Z-up bed footprint in millimeters, verify recorded `H:W:D` proportions, and audit overhangs past 45 degrees before export.

---

## 7. Open-Licensed Human Characters (`MPFB2` CC0 / `Meta MHR` Apache-2.0) & Triptych Look-Dev

Build lifelike human characters headless without EULA-encumbered character packs (avoid Unreal/MetaHuman packs or non-commercial research-only hair/textile packs for general exports):

1. **Headless Blender/Baku characters (`MPFB2`, `makehumancommunity/mpfb2`):** Addon code is GPLv3 while bundled base meshes, morph targets, eyes, teeth, skin, clothes, and exported characters are **`CC0-1.0` (Public Domain)**, so exported GLB/FBX/renders have zero copyleft or commercial restrictions.
2. **Parametric Python/PyTorch body and face rig (`Meta MHR`, `facebookresearch/MHR`, `Apache-2.0`):** Pure headless Python (`pip install mhr`, CPU or GPU) with 45 identity shape parameters, 204 full-body pose parameters, 72 facial expression parameters, 7 LOD levels (LOD 0 to 6), and neural pose correctives.
3. **Permissive companion libraries:** Pair with `Poly Haven` (`CC0-1.0`) for 4K/8K PBR skin/cloth textures and HDRIs, `Quaternius` (`CC0-1.0`) for stylized shared-skeleton game rigs, and Blender `Rigify` for IK/FK animation controls. Use `BodyParts3D` (`CC-BY-SA-2.1-JP`, ShareAlike) only as visual anatomical reference unless ShareAlike terms are acceptable for derived meshes.
4. **Fixed-lighting triptych look-dev (`front | 3/4 | left profile`):** Render faces and characters as a single constant-camera, constant-lighting 3-view triptych (e.g., `1536x512`). Change one targeted anatomical adjustment (one parameter or a tightly coupled parameter group) per round, re-render the identical triptych, and verify both that the intended change reads cleanly across all three angles and that untouched features stayed fixed.
5. **Pinned physical proportions:** Lock numeric target measurements (total height, head-to-body ratio, shoulder/hip width, wrist-to-fingertip span) and compare measured mesh dimensions against targets before exporting GLB/OBJ or simulating cloth.
