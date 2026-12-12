// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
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
    const wav = join(dir, 'chime.wav');
    writeFileSync(
      mesh,
      'v 0 0 0\nv 10 0 0\nv 10 10 0\nv 0 10 0\nv 0 0 10\nv 10 0 10\nv 10 10 10\nv 0 10 10\nf 4 3 2 1\nf 5 6 7 8\nf 1 2 6 5\nf 2 3 7 6\nf 3 4 8 7\nf 4 1 5 8\n',
    );
    execFileSync(py, [
      resolve(import.meta.dirname, '../skills/hildegard-music/scripts/sfx.py'),
      'notification_chime',
      wav,
    ]);
    function review(kind: string, data: object, failure?: string, flagFirst = false) {
      writeFileSync(spec, JSON.stringify(data));
      const script = resolve(import.meta.dirname, `../tools/review_${kind}.py`);
      const argv = flagFirst ? ['-I', script, '--strict', spec] : ['-I', script, spec, '--strict'];
      const result = spawnSync(py, argv, { encoding: 'utf8' });
      const report = JSON.parse(result.stdout);
      assert.equal(result.status, failure ? 1 : 0, result.stderr);
      assert.equal(report.passed, !failure);
      assert.deepEqual(report.failed, failure ? [failure] : []);
    }
    review('mesh', { path: mesh, size_mm: [10, 10, 10], print: true });
    review('mesh', { path: mesh, size_mm: [10, 10, 55], print: true }, 'size');
    review('mesh', { path: mesh, size_mm: [10, 10, 55], print: true }, 'size', true);
    const alone = spawnSync(py, ['-I', resolve(import.meta.dirname, '../tools/review_mesh.py'), '--strict'], {
      encoding: 'utf8',
    });
    assert.equal(alone.status, 1);
    assert.equal(JSON.parse(alone.stdout).passed, false);
    const lax = spawnSync(py, ['-I', resolve(import.meta.dirname, '../tools/review_mesh.py'), spec], {
      encoding: 'utf8',
    });
    assert.equal(lax.status, 0);
    assert.equal(JSON.parse(lax.stdout).passed, false);
    review('media', { path: wav, seconds: 2.35 });
    review('media', { path: wav, seconds: 30 }, 'length');
    review('media', { path: wav, seconds: 30 }, 'length', true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
