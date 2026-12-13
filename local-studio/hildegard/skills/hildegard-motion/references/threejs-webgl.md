# Procedural 3D, Three.js, and split-wipe breakdowns

When a launch film or technical showcase needs photoreal or stylized 3D motion graphics in the browser (wireframe-to-shaded split wipes, interactive camera orbits, shader lighting, procedural terrain, or rigged meshes) rendered at 60 fps with repeatable local frames, pair Three.js / WebGL with `scripts/render_web.mjs`.

## 1. Deterministic Three.js contract

Never animate inside `requestAnimationFrame`. Drive every mesh rotation, camera path, shader uniform, and split-wipe position purely from `t` inside `window.renderAt(t, frameIndex, fps)`:

- **Pin Three.js locally** inside the scene folder (or a single pinned version), never an unpinned `latest` CDN URL.
- **Explicit render call:** Set `renderer.setAnimationLoop(null)`, update transforms and uniforms from `t`, then call `renderer.render(scene, camera)` synchronously inside `window.renderAt(t)`.
- **Split-wipe breakdown (`WIREFRAME | SHADED` or `REFERENCE | THREE.JS`):** Call `renderer.setScissorTest(false)` before rendering the full-frame shaded pass on each frame, then enable `renderer.setScissorTest(true)` and `renderer.setScissor(0, 0, splitX, height)` to draw the wireframe or source-code overlay on the left half of the wipe, moving `splitX = Math.round(width * smoothstep(t))` with a crisp 2 px vertical divider line and top-corner monospace labels (`WIREFRAME` left, `THREE.JS` right).
- **Lighting and material bar:** Never ship default flat Phong lighting. Use three-point studio lighting (warm key, cool rim, subtle fill) or a procedural studio HDRI environment map, ACES Filmic tone mapping (`renderer.toneMapping = THREE.ACESFilmicToneMapping`), and sRGB output color space.

## 2. Bioluminescent particle-morphing galleries

For organic showcases, generative art reels, and hero WebGL experiences (jellyfish, manta ray, nautilus, coral, or geometric sculptures dissolving and reforming in luminous particles):
- **Parametric point sampling:** Sample `15,000` to `60,000` vertices deterministically on each target 3D parametric surface into matching `Float32Array` attribute buffers (`aPosA`, `aPosB`, `aColorA`, `aColorB`) so every point has a clean 1-to-1 morph target with zero random flicker across frames.
- **Curl-noise scatter-and-reassemble shader:** In a custom `ShaderMaterial` with `THREE.AdditiveBlending` and `depthWrite: false`, interpolate `mix(aPosA, aPosB, smoothstep(0.0, 1.0, morph))` and add a mid-transition bell-curve displacement `sin(PI * morph) * curlNoise(pos)` so each form blooms into swirling sparks before snapping cleanly into the next silhouette.
- **Atmosphere and minimal editorial UI:** Layer subtle volumetric god-ray light shafts and deep abyssal vignette behind the particles, pair with a single restrained editorial serif title in the bottom-left (`clamp(1.75rem, 3vw, 2.5rem)`), and keep controls whisper-quiet in the corners at low opacity so the 3D artwork owns 90% of the viewport.
- **Fast JSON path for small and frontier models:** Generate a deterministic particle-morphing scene with `node <folder>/scripts/build_particles.mjs particles.json scene.html` (supports `jellyfish`, `manta`, `nautilus`, `seahorse`, `galaxy`, `lotus`, `torus`), then render with `scripts/render_web.mjs --verify-determinism`.

## 3. Miniature museum dioramas and living terrarium cutaways

For photoreal nature/architectural showcase reels (glass terrarium vitrine with waterfall, refractive dew droplets, living insects/fauna, and cutaway soil cross-section):
- **Framing object:** Anchor the wide opening shot as a museum glass vitrine on a dark obsidian plinth with a small engraved brass plaque so scale reads instantly.
- **Physical micro-detail:** Use `MeshPhysicalMaterial` with `transmission: 1.0`, `ior: 1.333`, `roughness: 0.04` for refractive water droplets on veined leaves; add diagonal volumetric canopy sunbeams and shallow depth-of-field macro cuts.
- **Scale tour choreography:** Cut cleanly across macro and wide scales: wide museum vitrine -> interior waterfall -> macro refractive leaf droplets -> hero fauna -> underground cutaway cross-section tunnel.

## 4. Render and verify

```sh
node <folder>/scripts/render_web.mjs threejs_scene.html hero3d.mp4 --seconds 6 --fps 60 --size 1920x1080 --verify-determinism --preview hero3d-sheet.jpg
python3 -B <folder>/scripts/check_sync.py --video hero3d.mp4 --max-freeze 0.5
```

Inspect `hero3d-sheet.jpg` across all 8 frames for clipping, aliasing, frame-edge crop, and smooth camera easing before cutting the shot into the final film.
