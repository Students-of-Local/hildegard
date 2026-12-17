# Documentary & Animation Legends Craft Guide (Anti-Slop Production Standard)

Distilled from structural frame analysis of cinema-grade animated documentaries and visual explainers: **The Armchair Historian**, **LEMMiNO**, **Epic History TV**, **Vox**, **Johnny Harris**, **Kurzgesagt**, **fern**, **3Blue1Brown**, **Branch Education**, **OverSimplified**, and **Historia Civilis**.

Every principle below maps to concrete, deterministic local pipelines across **hildegard-motion** (animated documentary, battle-map, explainer, and math engines), **hildegard-3d** (Blender/Baku `ba`), **hildegard-sound** (4-layer cinema mix and 5-layer procedural SFX), and `scripts/check_documentary.py` here, engineered for **`DeepSeek-V4.1-Flash-1214` through frontier models** with zero base-model regression.

---

## 1. Eight Documentary & Animation Legend Grammars

Pick **one** primary grammar (or pair two complementary grammars deliberately, such as Armchair Historian illustrated scenes + Epic History TV tactical maps). Never mash four uncoordinated styles into one film.

| Legend Grammar | Aspect & Cadence | Signature Visual Mechanics | Primary Hildegard Route | Audio & Pacing Bar |
| --- | --- | --- | --- | --- |
| **Illustrated Historical Documentary** *(The Armchair Historian)* | `2.33:1` CinemaScope (`1920x822`) or `16:9`, 30/60 fps; visual change every 3-5 s | Unified bande-dessinee ink-line + matte cel-shaded art bible across all shots; multi-plane 2.5D parallax with foreground/midground/background alpha cutouts; rack-focus DOF shifts; diagonal graphic-novel split panels juxtaposing map + illustrated scene; 3D perspective-tilted satellite/relief maps with animated territory expansion and upright illustrated character/unit pawns; symbolic cultural motifs & framed portrait walls; live secondary motion (drifting smoke, passing trains, waving flags, dust) | **hildegard-motion** (`HG/hildegard-motion/scripts/build_doc_scene.mjs` + `HG/hildegard-motion/scripts/render_web.mjs`) + **hildegard-art** layered matte cutouts | Authoritative measured narration (~150 wpm), period-textured orchestral score, crisp paper/map/clash micro-foley, clean L/J-cut scene bridges |
| **Atmospheric Investigative Cinema** *(LEMMiNO)* | `2:1` Univisium (`1920x960`), 24/30 fps; unhurried 5-8 s shots with deliberate stillness | Moody dark-room 3D dioramas lit by practical lamps; minimalist clinical typography; 2.5D tilted archival documents with luminous quote highlight sweeps; cold-open reversal hooks | **hildegard-motion** (`archival_doc`, `chapter_card`) + **hildegard-3d** (Blender/Baku `ba` dark dioramas) + **hildegard-sound** cinema mix | Intimate calm voice, sparse dark synth drone, **0.4-0.9 s total silence drop** right before major twists |
| **Grand Tactical Campaign Maps** *(Epic History TV, Kings and Generals, HistoryMarche)* | `16:9` or `2.33:1`, 30/60 fps | Topographic relief contours, rivers/ridges, color-coded unit blocks and upright leader tokens moving along cubic Bezier maneuver paths, flanking arrows, clash rings, primary-source quote plates with portrait medallions | **hildegard-motion** (battle-map builder + `tilted_map` / `archival_doc`) | Dramatic narration, `war_room_march` tension bed, synced `map_slide`, `battle_clash`, `chapter_gong` |
| **Tactile Cartographic & Editorial Journalism** *(Vox, Johnny Harris)* | `16:9`, 30/60 fps; snappy 2-4 s beats | Tilted 3D camera over real archival maps and newspapers, animated highlighter marker sweeps, drawn route paths, crisp paper-cutout overlays, rapid visual proof comparisons | **hildegard-motion** (`tilted_map`, `archival_doc`, `split_panel`, data explainers) + `lss` archival assets | Energetic conversational voice, snappy paper-rustle / marker-stroke / camera-shutter / map-slide foley on every reveal |
| **Layered Geometric Flat-Vector Explainers** *(Kurzgesagt)* | `16:9`, 60 fps | Strict geometric flat-vector design system with soft directional lighting and cohesive jewel-tone palettes, spring-eased rigs, bold visual metaphors, zero decorative clutter | **hildegard-motion** (`parallax` + data explainers + custom vector SVGs) | Crisp upbeat narration, rhythmic marimba/synth pulse, clean `bubble_pop` and `whoosh` accents |
| **Volumetric 3D Forensic Essays** *(fern, Hoog)* | `2:1` or `16:9`, 24/30 fps | Stylized realistic or moody low-poly Blender 3D scenes with volumetric shafts, slow dolly/orbit drift, alternating with stark dark-mode evidence cards and network trails | **hildegard-3d** (Blender 5+ / Baku `ba`) + **hildegard-motion** (`archival_doc`, `tilted_map`) | Tense investigative narration, `investigative_noir` drone, low sub-bass chapter impacts |
| **Visual-Intuition Math & Silicon Cutaways** *(3Blue1Brown, Branch Education)* | `16:9`, 60 fps | Progressive visual intuition before formal formulas; smooth grid/vector morphs; exploded 3D mechanical/PCB/silicon assemblies with emissive signal paths and hairline leader callouts | **hildegard-motion** (math proof builder / Manim CE) or **hildegard-3d** (Blender + Baku) | Calm lucid voice, `math_contemplation` minimal piano/pad, soft `data_tick` |
| **High-Clarity Silhouette Storytelling** *(OverSimplified, Historia Civilis)* | `16:9`, 30/60 fps | Instant silhouette readability at thumbnail size, animated territorial fills, deadpan beat timing, ruthless word economy (<= 10 words on screen) | **hildegard-motion** (battle-map builder + `split_panel` + spec motion) | Punchy comedic/dramatic delivery, clean beat stings, zero dead filler |

