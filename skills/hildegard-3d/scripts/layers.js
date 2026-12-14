// SPDX-License-Identifier: AGPL-3.0-only
// Inject the Baku program globals so geometry and selection can also run under Node.
const axes = [0, 1, 2];

export function frame(groups, corners) {
  const layers = Object.entries(groups);
  if (!layers.length || layers.length > 12) throw Error('Choose 1 to 12 layers');
  const names = new Set();
  const bounds = layers.map(([label, members]) => {
    if (!label.trim() || !Array.isArray(members) || !members.length) throw Error('Empty layer');
    const min = axes.map(() => Infinity);
    const max = axes.map(() => -Infinity);
    for (const name of members) {
      if (typeof name !== 'string' || !name || names.has(name))
        throw Error(`Invalid or repeated mesh: ${name}`);
      names.add(name);
      const points = corners(name);
      if (points?.length !== 8) throw Error(`Missing mesh bounds: ${name}`);
      for (const point of points) {
        for (const i of axes) {
          if (!Number.isFinite(point[i])) throw Error(`Invalid corner: ${name}`);
          min[i] = Math.min(min[i], point[i]);
          max[i] = Math.max(max[i], point[i]);
        }
      }
    }
    return { label, min, max };
  });
  const min = axes.map((i) => Math.min(...bounds.map((b) => b.min[i])));
  const max = axes.map((i) => Math.max(...bounds.map((b) => b.max[i])));
  const span = Math.hypot(...axes.map((i) => max[i] - min[i]));
  if (!(span > 0) || !Number.isFinite(span)) throw Error('Degenerate assembly');
  return { bounds, center: axes.map((i) => (min[i] + max[i]) / 2), span };
}

export async function proof({ bpy, Vector, ba }, groups, folder) {
  const { data, context } = bpy;
  const scene = context.scene;
  if (scene.render.use_border || scene.render.pixel_aspect_x !== scene.render.pixel_aspect_y) {
    throw Error('Use a full frame with square pixels');
  }
  const objects = Array.from(scene.objects).filter((o) => !['LIGHT', 'CAMERA'].includes(o.type));
  const seen = new Set(),
    ambiguous = new Set();
  for (const { name } of objects) {
    if (seen.has(name)) ambiguous.add(name);
    seen.add(name);
  }
  const graph = context.evaluated_depsgraph_get();
  const plan = frame(groups, (name) => {
    if (ambiguous.has(name)) throw Error(`Ambiguous mesh: ${name}`);
    const object = context.view_layer.objects.get(name);
    if (object?.type !== 'MESH') throw Error(`Expected a mesh in the active view layer: ${name}`);
    for (const m of object.modifiers) {
      if (
        m.show_render !== m.show_viewport ||
        (m.show_render &&
          (m.type === 'NODES' || (['SUBSURF', 'MULTIRES'].includes(m.type) && m.levels !== m.render_levels)))
      )
        throw Error(`Bake a review copy of ${name}: ${m.type} can change render bounds`);
    }
    const mesh = object.evaluated_get(graph);
    if (!mesh.data.vertices.length) throw Error(`Empty mesh: ${name}`);
    return Array.from(mesh.bound_box, (p) => mesh.matrix_world.matmul(Vector(p)).toArray());
  });
  const layers = Object.entries(groups);
  const rows = [['All', layers.flatMap(([, names]) => names)], ...layers];
  const previous = scene.camera;
  const visibility = objects.map((o) => [o, o.hide_render]);
  const lens = data.cameras.new('Layer proof');
  let camera;
  const images = [];
  const labels = [];
  const failures = [];
  try {
    camera = data.objects.new('Layer proof', lens);
    scene.collection.objects.link(camera);
    scene.camera = camera;
    lens.type = 'ORTHO';
    lens.ortho_scale = plan.span * 1.1;
    lens.clip_start = plan.span / 100;
    lens.clip_end = plan.span * 5;
    const target = Vector(plan.center);
    for (const [label, members] of rows) {
      const visible = new Set(members);
      for (const obj of objects)
        if (obj.hide_render === visible.has(obj.name)) obj.hide_render = !obj.hide_render;
      for (const [view, direction] of [
        ['Front', [0, -1, 0]],
        ['Side', [1, 0, 0]],
        ['Top', [0, 0, 1]],
        ['Oblique', [1, -1, 1]],
      ]) {
        camera.location = target.add(
          Vector(direction)
            .normalized()
            .mul(2 * plan.span),
        );
        camera.rotation_euler = target.sub(camera.location).to_track_quat('-Z', 'Y').to_euler();
        context.view_layer.update();
        const still = await ba.render.frame({
          path: `${folder}/view-${images.length}.png`,
          preset: 'workbench',
          width: 512,
          height: 512,
          camera: camera.name,
        });
        images.push(still.path);
        labels.push(`${label} / ${view}`);
      }
    }
  } catch (error) {
    failures.push(error);
  } finally {
    const restore = (action) => {
      try {
        action();
      } catch (error) {
        failures.push(error);
      }
    };
    restore(() => {
      scene.camera = previous;
    });
    for (const [obj, hidden] of visibility)
      restore(() => {
        if (obj.hide_render !== hidden) obj.hide_render = hidden;
      });
    if (camera) restore(() => data.objects.remove(camera, { do_unlink: true }));
    restore(() => data.cameras.remove(lens));
    restore(() => context.view_layer.update());
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length) throw Error(failures.map(String).join(' / '));
  const sheet = await ba.render.contact_sheet({
    images,
    labels,
    cols: 4,
    label_scale: 2,
    label_position: 'above',
    path: `${folder}/layers.png`,
    tile_width: 360,
    tile_height: 360,
  });
  return { ...plan, path: sheet.path, cells: sheet.cells };
}

