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
    const { points } = JSON.parse(run('--side', 'left').stdout);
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
      { side: 'right', points },
      { points: [[504, 696], ...points.slice(1)] },
      { points: overlap },
    ]) {
      writeFileSync(pose, JSON.stringify(invalid));
      const failure = run('--side', 'left', '--check', pose);
      assert.equal(failure.status, 1, JSON.stringify(invalid));
      assert.equal(JSON.parse(failure.stdout).ok, false);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('upright unmirrored palms use the subject’s anatomical side in JSON and SVG', () => {
  const dir = mkdtempSync(join(tmpdir(), 'palm orientation '));
  try {
    for (const side of ['left', 'right']) {
      const svg = join(dir, side + '.svg');
      const output = run('--side', side, '--svg', svg);
      const { points } = JSON.parse(output.stdout);
      const sign = side === 'right' ? 1 : -1;
      assert.ok(points[12][1] < points[0][1]);
      for (const tip of [8, 12, 16, 20]) assert.ok(sign * (points[4][0] - points[tip][0]) > 0);
      const source = readFileSync(svg, 'utf8');
      for (const [i, name] of ['thumb', 'index', 'middle', 'ring', 'little'].entries()) {
        const line = source.split('\n').find((line) => line.includes(`id="${name}"`));
        assert.ok(line?.includes(`points="${points.slice(1 + 4 * i, 5 + 4 * i).join(' ')}"`));
      }
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('a folded digit or buried thumb never replaces the last good guide', () => {
  const dir = mkdtempSync(join(tmpdir(), 'palm edits '));
  try {
    const pose = join(dir, 'edit.json');
    const svg = join(dir, 'guide.svg');
    for (const side of ['left', 'right']) {
      const { points } = JSON.parse(run('--side', side, '--svg', svg).stdout);
      const original = readFileSync(svg, 'utf8');
      const sign = points[4][0] < points[20][0] ? 1 : -1;
      for (const [i, edit] of [
        [
          17,
          [
            [706, 474],
            [835, 473],
            [706, 472],
            [826, 471],
          ],
        ],
        [
          1,
          [
            [500, 695],
            [390, 640],
            [280, 585],
            [165, 530],
          ],
        ],
      ] as const) {
        const revised = points.slice();
        revised.splice(i, 4, ...edit.map(([x, y]) => [sign === 1 ? x : 1000 - x, y]));
        writeFileSync(pose, JSON.stringify({ points: revised }));
        assert.equal(run('--side', side, '--check', pose, '--svg', svg).status, 1);
        assert.equal(readFileSync(svg, 'utf8'), original);
      }
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('the full digit stays outside the palm and its construction spokes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'palm boundary '));
  try {
    const pose = join(dir, 'edit.json');
    const svg = join(dir, 'guide.svg');
    const { points } = JSON.parse(run('--side', 'left').stdout);
    for (const side of ['left', 'right']) {
      run('--side', side, '--svg', svg);
      const original = readFileSync(svg, 'utf8');
      for (const [wrist, start, digit, error] of [
        [
          650,
          1,
          [
            [450, 695],
            [449, 540],
            [300, 535],
            [160, 530],
          ],
          /thumb|palm/,
        ],
        [
          825,
          1,
          [
            [550, 695],
            [549, 590],
            [390, 545],
            [170, 535],
          ],
          /thumb|palm/,
        ],
        [
          504,
          17,
          [
            [504, 650],
            [690, 530],
            [790, 380],
            [826, 224],
          ],
          /palm|knuckle/,
        ],
        [
          504,
          17,
          [
            [706, 474],
            [835, 440],
            [706, 356],
            [826, 240],
          ],
          /folding/,
        ],
      ] as const) {
        const edited: number[][] = points.slice();
        edited[0] = [wrist, 904];
        edited.splice(start, 4, ...digit.map(([x, y]) => [x, y]));
        const coords = side === 'left' ? edited : edited.map(([x, y]) => [1000 - x, y]);
        writeFileSync(pose, JSON.stringify({ points: coords }));
        const res = run('--side', side, '--check', pose, '--svg', svg);
        assert.equal(res.status, 1);
        assert.match(JSON.parse(res.stdout).fix, error);
        assert.equal(readFileSync(svg, 'utf8'), original);
      }
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});
