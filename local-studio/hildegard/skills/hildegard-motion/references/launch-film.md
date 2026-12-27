# Launch films and mixed-media motion

Choose the medium that lets the viewer see the promised change. A continuous take may carry the whole piece.
If the brief calls for abstraction, let a change in form, light or timing do the work. For claims about a product,
show the actual action and result. Label reconstructions and keep them distinct from evidence.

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

## 2. Let the shot decide its timing

Compare two openings using the same material. In one, let viewers anticipate the change. In the other, show
the outcome and then reveal the cause. Mute both and remove decorative movement. Keep the version where a
fresh viewer can locate the event and recall the essential point. With no viewer, leave comprehension open.

Try a stationary camera against one move that reveals a relationship. Mark the anchor and two framings.
For a smooth departure and landing, clamp normalized time `u` to [0,1] and interpolate with `u*u*(3-2*u)`.
For continuous travel match velocity across the seam instead of easing to a stop twice. Plot the subject's
screen position over the move. Step through the fastest section and the settle in each crop. Watch for an
edge cutting a hand, a label crossing the focus of attention or a camera still drifting as the answer arrives.

Let the intended gesture, room sound, speech or silence set the rhythm. Test an accent against no accent.
Bring a label in with its subject. Keep a rate's units, denominator, population and scope visible together.
Retain the distinction between a measured result and a hypothesis. Check the encoded phone view at speed.
Give the viewer time to finish reading or simplify the wording without losing qualifications.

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
- Check readable contrast and sight lines against the actual imagery. Verify destination dimensions and active controls against the current platform guidance. Compare a small preview and the full release.
- Inspect `sheet.jpg`, then replay the encoded film. For continuous motion with a mastered mix, run `python3 -B <folder>/scripts/check_sync.py --video final.mp4 --max-freeze 0.5 --post-aac-lufs -14 --post-aac-peak -2.0` with the requested limits. For a deliberate hold use `--static` in place of the freeze check. Omit audio limits on silent cuts.
