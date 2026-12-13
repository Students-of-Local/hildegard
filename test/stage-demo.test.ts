// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const stageScript = resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/stage_demo.py');
const checkVideo = resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/check_video.py');

function hasFfmpeg(): boolean {
  return spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status === 0;
}

test('stage_demo.py rejects malformed specs and missing clips cleanly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-sd-val-'));
  try {
    const spec = join(dir, 'spec.json');
    const out = join(dir, 'out.mp4');
    writeFileSync(
      spec,
      JSON.stringify({ size: '101x100', shots: [{ kind: 'card', title: 'Hi', duration: 1 }] }),
    );
    const r1 = spawnSync(py, ['-B', stageScript, spec, out], { encoding: 'utf8' });
    assert.notEqual(r1.status, 0);
    assert.match(r1.stderr, /even integers/);

    writeFileSync(spec, JSON.stringify({ shots: [{ kind: 'clip', path: 'missing.mp4' }] }));
    const r2 = spawnSync(py, ['-B', stageScript, spec, out], { encoding: 'utf8' });
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /not found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('stage_demo.py builds eased zoom, triptych, J/L-cut audio, SFX hit, and end-card', (t) => {
  if (!hasFfmpeg()) {
    t.skip('ffmpeg not available');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'hg-sd-run-'));
  try {
    const clipA = join(dir, 'a.mp4');
    const clipB = join(dir, 'b.mp4');
    const sfx = join(dir, 'hit.wav');
    const music = join(dir, 'bed.wav');

    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=640x360:rate=30:duration=3',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000:duration=3',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      clipA,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'smptebars=size=360x640:rate=30:duration=3',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-an',
      clipB,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=880:sample_rate=48000:duration=0.15',
      '-c:a',
      'pcm_s16le',
      sfx,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=220:sample_rate=48000:duration=6',
      '-c:a',
      'pcm_s16le',
      music,
    ]);

    const spec = join(dir, 'timeline.json');
    const out = join(dir, 'final.mp4');
    const preview = join(dir, 'sheet.jpg');
    writeFileSync(
      spec,
      JSON.stringify({
        size: '640x360',
        fps: 30,
        background: '#0b0e14',
        lufs: -14,
        peak: -1.5,
        shots: [
          {
            kind: 'clip',
            path: 'a.mp4',
            in: 0.5,
            out: 2.5,
            stage: { padding: 0.06, bg: '#0b0e14' },
            zoom: { from: 1.0, to: 1.6, cx: 0.6, cy: 0.4, start: 0.2, end: 0.9 },
            audio_lead: 0.2,
            audio_trail: 0.2,
            caption: 'Smooth zoom into the action',
          },
          {
            kind: 'triptych',
            clips: [
              { path: 'b.mp4', in: 0.0 },
              { path: 'a.mp4', in: 0.2 },
              { path: 'b.mp4', in: 0.5 },
            ],
            duration: 1.5,
            gap: 8,
          },
          {
            kind: 'card',
            duration: 1.5,
            bg: '#090b10',
            title: 'Hildegard',
            subtitle: 'git clone https://github.com/Students-of-Local/hildegard',
          },
        ],
        music: { path: 'bed.wav', volume_db: -18, fade_in: 0.3, fade_out: 0.6 },
        sfx: [{ path: 'hit.wav', at: 0.933, volume_db: -6 }],
      }),
    );

    const run = spawnSync(py, ['-B', stageScript, spec, out, '--preview', preview], {
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.shots, 3);
    assert.ok(Math.abs(report.seconds - 5.0) < 0.05);
    assert.ok(existsSync(out));
    assert.ok(existsSync(preview));

    const chk = spawnSync(
      py,
      [
        '-B',
        checkVideo,
        out,
        '--min',
        '4.8',
        '--max',
        '5.2',
        '--size',
        '640x360',
        '--fps',
        '30',
        '--lufs',
        '-14',
        '--cuts',
        '2',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(chk.status, 0, chk.stdout + chk.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
