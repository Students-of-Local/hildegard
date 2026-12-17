// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const buildDocScene = resolve(import.meta.dirname, '../skills/hildegard-motion/scripts/build_doc_scene.mjs');
const checkDocumentary = resolve(
  import.meta.dirname,
  '../skills/hildegard-film/scripts/check_documentary.py',
);
const cinemaSfx = resolve(import.meta.dirname, '../skills/hildegard-sound/scripts/cinema_sfx.py');

test('build_doc_scene.mjs builds deterministic 2.33:1 CinemaScope documentary HTML for --demo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-doc-demo-'));
  try {
    const out = join(dir, 'demo.html');
    const res = spawnSync(process.execPath, [buildDocScene, '--demo', out], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const meta = JSON.parse(res.stdout);
    assert.equal(meta.ok, true);
    assert.equal(meta.width, 1920);
    assert.equal(meta.height, 822);
    assert.equal(meta.scenes, 5);
    assert.equal(meta.aspect, '2.33:1');
    const html = readFileSync(out, 'utf8');
    assert.match(html, /window\.renderAt/);
    assert.match(html, /window\.__hildegardCanvas/);
    assert.match(html, /renderTiltedMap/);
    assert.match(html, /renderSplitPanel/);
    assert.match(html, /renderArchivalDoc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build_doc_scene.mjs rejects specs missing art_bible or primary sources on archival_doc', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-doc-bad-'));
  try {
    const noBible = join(dir, 'no_bible.json');
    writeFileSync(
      noBible,
      JSON.stringify({
        title: 'Bad',
        scenes: [{ kind: 'chapter_card', title: 'Test', duration: 2 }],
      }),
    );
    const r1 = spawnSync(process.execPath, [buildDocScene, noBible, join(dir, 'out1.html')], {
      encoding: 'utf8',
    });
    assert.notEqual(r1.status, 0);
    assert.match(r1.stderr, /art_bible/);

    const noSource = join(dir, 'no_source.json');
    writeFileSync(
      noSource,
      JSON.stringify({
        title: 'Bad Source',
        art_bible: {
          aspect: '2.33:1',
          style: 'ink outline cel shading',
          palette: { bg: '#111111', surface: '#eeeeee', ink: '#121212', accent: '#c44b2b' },
        },
        scenes: [
          {
            kind: 'archival_doc',
            duration: 3,
            heading: 'Unverified Cable',
            lines: ['A claim without a source.'],
          },
        ],
      }),
    );
    const r2 = spawnSync(process.execPath, [buildDocScene, noSource, join(dir, 'out2.html')], {
      encoding: 'utf8',
    });
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /source/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('check_documentary.py catches slideshow slop, missing art_bible, and unsourced quotes, and passes studio specs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-doc-check-'));
  try {
    const slopSpec = join(dir, 'slop.json');
    writeFileSync(
      slopSpec,
      JSON.stringify({
        title: 'Slideshow Slop',
        scenes: [
          {
            id: 's1',
            kind: 'parallax',
            duration: 5,
            camera: { zoom_from: 1, zoom_to: 1, pan_x: 0, pan_y: 0 },
            layers: [{ z: 0.5, vector: 'sky_gradient' }],
          },
          { id: 's2', kind: 'parallax', duration: 5, layers: [{ z: 0.5, vector: 'sky_gradient' }] },
          { id: 's3', kind: 'parallax', duration: 5, layers: [{ z: 0.5, vector: 'sky_gradient' }] },
          {
            id: 's4',
            kind: 'archival_doc',
            duration: 4,
            heading: 'Mystery Quote',
            lines: ['Line one'],
          },
        ],
      }),
    );
    const rSlop = spawnSync(py, ['-B', checkDocumentary, '--spec', slopSpec, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(rSlop.status, 1);
    const slopReport = JSON.parse(rSlop.stdout);
    assert.equal(slopReport.ok, false);
    const failedChecks = new Set(
      slopReport.findings
        .filter((f: { status: string }) => f.status === 'FIX')
        .map((f: { check: string }) => f.check),
    );
    assert.ok(failedChecks.has('art_bible'));
    assert.ok(failedChecks.has('shot_variety'));
    assert.ok(failedChecks.has('motion_density'));
    assert.ok(failedChecks.has('primary_sources'));

    // Good multi-grammar studio spec passes cleanly
    const goodSpec = join(dir, 'good.json');
    writeFileSync(
      goodSpec,
      JSON.stringify({
        title: 'Clean Studio Doc',
        size: '1920x822',
        art_bible: {
          aspect: '2.33:1',
          style: 'bande-dessinee ink lines and matte cel shading',
          palette: { bg: '#14171d', surface: '#e8dcc8', ink: '#1a1917', accent: '#c44b2b' },
        },
        scenes: [
          { id: 'c1', kind: 'chapter_card', duration: 2.2, title: 'OPENING', subtitle: '1914' },
          {
            id: 'p1',
            kind: 'parallax',
            duration: 3.5,
            camera: { zoom_from: 1.0, zoom_to: 1.1, pan_x: -0.04, pan_y: 0 },
            particles: { kind: 'dust', density: 30, wind: 1.0 },
            layers: [
              { z: 0.2, vector: 'sky_gradient' },
              { z: 0.6, vector: 'ruins_temple' },
            ],
          },
          { id: 'm1', kind: 'tilted_map', duration: 3.5, title: 'THE FRONT', tilt_deg: 36 },
          {
            id: 'a1',
            kind: 'archival_doc',
            duration: 3.0,
            heading: 'OFFICIAL CABLE',
            lines: ['Verified dispatch text.'],
            source: 'Source: National Archives Record Group 59',
          },
        ],
      }),
    );
    const rGood = spawnSync(py, ['-B', checkDocumentary, '--spec', goodSpec, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(rGood.status, 0, rGood.stdout + rGood.stderr);
    const goodReport = JSON.parse(rGood.stdout);
    assert.equal(goodReport.ok, true);
    assert.equal(goodReport.result, 'clean');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cinema_sfx.py synthesizes layered 48kHz stereo WAV presets with controlled broadcast peaks', () => {
  const hasNumpy = spawnSync(py, ['-B', '-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
  if (!hasNumpy) return;
  const dir = mkdtempSync(join(tmpdir(), 'hg-sfx-'));
  try {
    const listRes = spawnSync(py, ['-B', cinemaSfx, '--list'], { encoding: 'utf8' });
    assert.equal(listRes.status, 0, listRes.stderr);
    assert.match(listRes.stdout, /hull_breach/);
    assert.match(listRes.stdout, /weapon_crack/);
    assert.match(listRes.stdout, /heavy_footstep/);
    assert.match(listRes.stdout, /plasma_charge/);

    for (const preset of ['hull_breach', 'weapon_crack', 'heavy_footstep', 'corridor_drone']) {
      const wavPath = join(dir, `${preset}.wav`);
      const res = spawnSync(
        py,
        ['-B', cinemaSfx, '--preset', preset, '--out', wavPath, '--duration', '0.6', '--seed', '11'],
        { encoding: 'utf8' },
      );
      assert.equal(res.status, 0, res.stderr);
      const info = JSON.parse(res.stdout);
      assert.equal(info.ok, true);
      assert.equal(info.sr, 48000);
      assert.ok(info.peak_dbfs <= -0.8, `peak too hot: ${info.peak_dbfs}`);
      assert.ok(info.rms_dbfs > -42, `signal too quiet: ${info.rms_dbfs}`);
      const bytes = readFileSync(wavPath);
      assert.equal(bytes.subarray(0, 4).toString('ascii'), 'RIFF');
      assert.ok(bytes.length > 48000);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
