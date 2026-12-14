// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import test from 'node:test';
import { pacing } from '../skills/hildegard-game/scripts/playtest.mjs';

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
