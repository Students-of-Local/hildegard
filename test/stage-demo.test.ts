// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const stageScript = resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/stage_demo.py');
const checkVideo = resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/check_video.py');

function hasFfmpeg(): boolean {
  return spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status === 0;
}

function firstLoudSecond(mp4: string): number {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-i', mp4, '-vn', '-af', 'silencedetect=n=-30dB:d=0.05', '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  const m = /silence_end:\s*([\d.]+)/.exec(r.stderr);
  assert.ok(m, `no silence_end found in stderr:\n${r.stderr}`);
  return Number(m[1]);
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

test('stage_demo.py preserves A/V sync across sought clips, % captions, quotes in TMPDIR, and 1080p cards', (t) => {
  if (!hasFfmpeg()) {
    t.skip('ffmpeg not available');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'hg-sd-run-'));
  try {
    const clipA = join(dir, 'a.mp4');
    const clipB = join(dir, 'b.mp4');
    const syncClip = join(dir, 'sync.mp4');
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
    // 3 s clip with a 0.25 s 1 kHz beep starting cleanly at t=1.5 s (silence before and after).
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=320x180:rate=30:duration=3',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=1000:sample_rate=48000:duration=0.25',
      '-filter_complex',
      '[1:a]adelay=1500|1500,apad=whole_dur=3,atrim=0:3[a]',
      '-map',
      '0:v',
      '-map',
      '[a]',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      syncClip,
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

    // 1) Full timeline with eased zoom, % caption, triptych, default dark-slate end-card, SFX, and quoted TMPDIR.
    const quotedTmp = join(dir, "O'Brien tmp");
    mkdirSync(quotedTmp, { recursive: true });
    const spec = join(dir, 'timeline.json');
    const out = join(dir, 'final.mp4');
    const preview = join(dir, 'sheet.jpg');
    writeFileSync(
      spec,
      JSON.stringify({
        size: '640x360',
        fps: 30,
        lufs: -14,
        peak: -1.5,
        shots: [
          {
            kind: 'clip',
            path: 'a.mp4',
            in: 0.5,
            out: 2.5,
            stage: { padding: 0.06 },
            zoom: { from: 1.0, to: 1.6, cx: 0.6, cy: 0.4, start: 0.2, end: 0.9 },
            audio_lead: 0.2,
            audio_trail: 0.2,
            caption: '50% faster & 100% local',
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
            title: '100% Local',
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
      env: { ...process.env, TMPDIR: quotedTmp, TEMP: quotedTmp, TMP: quotedTmp },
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

    // 2) Delayed non-first shot with in > 0 preserves exact A/V sync (card 1.5 s + in=0.5 -> beep at 1.5 + 1.0 = 2.5 s).
    const syncSpec = join(dir, 'sync_delay.json');
    const syncOut = join(dir, 'sync_delay.mp4');
    writeFileSync(
      syncSpec,
      JSON.stringify({
        size: '320x180',
        fps: 30,
        shots: [
          { kind: 'card', duration: 1.5, title: 'Intro' },
          { kind: 'clip', path: 'sync.mp4', in: 0.5, out: 2.5 },
        ],
      }),
    );
    const rSync = spawnSync(py, ['-B', stageScript, syncSpec, syncOut], { encoding: 'utf8', timeout: 60000 });
    assert.equal(rSync.status, 0, rSync.stderr);
    const onset1 = firstLoudSecond(syncOut);
    assert.ok(Math.abs(onset1 - 2.5) < 0.12, `expected delayed beep near 2.5 s, got ${onset1} s`);

    // 3) shots[0] with audio_lead > cursor clamps lead to 0 so beep stays synced at 1.0 s (1.5 - 0.5).
    const leadSpec = join(dir, 'lead_clamp.json');
    const leadOut = join(dir, 'lead_clamp.mp4');
    writeFileSync(
      leadSpec,
      JSON.stringify({
        size: '320x180',
        fps: 30,
        shots: [{ kind: 'clip', path: 'sync.mp4', in: 0.5, out: 2.5, audio_lead: 0.4 }],
      }),
    );
    const rLead = spawnSync(py, ['-B', stageScript, leadSpec, leadOut], { encoding: 'utf8', timeout: 60000 });
    assert.equal(rLead.status, 0, rLead.stderr);
    const onset2 = firstLoudSecond(leadOut);
    assert.ok(Math.abs(onset2 - 1.0) < 0.12, `expected clamped-lead beep near 1.0 s, got ${onset2} s`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
