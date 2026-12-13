// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const script = resolve(import.meta.dirname, '../skills/hildegard-motion/scripts/render_web.mjs');

function findBrowser(): string | null {
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'msedge']) {
    const r = spawnSync(cmd, [name], { encoding: 'utf8' });
    if (r.status === 0) {
      const first = r.stdout.split(/\r?\n/).find((l) => l.trim());
      if (first && existsSync(first.trim())) return first.trim();
    }
  }
  const fixed =
    process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ]
      : process.platform === 'win32'
        ? [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          ]
        : ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  for (const p of fixed) if (existsSync(p)) return p;
  return null;
}

function hasFfmpeg(): boolean {
  const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  return r.status === 0;
}

test('render_web.mjs rejects invalid flags and missing files cleanly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-rw-val-'));
  try {
    const html = join(dir, 'scene.html');
    const out = join(dir, 'out.mp4');
    writeFileSync(html, '<!doctype html><script>window.renderAt = () => {};</script>');
    const missing = spawnSync(process.execPath, [script, join(dir, 'nope.html'), out, '--seconds', '1'], {
      encoding: 'utf8',
    });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /scene file not found/);

    const badSize = spawnSync(process.execPath, [script, html, out, '--seconds', '1', '--size', '101x100'], {
      encoding: 'utf8',
    });
    assert.notEqual(badSize.status, 0);
    assert.match(badSize.stderr, /even integers/);

    const badFps = spawnSync(process.execPath, [script, html, out, '--seconds', '1', '--fps', '0'], {
      encoding: 'utf8',
    });
    assert.notEqual(badFps.status, 0);
    assert.match(badFps.stderr, /--fps/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('render_web.mjs renders a deterministic Canvas scene and catches non-determinism', (t) => {
  const browser = findBrowser();
  if (!browser || !hasFfmpeg()) {
    t.skip('Chromium or ffmpeg not available in this environment');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'hg-rw-run-'));
  try {
    const goodHtml = join(dir, 'good.html');
    const badHtml = join(dir, 'bad.html');
    const out = join(dir, 'out.mp4');
    const preview = join(dir, 'sheet.jpg');
    const hashes = join(dir, 'hashes.json');

    writeFileSync(
      goodHtml,
      `<!doctype html><meta charset="utf-8"><style>*{margin:0;padding:0;overflow:hidden}body{background:#0b1020}</style>
<canvas id="c" width="320" height="180"></canvas>
<script>
const ctx = document.getElementById('c').getContext('2d');
window.renderAt = (t) => {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, 320, 180);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(20 + Math.round(t * 140), 60, 80, 60);
};
</script>`,
    );

    const res = spawnSync(
      process.execPath,
      [
        script,
        goodHtml,
        out,
        '--seconds',
        '1',
        '--fps',
        '10',
        '--size',
        '320x180',
        '--verify-determinism',
        '--preview',
        preview,
        '--hashes',
        hashes,
        '--browser',
        browser,
      ],
      { encoding: 'utf8', timeout: 60000 },
    );
    assert.equal(res.status, 0, res.stderr);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.frames, 10);
    assert.equal(report.determinism_verified, true);
    assert.ok(existsSync(out));
    assert.ok(existsSync(preview));
    const h = JSON.parse(readFileSync(hashes, 'utf8'));
    assert.equal(h.hashes.length, 10);
    assert.notEqual(h.hashes[0], h.hashes[9]);

    const probe = JSON.parse(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'stream=width,height,codec_name:format=duration',
          '-of',
          'json',
          out,
        ],
        { encoding: 'utf8' },
      ),
    );
    assert.equal(probe.streams[0].width, 320);
    assert.equal(probe.streams[0].height, 180);
    assert.equal(probe.streams[0].codec_name, 'h264');

    writeFileSync(
      badHtml,
      `<!doctype html><meta charset="utf-8"><canvas id="c" width="320" height="180"></canvas>
<script>
let n = 0;
const ctx = document.getElementById('c').getContext('2d');
window.renderAt = () => {
  n++;
  ctx.fillStyle = n % 2 ? '#ff0000' : '#00ff00';
  ctx.fillRect(0, 0, 320, 180);
};
</script>`,
    );
    const badRes = spawnSync(
      process.execPath,
      [
        script,
        badHtml,
        join(dir, 'bad.mp4'),
        '--seconds',
        '0.5',
        '--fps',
        '10',
        '--size',
        '320x180',
        '--verify-determinism',
        '--browser',
        browser,
      ],
      { encoding: 'utf8', timeout: 60000 },
    );
    assert.notEqual(badRes.status, 0);
    assert.match(badRes.stderr, /non-deterministic/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
