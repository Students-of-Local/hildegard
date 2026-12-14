// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { pacing, sampleFrames } from '../skills/hildegard-game/scripts/playtest.mjs';

test('frame pacing catches both sustained misses and a single freeze outside p95', () => {
  const smooth = Array.from({ length: 301 }, (_, i) => i * 17);
  assert.deepEqual(pacing(smooth), { p95: 17, stalls: 0, ok: true });
  assert.equal(pacing(smooth, 120).ok, false);
  smooth[300] += 100;
  assert.deepEqual(pacing(smooth), { p95: 17, stalls: 1, ok: false });
  for (const value of [NaN, Infinity, 0, '8000']) {
    smooth[300] = value;
    assert.throws(() => pacing(smooth));
    assert.throws(() => pacing(smooth.slice(0, 300), value));
  }
  assert.throws(() => pacing(Array(121).fill(17)));
  assert.throws(() => pacing([]));
});

test('a 120 Hz display still captures a stall at four seconds', async () => {
  let tick;
  const document = new EventTarget();
  const start = () =>
    runInNewContext(`(${sampleFrames})()`, {
      document,
      requestAnimationFrame: (fn) => {
        tick = fn;
      },
      cancelAnimationFrame() {},
    });
  const trace = start();
  tick(0);
  assert.equal(await trace.ready, true);
  for (let i = 1; i <= 708; i++) tick((i * 1000) / 120 + (i >= 480 ? 100 : 0));
  const times = await trace.done;
  assert.equal(pacing(times).stalls, 1);
  const first = start();
  tick(0);
  assert.equal(await first.ready, true);
  for (let i = 1; i <= 550; i++) tick(500 + i * 10);
  assert.equal(pacing(await first.done).stalls, 1);
  const draws = Array.from({ length: 121 }, (_, i) => (i * 1000) / 30);
  assert.equal(pacing(draws, 30, [0, 6000]).ok, false);
  assert.equal(pacing(draws, 30, [0, 4000]).ok, true);
  const hidden = start();
  document.dispatchEvent(new Event('visibilitychange'));
  await assert.rejects(hidden.done, /foreground/);
});
