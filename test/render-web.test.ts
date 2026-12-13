// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

test('render_web.mjs renders deterministically, pads short audio, and cleans up on errors', (t) => {
  const browser = findBrowser();
  if (!browser || !hasFfmpeg()) {
    t.skip('Chromium or ffmpeg not available in this environment');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'hg-rw-run-'));
  try {
    const goodHtml = join(dir, 'good.html');
    const badHtml = join(dir, 'bad.html');
    const noFnHtml = join(dir, 'nofn.html');
    const shortWav = join(dir, 'short.wav');
    const badWav = join(dir, 'corrupt.wav');
    const out = join(dir, 'out.mp4');
    const preview = join(dir, 'sheet.jpg');
    const hashes = join(dir, 'hashes.json');

    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000:duration=0.2',
      '-c:a',
      'pcm_s16le',
      shortWav,
    ]);
    writeFileSync(badWav, 'not-a-valid-wav-file');

    writeFileSync(
      goodHtml,
      `<!doctype html><meta charset="utf-8"><style>*{margin:0;padding:0;overflow:hidden}body{background:#0b1020}</style>
<canvas id="c" width="640" height="360"></canvas>
<script>
const ctx = document.getElementById('c').getContext('2d');
window.renderAt = (t) => {
  const g = ctx.createLinearGradient(0, 0, 640, 360);
  g.addColorStop(0, '#0b1020');
  g.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 360);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(20 + Math.round(t * 200), 120, 120, 120);
};
</script>`,
    );

    // 15 frames at 640x360 exercises backpressure (>16 KB PNGs) + short 0.2 s audio padding to full 1.5 s.
    const res = spawnSync(
      process.execPath,
      [
        script,
        goodHtml,
        out,
        '--seconds',
        '1.5',
        '--fps',
        '10',
        '--size',
        '640x360',
        '--audio',
        shortWav,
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
    assert.doesNotMatch(res.stderr, /MaxListenersExceededWarning/);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.frames, 15);
    assert.equal(report.determinism_verified, true);
    assert.ok(existsSync(out));
    assert.ok(existsSync(preview));
    const h = JSON.parse(readFileSync(hashes, 'utf8'));
    assert.equal(h.hashes.length, 15);
    assert.notEqual(h.hashes[0], h.hashes[14]);

    const probe = JSON.parse(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'stream=codec_type,width,height,codec_name:format=duration',
          '-of',
          'json',
          out,
        ],
        { encoding: 'utf8' },
      ),
    );
    const vstream = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
    const astream = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
    assert.equal(vstream.width, 640);
    assert.equal(vstream.height, 360);
    assert.equal(vstream.codec_name, 'h264');
    assert.equal(astream.codec_name, 'aac');
    assert.ok(
      Number(probe.format.duration) >= 1.4,
      `expected padded full video duration >= 1.4s, got ${probe.format.duration}`,
    );

    // Missing window.renderAt cleans up temp profile dir without leaking.
    writeFileSync(noFnHtml, '<!doctype html><meta charset="utf-8"><p>no renderAt</p>');
    const beforeTmp = new Set(readdirSync(tmpdir()).filter((n) => n.startsWith('hg-render-web-')));
    const noFnRes = spawnSync(
      process.execPath,
      [
        script,
        noFnHtml,
        join(dir, 'nofn.mp4'),
        '--seconds',
        '0.5',
        '--fps',
        '10',
        '--size',
        '320x180',
        '--browser',
        browser,
      ],
      { encoding: 'utf8', timeout: 60000 },
    );
    assert.notEqual(noFnRes.status, 0);
    assert.match(noFnRes.stderr, /window\.renderAt/);
    const afterNoFnTmp = readdirSync(tmpdir()).filter(
      (n) => n.startsWith('hg-render-web-') && !beforeTmp.has(n),
    );
    assert.deepEqual(afterNoFnTmp, []);

    // Corrupt --audio exits cleanly without unhandled rejection or leaked temp profile dir.
    const badAudioRes = spawnSync(
      process.execPath,
      [
        script,
        goodHtml,
        join(dir, 'badaudio.mp4'),
        '--seconds',
        '1.2',
        '--fps',
        '10',
        '--size',
        '640x360',
        '--audio',
        badWav,
        '--browser',
        browser,
      ],
      { encoding: 'utf8', timeout: 60000 },
    );
    assert.notEqual(badAudioRes.status, 0);
    assert.doesNotMatch(badAudioRes.stderr, /UnhandledPromiseRejection/);
    const afterBadAudioTmp = readdirSync(tmpdir()).filter(
      (n) => n.startsWith('hg-render-web-') && !beforeTmp.has(n),
    );
    assert.deepEqual(afterBadAudioTmp, []);

    // Non-determinism fails cleanly under --verify-determinism.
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
