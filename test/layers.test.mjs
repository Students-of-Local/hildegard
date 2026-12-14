// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import test from 'node:test';
import { frame, proof, stageTray, trayBoxes } from '../skills/hildegard-3d/scripts/layers.js';

const corners = (x) => Array.from({ length: 8 }, (_, i) => [x + (i & 1), (i >> 1) & 1, i >> 2]);

test('one shared frame keeps displaced meshes registered and rejects ambiguous selections', () => {
  const layers = { skeleton: ['A'], muscle: ['B'] };
  const plan = frame(layers, (name) => corners(name === 'A' ? -3 : 5));
  assert.deepEqual(plan.center, [1.5, 0.5, 0.5]);
  assert.deepEqual(plan.bounds[1].max, [6, 1, 1]);
  assert.equal(plan.span, Math.hypot(9, 1, 1));
  for (const bad of [{}, { a: [] }, { a: ['A'], b: ['A'] }])
    assert.throws(() => frame(bad, () => corners(0)));
  assert.throws(() => frame(layers, () => null), /Missing/);
  assert.throws(() => frame(layers, () => corners(NaN)), /Invalid/);
});

const report = {
  outer_mm: [30, 20, 12],
  bosses: [{ x_mm: 7, y_mm: 8, boss_od_mm: 4 }],
  fit: {
    schema: 'gantrel.fit.v1',
    wall_mm: 2,
    board: { min_mm: [3, 3, 5], max_mm: [27, 17, 6.6] },
    missing: [],
    unknown: [],
    parts: [{ side: 'B.Cu', ref: 'J1', min_mm: [1, 8, 3], max_mm: [7, 12, 5], conflicts: ['left'] }],
  },
};
test('mm convert once, with a separate layer for collisions', () => {
  const boxes = trayBoxes(report);
  assert.deepEqual(boxes.at(-1), {
    layer: 'Conflict',
    name: 'J1',
    center: [0.004, 0.01, 0.004],
    size: [0.006, 0.004, 0.002],
  });
  assert.deepEqual(boxes.at(-2).size, [0.004, 0.004, 0.003]);
  for (const change of [{ missing: ['X'] }, { unknown: ['Y'] }, { wall_mm: -1 }, { schema: 'other' }]) {
    assert.throws(() => trayBoxes({ ...report, fit: { ...report.fit, ...change } }));
  }
  for (const change of [{ x_mm: null }, { boss_od_mm: '4' }]) {
    assert.throws(
      () => trayBoxes({ ...report, bosses: [{ ...report.bosses[0], ...change }] }),
      /Invalid boss/,
    );
  }
  assert.throws(() => stageTray({ context: { scene: { objects: [{}] } } }, report), /empty/);
});

test('a failed render restores visibility and camera and unlinks temporary data', async () => {
  const obj = {
    name: 'A',
    type: 'MESH',
    modifiers: [],
    hide_render: true,
    evaluated_get: () => ({
      data: { vertices: [1] },
      bound_box: corners(0),
      matrix_world: { matmul: (p) => p },
    }),
  };
  const removed = [];
  const original = {};
  const scene = { objects: [obj], camera: original, render: {}, collection: { objects: { link() {} } } };
  const context = {
    scene,
    view_layer: { objects: { get: () => obj }, update() {} },
    evaluated_depsgraph_get() {},
  };
  const camera = {},
    lens = {};
  const store = (value) => ({ new: () => value, remove: (v) => removed.push(v) });
  const data = { cameras: store(lens), objects: store(camera) };
  const Vector = (p) => ({
    toArray: () => p,
    normalized() {
      return this;
    },
    mul() {
      return this;
    },
    add() {
      return this;
    },
    sub() {
      return this;
    },
    to_track_quat() {
      return this;
    },
    to_euler() {
      return this;
    },
  });
  const ba = {
    render: {
      frame() {
        assert.equal(scene.camera, camera);
        assert.equal(obj.hide_render, false);
        throw Error('injected');
      },
    },
  };
  await assert.rejects(proof({ bpy: { context, data }, ba, Vector }, { a: ['A'] }, '.'), /injected/);
  assert.deepEqual(removed, [camera, lens]);
  assert.equal(obj.hide_render, true);
  assert.equal(scene.camera, original);
  obj.modifiers.push({ type: 'ARRAY', show_render: true, show_viewport: false });
  const run = () => proof({ bpy: { context, data }, ba, Vector }, { a: ['A'] }, '.');
  await assert.rejects(run(), /ARRAY/);
  assert.equal(removed.length, 2);
  obj.modifiers.length = 0;
  scene.objects.push({ ...obj });
  await assert.rejects(run(), /Ambiguous/);
  scene.objects.pop();
  Object.defineProperty(obj, 'hide_render', {
    set(v) {
      if (v) throw Error('restore');
      this.hidden = v;
    },
    get() {
      return this.hidden ?? true;
    },
  });
  await assert.rejects(run(), /injected.*restore/);
  assert.deepEqual(removed, [camera, lens, camera, lens]);
  assert.equal(scene.camera, original);
});
