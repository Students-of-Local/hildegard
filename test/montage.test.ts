// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { encodeWav } from '../skills/hildegard-sound/scripts/audio_io.mjs';
import { main as voiceMain } from '../skills/hildegard-sound/scripts/voice.mjs';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const montageScript = resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/montage.py');
const checkVideo = resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/check_video.py');

function hasFfmpeg(): boolean {
  return spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status === 0;
}

test('montage.py validates specs and missing paths before invoking ffmpeg', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-mtg-val-'));
  try {
    const spec = join(dir, 'spec.json');
    const out = join(dir, 'out.mp4');
    writeFileSync(spec, JSON.stringify({ size: '101x100', beats: [{ path: 'a.mp4', duration: 1 }] }));
    const r1 = spawnSync(py, ['-B', montageScript, spec, out], { encoding: 'utf8' });
    assert.notEqual(r1.status, 0);
    assert.match(r1.stderr, /even integers/);

    writeFileSync(spec, JSON.stringify({ size: '320x180', beats: [{ path: 'missing.mp4', duration: 1 }] }));
    const r2 = spawnSync(py, ['-B', montageScript, spec, out], { encoding: 'utf8' });
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /not found/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('montage.py builds beat-locked video+still montage with voice, ducked music, SFX, and % captions', (t) => {
  if (!hasFfmpeg()) {
    t.skip('ffmpeg not available');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'hg-mtg-run-'));
  try {
    const clip = join(dir, 'clip.mp4');
    const still = join(dir, 'still.png');
    const fg = join(dir, 'fg.png');
    const voice = join(dir, 'vo.wav');
    const music = join(dir, 'bed.wav');
    const hit = join(dir, 'hit.wav');

    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=640x360:rate=30:duration=4',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-an',
      clip,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'smptebars=size=640x360:duration=0.1',
      '-frames:v',
      '1',
      still,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=0xf5d061:s=120x120',
      '-frames:v',
      '1',
      fg,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=330:sample_rate=48000:duration=2.5',
      '-c:a',
      'pcm_s16le',
      voice,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=180:sample_rate=48000:duration=5',
      '-c:a',
      'pcm_s16le',
      music,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=900:sample_rate=48000:duration=0.1',
      '-c:a',
      'pcm_s16le',
      hit,
    ]);

    const spec = join(dir, 'beats.json');
    const out = join(dir, 'final.mp4');
    const preview = join(dir, 'sheet.jpg');
    writeFileSync(
      spec,
      JSON.stringify({
        size: '640x360',
        fps: 30,
        grade: 'cinema',
        lufs: -14,
        peak: -1.5,
        foreground: { path: 'fg.png', scale: 0.35, y: 0.42 },
        voice: { path: 'vo.wav', start: 0.2 },
        music: { path: 'bed.wav', volume_db: -14, fade_in: 0.2, fade_out: 0.5 },
        beats: [
          {
            path: 'clip.mp4',
            in: 0.0,
            duration: 1.5,
            phrase: '100% local voice & cut',
            push: 1.08,
            sfx: 'hit.wav',
          },
          {
            path: 'still.png',
            duration: 1.5,
            phrase: 'Beat-locked still push',
            grade: 'warm_gold',
            push: 1.1,
          },
          { path: 'clip.mp4', in: 1.5, duration: 1.5, phrase: 'Stand firm.', grade: 'moody_doc', speed: 0.8 },
        ],
      }),
    );

    const res = spawnSync(py, ['-B', montageScript, spec, out, '--preview', preview], {
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.equal(res.status, 0, res.stderr);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.beats, 3);
    assert.ok(Math.abs(report.seconds - 4.5) < 0.05);
    assert.ok(existsSync(out));
    assert.ok(existsSync(preview));

    const chk = spawnSync(
      py,
      [
        '-B',
        checkVideo,
        out,
        '--min',
        '4.3',
        '--max',
        '4.7',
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

    // Regression: 1.0s beats at 30fps with foreground must keep exact frame count (no 25fps image2 drop).
    const fgSpec = join(dir, 'fg_sync.json');
    const fgOut = join(dir, 'fg_sync.mp4');
    writeFileSync(
      fgSpec,
      JSON.stringify({
        size: '320x180',
        fps: 30,
        foreground: { path: 'fg.png', scale: 0.35, y: 0.5 },
        beats: [
          { path: 'still.png', duration: 1.0 },
          { path: 'still.png', duration: 1.0 },
          { path: 'still.png', duration: 1.0 },
        ],
      }),
    );
    const fgRes = spawnSync(py, ['-B', montageScript, fgSpec, fgOut], { encoding: 'utf8', timeout: 60000 });
    assert.equal(fgRes.status, 0, fgRes.stderr);
    const probe = JSON.parse(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-select_streams',
          'v:0',
          '-count_frames',
          '-show_entries',
          'stream=nb_read_frames,duration',
          '-of',
          'json',
          fgOut,
        ],
        { encoding: 'utf8' },
      ),
    );
    const nbFrames = Number(probe.streams[0].nb_read_frames);
    const vDur = Number(probe.streams[0].duration);
    assert.equal(nbFrames, 90, `expected 90 frames, got ${nbFrames}`);
    assert.ok(Math.abs(vDur - 3.0) < 0.04, `expected ~3.0s video duration, got ${vDur}`);

    // Regression: beat flash accent uses strictly finite in-graph fade (never an infinite lavfi source).
    const flashSpec = join(dir, 'flash.json');
    const flashOut = join(dir, 'flash.mp4');
    writeFileSync(
      flashSpec,
      JSON.stringify({
        size: '320x180',
        fps: 30,
        beats: [
          { path: 'still.png', duration: 0.8, flash: true },
          { path: 'still.png', duration: 0.8, flash: 0.12 },
        ],
      }),
    );
    const flRes = spawnSync(py, ['-B', montageScript, flashSpec, flashOut], {
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.equal(flRes.status, 0, flRes.stderr);
    const flMeta = JSON.parse(flRes.stdout);
    assert.equal(flMeta.ok, true);
    assert.ok(Math.abs(flMeta.seconds - 1.6) < 0.05);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('voice.mjs --engine local enforces loopback URL, rejects redirects/credentials, and speaks to local TTS', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-ltts-'));
  const wavBytes = encodeWav(new Float32Array(2400).fill(0.05), 24000);
  let redirectTargetHit = false;
  const server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      if (req.url === '/redirect') {
        res.writeHead(307, { location: 'http://127.0.0.2:1/steal' });
        res.end();
        return;
      }
      if (req.url === '/steal') {
        redirectTargetHit = true;
      }
      res.writeHead(200, { 'content-type': 'audio/wav' });
      res.end(wavBytes);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  try {
    const outBad = join(dir, 'bad.wav');
    const codeBad = await voiceMain(
      ['--engine', 'local', '--url', 'https://evil.example/v1/audio/speech', '--text', 'Hi', '--out', outBad],
      { log: () => {} },
    );
    assert.equal(codeBad, 2);

    const credsUrl = ['http://', 'u', ':', 'p', '@127.0.0.1:', String(addr.port), '/v1/audio/speech'].join(
      '',
    );
    const codeCreds = await voiceMain(
      ['--engine', 'local', '--url', credsUrl, '--text', 'Hi', '--out', outBad],
      { log: () => {} },
    );
    assert.equal(codeCreds, 2);

    const codeRedir = await voiceMain(
      [
        '--engine',
        'local',
        '--url',
        `http://127.0.0.1:${addr.port}/redirect`,
        '--text',
        'Hi',
        '--out',
        outBad,
      ],
      { log: () => {} },
    );
    assert.equal(codeRedir, 4);
    assert.equal(redirectTargetHit, false);

    const outOk = join(dir, 'ok.wav');
    const codeOk = await voiceMain(
      [
        '--engine',
        'local',
        '--url',
        `http://127.0.0.1:${addr.port}/v1/audio/speech`,
        '--text',
        'Local voice test.',
        '--out',
        outOk,
      ],
      { log: () => {} },
    );
    assert.equal(codeOk, 0);
    assert.ok(existsSync(outOk));
  } finally {
    server.closeAllConnections?.();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