---

## 2. How to Make 2.5D Illustrated Animation (Never Static AI Slideshows)

Flat full-frame AI images slowly zooming in look like cheap automated slop. Studio-grade historical animation separates every scene into **depth planes** and **living motion**:

1. **Lock one `art_bible` before generating a single asset:**
   - Fix **aspect ratio** (`1920x822` CinemaScope for historical cinema, `1920x960` Univisium for investigative docs, `1920x1080` standard), **ink line weight & style** (e.g., `"clean dark-sepia graphic-novel ink outlines, matte cel-shaded gouache fills, subtle parchment grain, zero glossy 3D plastic, zero text"`), **5-color documentary palette** (deep shadow ground, warm parchment/stone midtone, muted sky/slate, faction accent 1, faction accent 2), and **light direction**.
   - Paste the exact style block + character continuity sheet verbatim into every image prompt or Blender shader so frame 1 and frame 10,000 belong to the same film.
2. **Separate planes for true 2.5D parallax (`z` depth):**
   - **Sky / horizon plane (`z = 0.15`):** Distant clouds, mountains, or ornamental cultural pattern; moves slowest.
   - **Midground subject plane (`z = 0.55`):** Architecture, ruins, vehicles, or main historical figure; anchor focal plane.
   - **Foreground framing plane (`z = 1.15`):** Silhouette soldiers, doorway/window frame, monument edge, or foliage; moves fastest and can blur smoothly during **rack-focus** transitions (`focus_z` shifting from `1.15` to `0.55`).
   - **Live secondary motion:** Never leave air frozen. Layer deterministic subtle motion: drifting smoke plumes, dust motes, falling snow/ash/blossoms, waving banners, or a distant convoy/train crossing behind a window frame.
3. **Use diagonal graphic-novel split panels for narrative contrast:**
   - When contrasting two factions, a geopolitical cause and its economic engine (map + oil derricks), or two leaders, slide an angled ink-bordered matte divider (`split_panel`) across the frame instead of cutting between two disconnected full-screen slides.
