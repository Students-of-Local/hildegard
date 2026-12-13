# Launch films and mixed-media motion

A launch film or high-craft tech promo fails when it looks like a slideshow. The strongest product and open-source launch videos weave multiple media types onto one tight rhythmic clock: real software UI or terminal captures, 3D product or hero shots, kinetic browser/canvas motion graphics, brief illustrated or narrative reaction cuts, and a clean minimal end-card.

## 1. Choose the right renderer per shot

Never force every shot through one tool:

| Shot type | Renderer | Frame rate |
| --- | --- | --- |
| Clean kinetic titles, lower thirds, simple charts | `scripts/motion.py` (JSON spec + built-in `--check`) | 24 or 30 fps |
| High-craft UI mockups, animated dashboards, interactive canvas/WebGL shaders, split-screens, bold kinetic typography | `scripts/render_web.mjs` (deterministic HTML/CSS/SVG/Canvas/WebGL via local Chromium CDP, zero npm installs) | 30 or 60 fps |
| 3D product hero, camera fly-through, studio turntable | Blender (`blender --background` or optional Baku `ba` daemon via **hildegard-3d**) | 24 or 30 fps |
| Real product or mobile workflow | Clean screen capture staged and zoomed in **hildegard-video-edit** | 30 or 60 fps |
| Illustrated narrative / character reaction cuts | Consistent keyframe art + short video generations (**hildegard-film** + **hildegard-art**) | 24 fps |

Normalize every shot to one target resolution (`1920x1080` or `2560x1440` landscape, `1080x1920` vertical) and one delivery frame rate (`24` fps for filmic mixed-media, `30` fps for social/vertical demos, `60` fps for smooth interactive UI/canvas showcases) before final assembly.

## 2. Pacing and rhythm numbers

- **Hook in the first 1.5 seconds:** Never open with a slow black fade-in or a 4-second logo hold. Put a strong visual reveal, a live UI action, or a crisp pattern-interrupt cut inside the first 1.2 to 1.6 seconds.
- **Cut cadence:** High-energy mixed-media launch reels average 1.5 to 3.0 seconds per shot, alternating shot scale (wide stage -> tight UI/detail close-up -> reaction or typography hit). Hold longer (4 to 10 s) only when continuous on-screen interaction, shader motion, or cursor-led proof actively carries the viewer's eye.
- **Zero dead air:** Trim typing pauses, blank loading spinners, and static holds beyond reading time (`max(1.2, 0.25 * words)` seconds).
- **Audio-visual lock:** Derive cuts from the music beat grid (`frames_per_beat = fps * 60 / bpm`). Place percussive SFX hits 1 frame after the visual impact (a click, snap, or text slam lands on frame `k`; its sound transient hits on frame `k + 1`).
- **End-card restraint:** End on a single dark or brand-solid frame with the logo/product name and at most one actionable line (for example a single install command or URL), held steady for 1.5 to 2.5 seconds.

## 3. Deterministic web/canvas rendering with `render_web.mjs`

Write one self-contained HTML file that exposes `window.renderAt(t, frameIndex, fps)` as a pure function of `t` (seconds):

```html
<!doctype html>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: #090b10; color: #f4f6fb; font-family: system-ui, sans-serif; }
</style>
<canvas id="c"></canvas>
<script>
  const c = document.getElementById('c');
  const ctx = c.getContext('2d');
  const easeOutCubic = (u) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
  window.renderAt = (t) => {
    if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; }
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, c.width, c.height);
    const p = easeOutCubic(t / 1.2);
    ctx.fillStyle = '#5eead4';
    ctx.fillRect(c.width * 0.1, c.height * 0.45, c.width * 0.8 * p, 12);
  };
</script>
```

Render, verify byte-identical determinism across repeated probe frames, and produce an 8-frame inspection sheet in one command:

```sh
node <folder>/scripts/render_web.mjs scene.html shot.mp4 --seconds 4 --fps 60 --size 1920x1080 --verify-determinism --preview sheet.jpg
```

Rules for `render_web.mjs` scenes:
- Never use `Date.now()`, `performance.now()`, unseeded `Math.random()`, CSS `transition`/`animation`, or `requestAnimationFrame` loops; `--verify-determinism` fails immediately if any probe frame drifts by a single byte.
- Keep text inside the 5% safe margin, hold readable lines for at least `max(1.2, 0.25 * words)` seconds, and keep contrast at 4.5:1 for small text (3:1 for large display type).
- Open `sheet.jpg` and inspect every frame before assembling the final cut, then verify the finished export with `python3 -B <folder>/scripts/check_sync.py --video final.mp4 --max-freeze 0.5 --post-aac-lufs -14 --post-aac-peak -2.0`.
