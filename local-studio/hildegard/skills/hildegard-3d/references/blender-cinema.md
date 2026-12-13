# Blender cinema: kinetic 3D, architectural lighting, and historical timelapses

When a model builds a 3D film shot, logo sequence, architectural world, or multi-stage historical timelapse in Blender, default grey shaders and a single flat lamp immediately look amateur. Follow these three battle-tested production blueprints so small, fast, and frontier models alike produce cinema-grade Blender renders.

## 1. Zero-slop Blender floor (every render)

- **Color management:** Set `scene.view_settings.view_transform = 'AgX'` (fallback `'Filmic'`) with `look = 'AgX - Medium High Contrast'`. Never render raw `'Standard'` sRGB.
- **Bevel every hard edge:** Real metal, glass, stone, and plastic catch rim highlights on edges. Add a Bevel modifier (`width >= 0.004 m` / `0.5 mm`, `segments = 2` or `3`) and `shade_smooth` with weighted normals or auto-smooth.
- **Layered lighting, never one default point light:** Pair a warm motivated key (sun, oculus shaft, or practical lantern) against cool shadowed fill and a sharp rim light that separates silhouette from background.
- **Depth and atmosphere:** Add subtle camera depth of field (`dof.use_dof = True`, `aperture_fstop = 2.8` to `5.6` on macro shots), gentle volumetric haze (`Principled Volume` at low density `0.004` to `0.015`) when light shafts matter, and compositor bloom (`CompositorNodeGlare`, `FOG_GLOW`) on emissive/chrome accents.
- **Iterate fast before full render:** Render a 640x360, 16-sample draft contact sheet first (or use the warm headless daemon in `references/baku.md`), inspect composition and lighting, fix one flaw per round, then render final frames.

## 2. Three high-impact Blender production blueprints

### A. Kinetic UI-to-3D-to-UI showcase edits
For dramatic launch teasers, parody/commentary edits, or brand reveals:
1. **Bookend on a realistic tilted device/UI frame:** Open on a crisp tilted phone or desktop screen in a dark studio void with subtle screen reflection, trigger an action ("yeah" / click), and hold the exact camera transform for the ending snap-back ("Done." in transformed state).
2. **Hero SVG-to-3D chrome/glass emblem:** Extrude clean vector curves with `bevel_depth` and `bevel_resolution >= 4`, apply metallic (`Metallic = 1.0`, `Roughness = 0.08` to `0.18`, `Coat Weight = 0.5`) or tinted glass BSDF shaders, and wrap with studio strip-light reflections plus an emissive rim halo.
3. **Dramatic backdrop and whip camera moves:** Back the spinning emblem with a fiery or icy procedural volumetric nebula, eclipse corona, or public-domain orbital Earth night-lights sphere (NASA imagery is US public domain; record every source in credits). Cut on bright flare/eclipse hits using fast-out cubic camera whips (`24` to `35 mm` focal length for heroic scale).

### B. Architectural environments and hero props
For moody interior worlds, sanctuaries, or cinematic prop showcases:
1. **Modular architecture first:** Build repeating columns, ribbed vaults, floor tiles, and arches via procedural loops or Geometry Nodes, then break perfection with slight stone roughness variation and water/floor puddle reflections (`Roughness` driven by procedural `Noise Texture`).
2. **One commanding hero centerpiece + practical accent:** Place one intricate focal object (for example an engraved brass armillary sphere, ornate lantern, or tiered stone fountain) directly inside the primary light shaft, with a warm glowing practical accent (`2400 K` to `2800 K` amber) contrasting against cool shadowed stone and water (`6500 K` to `8000 K` teal/slate).
3. **Multi-shot choreography:** Cut across 4 to 6 distinct camera angles: establishing archway -> wide colonnade -> floating/foreground prop close-up -> hero centerpiece reveal -> slow orbital macro on engraved details -> dramatic overhead oculus look-up, with sparse floating dust motes catching the shaft.

### C. Historical multi-stage construction timelapses
For architectural history, engineering evolution, or documentary reconstructions:
1. **Ground in real archives first:** Gather historical blueprints, era photographs, elevation drawings, and satellite footprints before modeling.
2. **Modular era collections:** Organize geometry into additive Blender collections by date (`stage_01_foundation`, `stage_02_crypt`, `stage_03_scaffolding`, `stage_04_towers`, etc.) plus matching surrounding context (evolving roads, farmland, or urban city blocks across decades).
3. **Consistent documentary framing:** Hold a crisp top-left monospace year and milestone stamp (`1882 / BARCELONA`) across cuts, alternate wide aerial crane orbits with grounded macro story beats (cornerstone pulley, timber scaffolding, workshop plaster model), and add distant aerial mist so scale reads authentically.

### D. Miniature museum dioramas and living terrarium cutaways
For tactile miniature worlds (sealed rainforest vitrine, waterfall, macro dew droplets, fauna, and cutaway subterranean cross-section):
1. **Museum vitrine anchor:** Open wide on a glass display tank resting on a dark obsidian plinth with a small engraved brass plaque so scale reads instantly.
2. **Physical refractive micro-detail:** Use `Principled BSDF` (`Transmission Weight = 1.0`, `IOR = 1.333`, `Roughness = 0.03`) for water droplets on veined leaves, paired with volumetric diagonal canopy sunbeams and shallow macro depth of field (`f/2.8`).
3. **Macro-to-wide tour:** Cut across scales from the wide museum vitrine -> interior waterfall -> macro refractive droplets -> hero fauna -> cutaway soil tunnel cross-section.

## 3. Verification before handoff

- For standalone meshes/props, export GLB/STL and pass `python3 -B <folder>/scripts/review_mesh.py --strict spec.json`.
- For animated sequences, inspect a multi-frame contact sheet across every camera cut before full-sample Cycles rendering, and verify final muxed video and audio sync in **hildegard-video-edit**.
