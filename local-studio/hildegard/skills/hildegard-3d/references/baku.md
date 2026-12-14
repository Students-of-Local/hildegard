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
