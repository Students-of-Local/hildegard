// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

test('a dropped reference fails even when another field improves', () => {
  const out = execFileSync('python3', ['-B', 'evals/creative/paired.py', 'control'], { encoding: 'utf8' });
  assert.match(out, /Veto verified .*lost.*ref_audio/);
  assert.match(out, /Rejected absent pair/);
});
