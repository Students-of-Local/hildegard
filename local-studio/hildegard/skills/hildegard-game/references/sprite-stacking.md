# Fake-3D voxel sprite stacking

Sprite stacking draws a 3D object by layering a vertical stack of 2D horizontal cross-section slices (`layer_00` at the base through `layer_N` at the top). Rotating every slice by the same angle `theta` and shifting each slice upward by `z * z_step` creates crisp, readable isometric 3D rotation in pure 2D Canvas, HTML5 games, or Godot/Phaser/Three.js without heavy mesh rigs.

## Core rendering math

1. **Pixel crispness:** Always set `ctx.imageSmoothingEnabled = false` on the 2D context so voxel edges stay sharp instead of turning muddy during rotation.
2. **Perspective squash:** Apply `ctx.scale(1, 0.56)` (around `0.50` to `0.62`) before `ctx.rotate(theta)` so the stack reads as a true three-quarter isometric diorama rather than a flat top-down pancake.
3. **Vertical z-step:** Offset slice `z` by `y = baseY - z * zStep` where `zStep` is `1.5` to `3.5` logical pixels scaled to canvas size. Too small collapses the height; too large exposes horizontal gaps between layers.
4. **Baked ambient occlusion & cast shadow:** Darken lower slices (`0.70` brightness at `z = 0` rising to `1.05` at the top) and draw a soft dark footprint ellipse under `z = 0` so the object grounds firmly on the surface.

## Choosing a slice source

- **Procedural voxel slices (zero external assets):** Paint `24x24` to `64x64` offscreen slice canvases bottom-to-top using signed-distance shapes (disks, rings, rects) or a 2D ASCII voxel map. Works offline in any headless browser and renders deterministically at 60 fps.
- **Multi-view sprite sheet conversion (optional MIT tool):** When turning an existing 4-view orthographic pixel-art sheet (`front`, `back`, `left`, `right`) into a stacked horizontal slice sheet, you can use the open-source MIT project [danielwh2/sprite-stacking](https://github.com/danielwh2/sprite-stacking) as an optional local preprocessor, then load the resulting PNG slices into your game loop.

## Checklist before shipping

- Verify rotation at `0`, `90`, `180`, and `270` degrees so no side looks paper-thin or misaligned.
- Keep slice count between `16` and `48` for crisp silhouette and `60 fps` budget on integrated GPUs.
- Confirm the cast shadow and highlight rim stay anchored to the object's base across the full orbit.
