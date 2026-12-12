// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = 'skills/hildegard-art/scripts/hand_pose.py';
const run = (...args: string[]) => spawnSync('python3', ['-B', script, ...args], { encoding: 'utf8' });

test('palm guides mirror 21 landmarks and reject malformed open hands before drawing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'palm guide '));
  try {
    const svg = join(dir, 'left.svg');
    const result = run('--side', 'left', '--svg', svg);
    assert.equal(result.status, 0, result.stderr);
    const left: number[][] = JSON.parse(result.stdout).points;
    const right: number[][] = JSON.parse(run('--side', 'right').stdout).points;
    assert.equal(left.length, 21);
    for (const [i, [x, y]] of left.entries()) assert.deepEqual(right[i], [1000 - x, y]);
    const original = readFileSync(svg, 'utf8');
    for (const digit of ['thumb', 'index', 'middle', 'ring', 'little'])
      assert.ok(original.includes(`id="${digit}"`));
    const pose = join(dir, 'pose.json');
    for (const points of [
      left.slice(1),
      [...left, left[20]],
      right,
      left.map((p, i) => (i === 8 ? left[7] : p)),
      left.map((p, i) => (i === 8 ? left[12] : i === 12 ? left[8] : p)),
      left.map((p, i) => (i === 20 ? [false, 100] : p)),
    ]) {
      writeFileSync(pose, JSON.stringify({ points }));
      const failure = run('--side', 'left', '--check', pose, '--svg', svg);
      assert.equal(failure.status, 1);
      assert.equal(JSON.parse(failure.stdout).ok, false);
      assert.equal(readFileSync(svg, 'utf8'), original);
    }
    writeFileSync(pose, result.stdout);
    assert.equal(run('--side', 'left', '--check', pose).status, 0);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('a guide rejects conflicting labels, folded wrists and overlapping strokes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'palm check '));
  try {
    const pose = join(dir, 'pose.json');
    const { points } = JSON.parse(run('--side', 'right').stdout);
    const slant = [
      [380, 430],
      [280, 270],
      [220, 170],
      [180, 90],
    ];
    const overlap = [
      ...points.slice(0, 5),
      ...slant,
      ...slant.map(([x, y]) => [x + 82, y]),
      ...points.slice(13),
    ];
    for (const invalid of [
      { side: 'left', points },
      { points: [[504, 696], ...points.slice(1)] },
      { points: overlap },
    ]) {
      writeFileSync(pose, JSON.stringify(invalid));
      const failure = run('--side', 'right', '--check', pose);
      assert.equal(failure.status, 1, JSON.stringify(invalid));
      assert.equal(JSON.parse(failure.stdout).ok, false);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});
