# Warm headless Blender with Baku (optional)

[Baku](https://github.com/anomalyco/baku) (`ba`, GPL-3.0-or-later) runs a persistent headless Blender 5+ daemon over a CLI and MCP server with scene snapshots, exact rollback, and idle VRAM parking. Treat it strictly as an optional external process the user already installed on macOS or Linux; never vendor, link, or auto-install it.

## When to use Baku vs `blender --background`

- **Use Baku (`ba`)** when `command -v ba` succeeds and you are doing multi-round sculpted/scene modeling, look-dev lighting passes, or multi-shot 3D film renders where cold-starting Blender every round wastes minutes.
- **Keep `scripts/blender_kit.py` + `blender --background`** as the default on Windows, in CI, on machines without `ba`, or for small local models that need one self-contained Python build script.

## Workflow

1. **Check installation first:**
   ```sh
   command -v ba && ba daemon list
   ```
   If `ba` is absent, tell the user and fall back to `scripts/blender_kit.py` without installing anything yourself.
2. **Keep one source script + snapshot before risky edits.** Use Baku's snapshot/rollback commands before destructive booleans, remeshes, or camera/lighting experiments so a bad pass reverts cleanly instead of leaving orphaned meshes or materials.
3. **Render viewport or Cycles stills per round** for look-dev and camera blocking, then export the deliverable mesh (`model.glb` Y-up metres for web/games, or `model.stl` Z-up millimetres for 3D print) from the warm scene.
4. **Always run the geometry gate after export:**
   ```sh
   python3 -B <folder>/scripts/review_mesh.py --strict spec.json
   ```
   For game assets, also run `python3 -B <folder>/scripts/check_game_asset.py model.glb`. A warm render looks convincing even when faces are inside out or the scale is off by 1000x; never skip `review_mesh.py` and the 8-view contact sheet.
5. **For 3D film shots:** lock frame rate, camera lens, and color management (`AgX` or `Standard` sRGB) across every shot, render frame sequences or MP4s, and inspect the contact sheet before cutting them into the edit.
6. **Check the motion.** Use a unique session. Open once with `ba --session "$job" session.open --path "$scene"`.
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
