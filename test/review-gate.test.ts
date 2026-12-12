// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');

test('strict reviews distinguish measured failures from a successful checker run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'review files '));
  try {
    const spec = join(dir, 'spec.json');
    const mesh = join(dir, 'cube.obj');
    writeFileSync(
      mesh,
      'v 0 0 0\nv 10 0 0\nv 10 10 0\nv 0 10 0\nv 0 0 10\nv 10 0 10\nv 10 10 10\nv 0 10 10\nf 4 3 2 1\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n',
    );
    function review(kind: string, data: object, failure?: string) {
      writeFileSync(spec, JSON.stringify(data));
      const result = spawnSync(py, ['-I', resolve(`tools/review_${kind}.py`), spec, '--strict'], {
        encoding: 'utf8',
      });
      const report = JSON.parse(result.stdout);
      assert.equal(result.status, failure ? 1 : 0, result.stderr);
      assert.equal(report.passed, !failure);
      assert.deepEqual(report.failed, failure ? [failure] : []);
    }
    review('mesh', { path: mesh, size_mm: [10, 10, 10], print: true });
    review('mesh', { path: mesh, size_mm: [10, 10, 55], print: true }, 'size');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
