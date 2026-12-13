# Procedural 3D, Three.js, and split-wipe breakdowns

When a launch film or technical showcase needs photoreal or stylized 3D motion graphics in the browser (wireframe-to-shaded split wipes, interactive camera orbits, shader lighting, procedural terrain, or rigged meshes) rendered at 60 fps with repeatable local frames, pair Three.js / WebGL with `scripts/render_web.mjs`.

## 1. Deterministic Three.js contract

Never animate inside `requestAnimationFrame`. Drive every mesh rotation, camera path, shader uniform, and split-wipe position purely from `t` inside `window.renderAt(t, frameIndex, fps)`:

- **Pin Three.js locally** inside the scene folder (or a single pinned version), never an unpinned `latest` CDN URL.
- **Explicit render call:** Set `renderer.setAnimationLoop(null)`, update transforms and uniforms from `t`, then call `renderer.render(scene, camera)` synchronously inside `window.renderAt(t)`.
- **Split-wipe breakdown (`WIREFRAME | SHADED` or `REFERENCE | THREE.JS`):** Call `renderer.setScissorTest(false)` before rendering the full-frame shaded pass on each frame, then enable `renderer.setScissorTest(true)` and `renderer.setScissor(0, 0, splitX, height)` to draw the wireframe or source-code overlay on the left half of the wipe, moving `splitX = Math.round(width * smoothstep(t))` with a crisp 2 px vertical divider line and top-corner monospace labels (`WIREFRAME` left, `THREE.JS` right).
- **Lighting and material bar:** Never ship default flat Phong lighting. Use three-point studio lighting (warm key, cool rim, subtle fill) or a procedural studio HDRI environment map, ACES Filmic tone mapping (`renderer.toneMapping = THREE.ACESFilmicToneMapping`), and sRGB output color space.

## 2. Render and verify

```sh
node <folder>/scripts/render_web.mjs threejs_scene.html hero3d.mp4 --seconds 6 --fps 60 --size 1920x1080 --verify-determinism --preview hero3d-sheet.jpg
python3 -B <folder>/scripts/check_sync.py --video hero3d.mp4 --max-freeze 0.5
```

Inspect `hero3d-sheet.jpg` across all 8 frames for clipping, aliasing, frame-edge crop, and smooth camera easing before cutting the shot into the final film.