4. **Upgrade flat maps to 3D perspective-tilted strategic terrain:**
   - Tilt the relief map (`tilt_deg: 28..45`), animate camera push/pan across regions, expand territorial control masks progressively over dates, glide upright 2.5D leader/unit pawns with contact shadows along Bezier routes, and fire subtle clash/impact rings on contested cities.
5. **Bring primary-source evidence alive (`archival_doc`):**
   - Tilt verified documents, cables, treaties, or newspaper excerpts in 2.5D perspective with real paper grain and rim light, sweep a warm translucent highlighter across the quoted sentence as it is read, and stamp the verified primary source at the bottom edge.

---

## 3. Eight Deadly Documentary Slop Failures (Mechanically Blocked)

Run `python3 -B <folder>/scripts/check_documentary.py --spec doc.json` **before rendering** and `--video out.mp4` **after rendering**:

| Slop Failure | What It Looks Like | Mechanical Catch & Fix |
| --- | --- | --- |
| **1. Style drift across shots** | Photoreal shot cuts to cartoon shot cuts to neon 3D render | `scripts/check_documentary.py --spec` requires a complete `art_bible` (aspect, 3-7 hex palette colors, locked visual style & typography) |
| **2. Flat slideshow pacing** | >2 consecutive identical static pan/zoom slides | `--spec` rejects >2 consecutive scenes of the same `kind` and rejects static non-title scenes >12 s or with zero camera/layer/particle/state motion |
| **3. Frozen dead frames in final MP4** | Screen stays motionless for >2.5 s mid-scene while narration runs | `--video` measures real frame-to-frame pixel delta energy at 2 fps and flags frozen runs outside intentional chapter holds |
| **4. Baked-in AI text garble** | Misspelled city names, gibberish newspaper text, warped flags | Zero text in image prompts; set every title, city label, date stamp, and archival quote deterministically in HTML/Canvas/SVG |
| **5. Unsourced archival claims** | Invented quotes, fabricated casualty numbers, unattributed letters | `--spec` requires a non-empty `source` string on every `archival_doc` scene; verify facts first via `lss` |
| **6. Wall-of-text captions** | Paragraphs dumped over busy art with poor contrast | Keep on-screen callouts concise (<= 18 words), high contrast (>= 4.5:1) over dark/vellum scrims inside 5% safe margins |
| **7. Monotone audio & abrupt dead cuts** | Dry robotic TTS over flat looping music with clicking cuts | Mix 4 stems in **hildegard-sound**: expressive voice (-14 to -16 LUFS, <= -1.0 dBTP), chapter-dynamic score with silence drops, L/J-cut ambience, and synced foley |
| **8. Shipping unwatched renders** | Agent exits 0 without inspecting rendered frames | Always render `--preview sheet.jpg` via **hildegard-motion** and inspect start/mid/end frames of every scene and transition before delivery |

---

## 4. End-to-End Production Commands (Works from `DeepSeek-V4.1-Flash-1214` Up)

```sh
# 1. Validate documentary storyboard against anti-slop rules
python3 -B <folder>/scripts/check_documentary.py --spec doc.json

# 2. Build deterministic CinemaScope HTML5 Canvas scene (layered PNGs or procedural vector art)
node "$HG/hildegard-motion/scripts/build_doc_scene.mjs" doc.json doc.html

# 3. Render deterministic 30/60 fps MP4 + multi-beat contact sheet
node "$HG/hildegard-motion/scripts/render_web.mjs" doc.html doc.mp4 \
  --seconds 16 --fps 30 --size 1920x822 --preview doc-sheet.jpg

# 4. Run post-render video anti-slop motion & quality audit
python3 -B <folder>/scripts/check_documentary.py --video doc.mp4 --spec doc.json

# 5. Inspect doc-sheet.jpg visually, then master 4-layer cinema audio with hildegard-sound
```
