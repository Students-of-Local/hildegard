# Procedural motion engines, SDF shaders, and studio iteration

Use this guide when a brief calls for pure-code launch films, single-function WebGL2 raymarched shaders, fake-3D voxel sprite-stacking showcases, or custom C++/Rust headless renderers.

## 1. Pick the fastest deterministic engine

| Need | Engine | Why |
| --- | --- | --- |
| Fake-3D voxel diorama or orbiting isometric hero | `scripts/build_sprite_stack.mjs` -> `scripts/render_web.mjs` | Zero-CDN 28-layer voxel stacker with 8 sculpted presets + custom slice arrays; deterministic at any FPS |
| Bioluminescent 3D particle morphs & god-rays | `scripts/build_particles.mjs` -> `scripts/render_web.mjs` | 7 organic 3D sculptures, feathered volumetric rays, curl-noise scatter transitions |
| Editorial data explainer or documentary vertical reel | `scripts/build_explainer.mjs` -> `scripts/render_web.mjs` | Zero-collision layout bands, grain texture, smooth animated bars/spikes/quotes |
| Pure-code geometric ident or SaaS launch reel | `scripts/build_launch_reel.mjs` -> `scripts/render_web.mjs` (prompt typing, color-flip 3D emblems, fanned notification stack, ribbon constellation) or custom `window.renderAt(t)` | Frame-exact spring easings, glossy 3D procedural marks, zero timeline drift |
| Raymarched SDF worlds, liquid glass, procedural light | Single-fragment WebGL2 shader driven by `u_time` inside `window.renderAt(t)` + `scripts/render_web.mjs` | True volumetric reflection, soft shadows, and infinite resolution in ~120 lines of GLSL |
| High-throughput CPU/GPU batch or custom C++/Rust 3D | `references/fframes.md` (Rust `fframes` + `fframes-three-d`) or a standalone C++20/Rust PNG pipe to FFmpeg | Multi-core native speed with zero browser overhead for heavy geometry or thousands of frames |

## 2. Single-function WebGL2 raymarched SDF recipe

For studio-grade abstract 3D, liquid metal, or architectural light without importing a single 3D model:
1. Draw one fullscreen triangle (`gl.drawArrays(gl.TRIANGLES, 0, 3)`) with a WebGL2 fragment shader taking `uniform float u_time;` and `uniform vec2 u_res;`.
2. Compose geometry from smooth-minimum (`smin`) signed distance primitives (spheres, rounded boxes, toruses, gyroids) inside one `float map(vec3 p)` function.
3. March `64` to `96` steps with epsilon `0.001`, compute surface normals via 4-tap tetrahedron finite differences, add 1-bounce Fresnel rim + soft penumbra shadow march (`k = 12.0`), and apply ACES filmic tone mapping + `1.0 / 2.2` gamma.
4. Guard every `pow(max(x, 1e-5), e)` and `sqrt(max(x, 0.0))` so no pixel ever emits `NaN`.
5. Bind `window.renderAt = (t) => { gl.uniform1f(uTime, t); gl.drawArrays(...); }` and set `window.__hildegardCanvas = canvas` so `scripts/render_web.mjs` captures every frame deterministically even under SwiftShader.

## 3. Pure-code geometric idents & launch reels

What separates an agency-grade motion ident from generic template video:
- **Rhythmic silence and snap:** Hold stillness for 150 to 250 ms before an explosive spring reveal (`mass=1, stiffness=240, damping=18`), then settle completely crisp for reading.
- **Typographic choreography:** Reveal headlines by baseline clip-mask (rising out of an invisible horizontal mask line) rather than plain opacity fade.
- **Controlled depth:** Pair one dark obsidian or warm vellum surface with one high-luminance accent, subtle 2% to 4% deterministic film grain, and a crisp 1 px hairline grid.
- **Beat lock:** Sync every camera snap, shape morph, and hard cut to exact musical beat timestamps (`t = beatIndex * 60 / bpm`), and verify visual hits against audio transients with `scripts/check_sync.py`.

## 4. Custom native C++/Rust renderers

When browser rasterization is too slow (e.g., dense raytracers, physics simulations, or multi-minute 4K procedural films):
- **Rust (`fframes`):** See `references/fframes.md`. Use `fframes` for SVG/Skia motion and `fframes-three-d` when mixing hardware-accelerated 3D scenes into a Rust video timeline.
- **Raw pipe to FFmpeg:** Render raw `rgb24` frame buffers directly to `stdout` and pipe straight into FFmpeg so zero intermediate PNGs hit disk:

```sh
./render_frames --width 1920 --height 1080 --fps 60 --seconds 10 | \
  ffmpeg -y -f rawvideo -pix_fmt rgb24 -s 1920x1080 -r 60 -i - \
  -c:v libx264 -crf 17 -preset medium -pix_fmt yuv420p -movflags +faststart out.mp4
```

## 5. Multi-pass studio critique loop (4 to 5 rounds)

Frontier results rarely happen on pass 1. Run tight render-inspect-fix rounds before shipping:
1. **Pass 1 (Structure & framing):** Render a 4 to 8 frame contact sheet and verify safe margins, focal silhouette, and zero text overlap.
2. **Pass 2 (Typography & contrast):** Measure headline-to-body scale contrast (>= 2.5x), background contrast (>= 4.5:1), and legibility at quarter size (mobile thumbnail).
3. **Pass 3 (Motion & pacing):** Check timing curves, reading holds, and frame-0 thumbnail strength.
4. **Pass 4 (Surface polish):** Add subtle grain, edge highlights, color harmony, and 4-layer mastered audio (`-14 LUFS`, peak `<= -1.5 dBTP`).
5. **Pass 5 (Determinism & final gate):** Run `scripts/render_web.mjs --verify-determinism` and inspect the final sheet line by line.
