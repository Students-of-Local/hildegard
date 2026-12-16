# Warm headless Blender with Baku (optional)

[Baku](https://anoma.ly/baku/) ([GitHub](https://github.com/anomalyco/baku), `ba`, GPL-3.0-or-later) runs a persistent headless Blender 5.3+ daemon on Linux x86_64, macOS Apple silicon, and Windows x64 over a CLI and MCP server. Agents script it in Psychoscript (bpy-style JavaScript, plus erasable TypeScript `.ts`/`.mts` or `typescript: true`; no CPython) with scene snapshots, atomic file rollback, and idle VRAM parking. Treat it strictly as an optional external process the user already installed; never vendor, link, or auto-install it.

## When to use Baku vs `blender --background`

- **Use Baku (`ba`)** when `command -v ba` succeeds and you are doing multi-round sculpted/scene modeling, look-dev lighting passes, GPU fluids/hair, or multi-shot 3D film renders where cold-starting Blender every round wastes minutes.
- **Keep `scripts/blender_kit.py` + `blender --background`** as the default in CI, on machines without `ba`, or for small local models that need one self-contained Python build script.

## Workflow

1. **Check installation and version first:**
   ```sh
   command -v ba && ba --version && ba daemon list
   ```
   If `ba` is absent, tell the user and fall back to `scripts/blender_kit.py` without installing anything yourself. In a sandbox where `~/.baku` is read-only, set `BAKU_RUNTIME_DIR=/tmp/baku`. To reuse compiled shaders and kernels across runs, set `BAKU_CACHE_DIR` before startup. Use `ba guide`, `ba describe <command>`, `ba search <words>`, and `ba --session "$job" schema.describe <RNA type>` instead of guessing API names. On `0.7+`, `ba update --check` and `ba changelog --since <prev>` inspect releases without modifying the install.
2. **Keep one source script + atomic rollback + one-call review.** Keep edits in Psychoscript ES modules (`--module_paths`), one `script.run` per round. Failed atomic runs and `snapshot.restore` roll back both scene edits and tracked `fs.write` / `fs.write_bytes` / `image.save` files; pass `rollback: true` to probe with temporary geometry without mutating the scene. On `0.6.1+`, use `script.run` with `post: {save, preview, log}` (a fresh `.blend` path each round) to save, render a comparison preview (`preview: {reference: "//target.png"}` returns an alignment, exposure, colour-cast, and contrast `guide`), and append a JSONL log line in one call.
3. **Run fast pre-Cycles checks before full renders (`0.7+`).**
   - Check framing and intersections in under a second with `await ba.camera.project({objects, exact: true, occlusion: true})` and `await ba.scene.overlaps({objects, exact: true})`.
   - Inspect multiple angles without creating scene cameras by passing `view` / `views` (`location`, `target`, `lens`) and `preset: "wireframe"` or `"workbench"` to `render.frame` / `render.contact_sheet`.
   - Run `ba lint --frames 1:48 --step 2` (or `await ba.scene.lint(...)`) to catch evaluated mesh crossings, containment, and UV stretch/density/winding/missing-UV issues (`--save-baseline` / `--baseline` diffs rounds; `--crops DIR` highlights ambiguous hits; `--fail-on error|warning` exits 6). Bake live simulation caches before linting a frame range.
   - Run `await ba.scene.validate({targets: ...})` before final save to catch broken drivers, missing images/materials, support contact gaps, and light blockers.
4. **Use native GPU physics, textures, and extensions instead of hand-rolled JS math (`0.7+`).**
   - Search installed/default extensions first with `ba ext list --query "<task>"` and load via `await ba.extensions.use(...)` (for example `baku.blood-motion` for camera solves and cropped Cycles passes).
   - Use `ba fluid presets` / `ba.fluid.solve(...)` (`ba-fluid-gpu` for liquids, thin films, shallow water, smoke/fire OpenVDB, and V5 multi-recipe mixing with `.scalars` foam/wetting) and `ba-hair-gpu` (guide strands + PC2 caches) for physical sims.
   - Use `ba texture extract|delight|project` for tileable/delighted PBR textures and multi-view UV bakes, and `ba image stats` / `ba image diff --sequence` for frame QA and freeze detection.
5. **Always run the geometry gate after export:**
   Export the deliverable mesh (`model.glb` Y-up metres for web/games, or `model.stl` Z-up millimetres for 3D print) from the warm scene (`asset.export` reports glTF costs, checks budgets, and can cap `max_texture_edge` without altering scene images), then run:
   ```sh
   python3 -B <folder>/scripts/review_mesh.py --strict spec.json
   ```
   For game assets, also run `python3 -B <folder>/scripts/check_game_asset.py model.glb`. A warm render looks convincing even when faces are inside out or the scale is off by 1000x; never skip `review_mesh.py` and the 8-view contact sheet.
6. **For 3D film shots and conform (`0.7+`):** lock frame rate, camera lens, and color management (`AgX` or `Standard` sRGB) across every shot, render frame sequences, and inspect the contact sheet before cutting them into the edit. On Baku `0.7+`, `ba edit conform`, `ba edit build`, `ba edit get`, `ba edit help mix` (48 kHz stems, ducking, native biquads/dynamics/denoiser, BS.1770-4 loudness), `ba edit verify` (loudness and true peak on decoded AAC), and `ba edit export` (`baku.take/1` or `--audio-only`) can assemble and verify PNG sequences with WAV stems natively.
7. **Check the motion.** Use a unique session. Open once with `ba --session "$job" session.open --path "$scene"`.
   In `ba --session "$job" script -`, key a pose with `ob.keyframe_insert('rotation_euler', {frame: 13})` on a live object.
   Run `ba --session "$job" render.contact_sheet --frames '[1,7,13,19,25]' --cols 5 --preset workbench --path "$sheet"`.
   Scrub arcs and contacts for sliding and tangencies. Check lighting separately with the scene preset.
   Save to a new path with `ba --session "$job" session.save --path "$take"` before `ba --session "$job" session.shutdown`.

## Compare a layered model in place

Open a copy in a uniquely named Baku session. Keep a record of the model revision, license,
attribution, units, neutral pose and modifications. With an atlas, check rights per structure.
The [Z-Anatomy source](https://github.com/Z-Anatomy/Models-of-human-anatomy) and
[seven-layer atlas](https://github.com/SeemaBansal1/3d-human-body-anatomy) illustrate why.
Keep the layers registered. Never center each imported file separately. If Baku lacks the
Draco decoder, import the compressed GLBs in desktop Blender and open its saved copy once.

List the actual names in the active view layer. Blender may append `.001` on import.
Use disjoint groups of uniquely named meshes. Match modifier visibility and subdivision
levels between viewport and render. For Geometry Nodes or render-dependent changes, bake
a disposable copy at the intended settings and confirm its extents before framing. Check left and right from the subject’s perspective.
For a knee study, trace the patella against the femur in profile, then check the sweep
of the quadriceps from the front. Repeat after posing. A neutral atlas gives landmarks,
not proof of joint motion or tissue deformation.

Copy `scripts/layers.js` to the work folder. Run there with an existing session.
Use a new output folder each round. The script writes numbered stills and a labeled sheet.

```sh
ba --session study script - <<'JS'
return Array.from(C.view_layer.objects, o => o.name).filter(n => /femur|patella|vastus/i.test(n))
JS
mkdir round1
ba --session study script - --module_paths "$PWD" --params "{\"out\":\"$PWD/round1\"}" <<'JS'
import { proof } from './layers.js'
const layers = {
  Bone: ['Femur.l.001', 'Patella.l.001'],
  Muscle: ['Vastus lateralis muscle.l.001', 'Vastus medialis muscle.l.001']
}
return await proof({bpy, Vector, ba}, layers, params.out)
JS
```

Read each column down at the same scale. Compare front, side, top and oblique contours.
The helper uses evaluated world bounds in scene units and restores the camera and object
render flags. Use a single view layer with visible collections, no visibility drivers,
square pixels and no render border. Check for blank tiles in the cells file. Workbench
shows shape. Judge finish, reflections and seams separately under the final lights.

## Show a PCB fit report

For a product study, have engineering run Gantrel’s `enclosure --envelopes` check.
Put its complete JSON output beside the helper as `fit.json`. Resolve missing references
first. Use a fresh, empty metre scene. Red shows the boxes that failed a clearance check.

```sh
mkdir tray
ba --session tray-study script - --module_paths "$PWD" --params "{\"out\":\"$PWD/tray\"}" <<'JS'
import { stageTray, proof } from './layers.js'
import report from './fit.json' with { type: 'json' }
const layers = stageTray(bpy, report)
return await proof({bpy, Vector, ba}, layers, params.out)
JS
```

The diagram uses rectangular bounds, including square bounds for round bosses. Inspect
the actual component and enclosure geometry in CAD. For final product art, replace the
boxes with approved geometry such as a [pcb2blender](https://github.com/30350n/pcb2blender)
export. Check board width and two asymmetric mount centers before setting materials.
