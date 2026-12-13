// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const script = resolve(import.meta.dirname, '../skills/hildegard-motion/scripts/make_gif.py');

function hasFfmpegAndPil(): boolean {
  if (spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status !== 0) return false;
  return spawnSync(py, ['-c', 'import PIL, numpy'], { encoding: 'utf8' }).status === 0;
}

test('make_gif.py validates specs and missing inputs before invoking ffmpeg', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-gif-val-'));
  try {
    const spec = join(dir, 'spec.json');
    const out = join(dir, 'out.gif');
    writeFileSync(spec, JSON.stringify({ size: '101x100', image: 'x.png' }));
    const r1 = spawnSync(py, ['-B', script, spec, out], { encoding: 'utf8' });
    assert.notEqual(r1.status, 0);
    assert.match(r1.stderr, /even integers/);

    writeFileSync(spec, JSON.stringify({ size: '240x240', image: 'missing.png' }));
    const r2 = spawnSync(py, ['-B', script, spec, out], { encoding: 'utf8' });
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /not found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('make_gif.py renders a Bayer-dithered CRT looping GIF, MP4, and preview sheet', (t) => {
  if (!hasFfmpegAndPil()) {
    t.skip('ffmpeg, Pillow, or numpy not available');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'hg-gif-run-'));
  try {
    const img = join(dir, 'portrait.png');
    execFileSync(py, [
      '-c',
      `from PIL import Image, ImageDraw
im = Image.new("RGB", (320, 400), (14, 18, 22))
d = ImageDraw.Draw(im)
d.ellipse((70, 50, 250, 230), fill=(210, 200, 185))
d.rectangle((148, 255, 172, 360), fill=(245, 240, 220))
d.rectangle((115, 285, 205, 305), fill=(245, 240, 220))
im.save(${JSON.stringify(img)})`,
    ]);
    const spec = join(dir, 'spec.json');
    const gif = join(dir, 'out.gif');
    const mp4 = join(dir, 'out.mp4');
    const preview = join(dir, 'sheet.jpg');
    writeFileSync(
      spec,
      JSON.stringify({
        image: 'portrait.png',
        size: '240x300',
        fps: 12,
        seconds: 1.5,
        palette: 'phosphor',
        pixel_scale: 2,
        rgb_pulse: 4,
        scanlines: 0.2,
        hud: true,
        lines: ['HOLY', 'HOLY', 'HOLY'],
      }),
    );

    const r = spawnSync(py, ['-B', script, spec, gif, '--mp4', mp4, '--preview', preview, '--max-mb', '4'], {
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.equal(r.status, 0, r.stderr);
    const report = JSON.parse(r.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.frames, 18);
    assert.ok(report.size_mb > 0 && report.size_mb <= 4);
    assert.ok(existsSync(gif));
    assert.ok(existsSync(mp4));
    assert.ok(existsSync(preview));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
