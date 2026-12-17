# Universal Studio Animation & Documentary Craft Principles

First-principles craft laws distilled across great animated documentaries, visual essays, and studio short films (spanning illustrated history, investigative cinema, science explainers, cartographic journalism, and 3D action). Extrapolate these principles to **any** subject, era, or genre instead of copying one narrow template.

Engineered for **`DeepSeek-V4.1-Flash-1214` through frontier models** with zero base-model regression.

---

## 1. Law 1: Real Visual Medium Mandate (Zero Programmer-Art Clipart)

Never draw characters, vehicles, buildings, landscapes, or topographic terrain out of primitive HTML Canvas or SVG rectangles and polygons. Match the medium to what the story actually demands:

1. **2D / 2.5D Illustrated Cinema:** Lock ONE `art_bible` before making a single frame (medium, line weight, shading model, 4-6 color palette, directional light source, texture/grain, aspect ratio). Generate cohesive art-directed matte plates and alpha-cutout layers (via **hildegard-art**, zero text in generated art), or animate directly via Image-to-Video conditioned on those locked start frames. Use **hildegard-motion**'s 2.5D studio compositor (`HG/hildegard-motion/scripts/build_doc_scene.mjs`) strictly for **real multi-plane depth, camera push/pan, rack-focus blur, diagonal split-panel wipes, volumetric light shafts, living particles, and crisp typography** over real artwork.
2. **Real Cartography & Spatial Storytelling:** Use genuine high-resolution shaded satellite/DEM topographic relief plates (sourced via `lss`, public relief archives, Blender heightmaps, or art-directed text-free relief plates), projected in 3D perspective with animated borders, expanding control regions, and upright 2.5D tokens. Never ship flat colored trapezoids as maps.
3. **3D Cinema & Physical Action:** Use real 3D renderers (**hildegard-3d**: Blender 5+ / Baku `ba` / WebGL PBR) with micro-surface wear, chiaroscuro lighting, `180 deg` motion blur, and physical animation curves.
4. **Primary-Source Evidence:** Present real or faithfully typeset archival records tilted in 2.5D perspective with warm practical spotlighting, animated luminous highlight sweeps synced to narration, and explicit source citations.

---

## 2. Law 2: Motion Physics, Living Air, and Motivated Cameras

- **No static slideshows:** Every non-title scene must carry genuine visual progression (differential depth parallax, rack-focus shift across depth planes, expanding spatial overlay, diagonal panel reveal, live secondary atmospheric motion like drifting dust/smoke/weather/light shafts, or real I2V/3D movement).
- **Asymmetric timing:** Impacts, cuts, and reveals follow physical momentum (fast anticipation -> crisp 2-3 frame strike -> damped settle). Never use weightless linear slides or random continuous handheld wobble.
- **Aspect ratio serves the story:** Use `2.33:1`/`2.39:1` CinemaScope for sweeping historical or action cinema, `2:1` Univisium for atmospheric investigative essays, `16:9` for general explainers, and `9:16` for vertical shorts.

---

## 3. Law 3: Shot-Grammar Rotation & Structural Rhythm

Avoid visual fatigue by rotating scale, depth, and shot grammar intentionally across beats:

- **Rotate visual modes:** Never stack more than two consecutive scenes of the same shot grammar (`parallax` illustrated scene, `tilted_map` spatial view, `split_panel` visual contrast, `archival_doc` primary-source proof, `chapter_card` dramatic breath, or 3D/I2V motion shot).
- **Visual change every 3 to 6 seconds:** Either cut to a new angle/scale or evolve the active frame (rack focus, split-panel wipe, territory advance, quote highlight sweep, secondary foreground motion).
- **Economy of words:** Let imagery carry the story. Keep on-screen text sparse (<= 18 words per caption), high contrast (>= 4.5:1) over smooth gradient scrims, and strictly faithful to verified facts.

---

## 4. Law 4: Multi-Layer Physical Sound Architecture