// The report is data only. Numeric filenames and actual Blender object names stay independent of labels.
export function trayBoxes({ fit, outer_mm: outer, bosses }) {
  if (fit?.schema !== 'gantrel.fit.v1' || !Array.isArray(fit.parts)) throw Error('Expected gantrel.fit.v1');
  if (fit.missing?.length || fit.unknown?.length) throw Error('Resolve incomplete footprint coverage first');
  const boxes = [];
  function box(layer, name, min, max) {
    for (const p of [min, max]) {
      if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) throw Error('Invalid mm bounds');
    }
    if (axes.some((i) => max[i] <= min[i])) throw Error('Inverted mm bounds');
    boxes.push({
      layer,
      name,
      center: axes.map((i) => (max[i] + min[i]) / 2000),
      size: axes.map((i) => (max[i] - min[i]) / 1000),
    });
  }
  const [x, y, z] = outer;
  const w = fit.wall_mm;
  box('Tray', 'Floor', [0, 0, 0], [x, y, w]);
  box('Tray', 'Left', [0, 0, w], [w, y, z]);
  box('Tray', 'Right', [x - w, 0, w], [x, y, z]);
  box('Tray', 'Front', [w, 0, w], [x - w, w, z]);
  box('Tray', 'Back', [w, y - w, w], [x - w, y, z]);
  box('Board', 'PCB', fit.board.min_mm, fit.board.max_mm);
  for (const [i, boss] of bosses.entries()) {
    const { x_mm: cx, y_mm: cy, boss_od_mm: d } = boss;
    if (![cx, cy, d].every(Number.isFinite) || d <= 0) throw Error('Invalid boss');
    box('Tray', `Boss ${i + 1}`, [cx - d / 2, cy - d / 2, w], [cx + d / 2, cy + d / 2, fit.board.min_mm[2]]);
  }
  for (const part of fit.parts) {
    if (
      !['F.Cu', 'B.Cu'].includes(part.side) ||
      typeof part.ref !== 'string' ||
      !part.ref.trim() ||
      !Array.isArray(part.conflicts)
    )
      throw Error('Invalid component');
    box(part.conflicts.length ? 'Conflict' : part.side, part.ref, part.min_mm, part.max_mm);
  }
  return boxes;
}

export function stageTray(bpy, report) {
  const scene = bpy.context.scene;
  if (scene.objects.length || scene.unit_settings.scale_length !== 1) throw Error('Use an empty metre scene');
  const groups = {};
  const colors = {
    Tray: [0.22, 0.3, 0.41],
    Board: [0.04, 0.36, 0.22],
    'F.Cu': [0.78, 0.55, 0.2],
    'B.Cu': [0.32, 0.53, 0.82],
    Conflict: [1, 0.06, 0.02],
  };
  for (const { layer, name, center, size } of trayBoxes(report)) {
    bpy.ops.mesh.primitive_cube_add({ size: 1, location: center });
    const obj = bpy.context.object;
    obj.name = name;
    obj.scale = size;
    obj.color = [...colors[layer], 1];
    groups[layer] ??= [];
    groups[layer].push(obj.name);
  }
  scene.display.shading.color_type = 'OBJECT';
  bpy.context.view_layer.update();
  return groups;
}
