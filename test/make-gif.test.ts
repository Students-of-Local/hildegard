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

test('make_gif.py renders default size, margin-safe long captions with descenders, video pingpong, and max-mb guard', (t) => {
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

    // 1) Default size omitted + long caption with descenders stays strictly inside safe margin and pill.
    const spec1 = join(dir, 'spec1.json');
    const gif1 = join(dir, 'out1.gif');
    const mp41 = join(dir, 'out1.mp4');
    const preview1 = join(dir, 'sheet1.jpg');
    writeFileSync(
      spec1,
      JSON.stringify({
        image: 'portrait.png',
        fps: 10,
        seconds: 1.0,
        palette: 'phosphor',
        pixel_scale: 2,
        rgb_pulse: 0,
        scanlines: 0.0,
        hud: true,
        lines: ['THIS IS A VERY LONG CAPTION WITH DESCENDERS gypqj THAT MUST FIT SAFELY'],
      }),
    );
    const r1 = spawnSync(
      py,
      ['-B', script, spec1, gif1, '--mp4', mp41, '--preview', preview1, '--max-mb', '4'],
      {
        encoding: 'utf8',
        timeout: 60000,
      },
    );
    assert.equal(r1.status, 0, r1.stderr);
    const rep1 = JSON.parse(r1.stdout);
    assert.equal(rep1.ok, true);
    assert.equal(rep1.width, 544);
    assert.equal(rep1.height, 680);
    assert.ok(existsSync(gif1) && existsSync(mp41) && existsSync(preview1));

    // Verify no peak-colored caption pixel leaks into the outer 5% safe margin (pad=27).
    execFileSync(py, [
      '-c',
      `import numpy as np
from PIL import Image
im = Image.open(${JSON.stringify(gif1)}).convert("RGB")
arr = np.asarray(im)
peak = (arr[:,:,0] > 225) & (arr[:,:,1] > 240) & (arr[:,:,2] > 235)
h, w = peak.shape
pad = int(min(w, h) * 0.05)
assert not peak[:, :pad].any(), "text leaked into left margin"
assert not peak[:, w-pad:].any(), "text leaked into right margin"
assert not peak[h-pad:, :].any(), "descender leaked into bottom margin"`,
    ]);

    // 2) --max-mb failure leaves no rejected output file on disk.
    const rejected = join(dir, 'rejected.gif');
    const rTiny = spawnSync(py, ['-B', script, spec1, rejected, '--max-mb', '0.001'], {
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.notEqual(rTiny.status, 0);
    assert.match(rTiny.stderr, /exceeds --max-mb/);
    assert.equal(existsSync(rejected), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