Great animation feels twice as vivid when the soundscape is physically grounded:

1. **Five-layer procedural SFX (**hildegard-sound**):** Stack sub-bass mass (`30-75 Hz`), crisp material transient (`2-7 kHz`), inharmonic modal body resonance (`180-950 Hz`), acoustic space reflections, and controlled peak headroom. Extrapolate across any material or scale via `--pitch`, `--room-size`, `--intensity`, and `--duration`.
2. **Four-stem cinema mix:** Expressive natural voice (`-14` to `-16 LUFS`, true peak `<= -1.0 dBTP`), chapter-dynamic score with **0.4-0.9 s total silence drops** before major turns, continuous diegetic ambience bridged via L-cuts and J-cuts, and subtle synced micro-foley on cuts, maps, and reveals.

---

## 5. Law 5: Mechanical & Visual Proof Gate (Zero Unwatched Delivery)

Never ship an unchecked storyboard or an uninspected render:

```sh
# 1. Pre-render anti-slop gate (verifies art_bible, real art plates, shot variety, motion, sources)
python3 -B <folder>/scripts/check_documentary.py --spec doc.json

# 2. Build deterministic studio compositor HTML from real art plates and relief maps
node "$HG/hildegard-motion/scripts/build_doc_scene.mjs" doc.json doc.html

# 3. Render deterministic MP4 + multi-frame contact sheet
node "$HG/hildegard-motion/scripts/render_web.mjs" doc.html doc.mp4 \
  --seconds 16 --fps 30 --size 1920x822 --preview doc-sheet.jpg

# 4. Post-render motion & blackout audit + visual frame inspection
python3 -B <folder>/scripts/check_documentary.py --video doc.mp4 --spec doc.json
```

Open `doc-sheet.jpg` and judge it honestly as a viewer: if any frame looks like programmer clipart, flat boxes, mismatched styles, or cramped text, replace the weak asset and re-render before handing it over.

---

## 6. Canonical `doc.json` Schema (Required Palette Keys & Relative Image Paths)

Run `node "$HG/hildegard-motion/scripts/build_doc_scene.mjs" --schema` to print the live JSON skeleton. Every image field (`backdrop_image`, `layers[].image`, `map_image`, `pawns[].portrait_image`, `left.image`, `right.image`) must be either a relative path inside the `doc.json` directory (`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`) or a valid base64 `data:image/...` URI. `art_bible.palette` accepts only canonical keys (`bg`, `surface`, `ink`, `accent`, `secondary` — at least 3 valid 6-digit hex colors):

```json
{
  "size": "1920x822",
  "fps": 30,
  "title": "Documentary Title",
  "art_bible": {
    "aspect": "2.33:1",
    "style": "hand-inked matte gouache plates, warm paper grain, directional key light",
    "palette": { "bg": "#12151b", "surface": "#eadfce", "ink": "#181614", "accent": "#c44b2b", "secondary": "#d4a048" }
  },
  "scenes": [
    { "id": "c1", "kind": "chapter_card", "duration": 2.2, "title": "OPENING", "subtitle": "PLACE | YEAR" },
    { "id": "p1", "kind": "parallax", "duration": 3.5, "layers": [{ "z": 0.5, "image": "plates/scene1.jpg" }, { "z": 0.9, "overlay": "light_shafts" }] },
    { "id": "m1", "kind": "tilted_map", "duration": 3.5, "map_image": "plates/relief_map.jpg", "title": "THEATER" },
    { "id": "s1", "kind": "split_panel", "duration": 3.2, "left": { "label": "LEFT", "image": "plates/left.jpg" }, "right": { "label": "RIGHT", "image": "plates/right.jpg" } },
    { "id": "a1", "kind": "archival_doc", "duration": 3.4, "heading": "DISPATCH", "lines": ["Verified quote line."], "source": "Source: Verified Archive" }
  ]
}
```
