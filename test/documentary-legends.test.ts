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

// Minimal valid 1x1 PNG data URI for deterministic plate-compositor unit tests
const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+fX8AAAAASUVORK5CYII=';

test('build_doc_scene.mjs builds deterministic 2.33:1 CinemaScope compositor HTML from real art plates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-doc-plates-'));
  try {
    const specPath = join(dir, 'doc.json');
    const outPath = join(dir, 'doc.html');
    writeFileSync(
      specPath,
      JSON.stringify({
        title: 'Studio Documentary Test',
        size: '1920x822',
        fps: 30,
        art_bible: {
          aspect: '2.33:1',
          style: 'ink outline and matte cel-shaded gouache',
          palette: {
            bg: '#12151b',
            surface: '#eadfce',
            ink: '#181614',
            accent: '#c44b2b',
            secondary: '#d4a048',
          },
        },
        scenes: [
          { id: 'c1', kind: 'chapter_card', duration: 2.0, title: 'OPENING', subtitle: '1944' },
          {
            id: 'p1',
            kind: 'parallax',
            duration: 3.0,
            camera: { zoom_from: 1.0, zoom_to: 1.1, pan_x: -0.04, pan_y: 0 },
            particles: { kind: 'dust', density: 30, wind: 0.9 },
            layers: [
              { z: 0.4, image: TINY_PNG },
              { z: 0.9, overlay: 'light_shafts', opacity: 0.7 },
            ],
          },
          {
            id: 'm1',
            kind: 'tilted_map',
            duration: 3.0,
            map_image: TINY_PNG,
            title: 'THEATER',
            tilt_deg: 34,
          },
          {
            id: 's1',
            kind: 'split_panel',
            duration: 3.0,
            angle_deg: -10,
            left: { label: 'LEFT', image: TINY_PNG },
            right: { label: 'RIGHT', image: TINY_PNG },
          },
          {
            id: 'a1',
            kind: 'archival_doc',
            duration: 3.0,
            heading: 'OFFICIAL DISPATCH',
            lines: ['Verified archival line.'],
            source: 'Source: National Archives',
          },
        ],
      }),
    );
    const res = spawnSync(process.execPath, [buildDocScene, specPath, outPath], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const meta = JSON.parse(res.stdout);
    assert.equal(meta.ok, true);
    assert.equal(meta.width, 1920);
    assert.equal(meta.height, 822);
    assert.equal(meta.scenes, 5);
    const html = readFileSync(outPath, 'utf8');
    assert.match(html, /window\.renderAt/);
    assert.match(html, /window\.__hildegardCanvas/);
    assert.match(html, /renderTiltedMap/);
    assert.match(html, /renderSplitPanel/);
    assert.match(html, /renderArchivalDoc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build_doc_scene.mjs rejects programmer-art scenes missing real image plates, art_bible, or archival sources', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-doc-bad-'));
  try {
    const noPlate = join(dir, 'no_plate.json');
    writeFileSync(
      noPlate,
      JSON.stringify({
        title: 'No Art Plate',
        art_bible: {
          aspect: '2.33:1',
          style: 'gouache',
          palette: { bg: '#111111', surface: '#eeeeee', ink: '#121212', accent: '#c44b2b' },
        },
        scenes: [
          {
            id: 'p1',
            kind: 'parallax',
            duration: 3,
            layers: [{ z: 0.5, overlay: 'light_shafts' }],
          },
        ],
      }),
    );
    const r1 = spawnSync(process.execPath, [buildDocScene, noPlate, join(dir, 'out1.html')], {
      encoding: 'utf8',
    });
    assert.notEqual(r1.status, 0);
    assert.match(r1.stderr, /real art-directed image plate/);

    const noMap = join(dir, 'no_map.json');
    writeFileSync(
      noMap,
      JSON.stringify({
        title: 'No Map Image',
        art_bible: {
          aspect: '2.33:1',
          style: 'gouache',
          palette: { bg: '#111111', surface: '#eeeeee', ink: '#121212', accent: '#c44b2b' },
        },
        scenes: [{ id: 'm1', kind: 'tilted_map', duration: 3, title: 'Blank' }],
      }),
    );
    const r2 = spawnSync(process.execPath, [buildDocScene, noMap, join(dir, 'out2.html')], {
      encoding: 'utf8',
    });
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /map_image/);

    // security-blast-F1: reject XSS / CSS breakout in font_head
    const badFont = join(dir, 'bad_font.json');
    writeFileSync(
      badFont,
      JSON.stringify({
        title: 'Bad Font',
        art_bible: {
          aspect: '2.33:1',
          style: 'gouache',
          palette: { bg: '#111111', surface: '#eeeeee', ink: '#121212', accent: '#c44b2b' },
          font_head: '</style><script>alert(1)</script><style>',
        },
        scenes: [{ id: 'c1', kind: 'chapter_card', duration: 2, title: 'T' }],
      }),
    );
    const rFont = spawnSync(process.execPath, [buildDocScene, badFont, join(dir, 'out3.html')], {
      encoding: 'utf8',
    });
    assert.notEqual(rFont.status, 0);
    assert.match(rFont.stderr, /disallowed characters/);

    // security-blast-F2: reject path traversal and absolute image paths
    const badPath = join(dir, 'bad_path.json');
    writeFileSync(
      badPath,
      JSON.stringify({
        title: 'Bad Path',
        art_bible: {
          aspect: '2.33:1',
          style: 'gouache',
          palette: { bg: '#111111', surface: '#eeeeee', ink: '#121212', accent: '#c44b2b' },
        },
        scenes: [{ id: 'm1', kind: 'tilted_map', duration: 3, map_image: '../../etc/passwd', title: 'X' }],
      }),
    );
    const rPath = spawnSync(process.execPath, [buildDocScene, badPath, join(dir, 'out4.html')], {
      encoding: 'utf8',
    });
    assert.notEqual(rPath.status, 0);
    assert.match(rPath.stderr, /escapes|not found|extension/i);

    // architect-F1: reject unknown palette keys instead of silently dropping colors
    const badPal = join(dir, 'bad_pal.json');
    writeFileSync(
      badPal,
      JSON.stringify({
        title: 'Bad Palette',
        art_bible: {
          aspect: '2.33:1',
          style: 'gouache',
          palette: { background: '#111111', parchment: '#eeeeee', crimson: '#c44b2b' },
        },
        scenes: [{ id: 'c1', kind: 'chapter_card', duration: 2, title: 'T' }],
      }),
    );
    const rPal = spawnSync(process.execPath, [buildDocScene, badPal, join(dir, 'out5.html')], {
      encoding: 'utf8',
    });
    assert.notEqual(rPal.status, 0);
    assert.match(rPal.stderr, /unknown key/);

    // spec-standards-F3 / security-blast-F3: accept >400-char base64 data URI and relative disk PNG cleanly
    const longDataUri = `data:image/png;base64,${'A'.repeat(600)}`;
    const platePath = join(dir, 'plate.png');
    writeFileSync(platePath, Buffer.from(TINY_PNG.split(',')[1], 'base64'));
    const realPlates = join(dir, 'real_plates.json');
    writeFileSync(
      realPlates,
      JSON.stringify({
        title: 'Long URI and Disk Plate',
        art_bible: {
          aspect: '2.33:1',
          style: 'gouache',
          palette: { bg: '#111111', surface: '#eeeeee', ink: '#121212', accent: '#c44b2b' },
        },
        scenes: [
          { id: 'p1', kind: 'parallax', duration: 3, layers: [{ z: 0.5, image: longDataUri }] },
          { id: 'm1', kind: 'tilted_map', duration: 3, map_image: 'plate.png', title: 'M' },
        ],
      }),
    );
    const outReal = join(dir, 'real_plates.html');
    const rReal = spawnSync(process.execPath, [buildDocScene, realPlates, outReal], { encoding: 'utf8' });
    assert.equal(rReal.status, 0, rReal.stderr);
    const htmlReal = readFileSync(outReal, 'utf8');
    assert.match(htmlReal, /const depth = 1\.65 - dy \* sinT;/);
    assert.match(
      htmlReal,
      /function renderSplitPanel\(sc, p\) \{\n {2}ctx\.fillStyle = PAL\.bg;\n {2}ctx\.fillRect\(0, 0, W, H\);/,
    );
    assert.ok(htmlReal.includes(longDataUri), 'long data URI must not be truncated');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('check_documentary.py enforces real art plates, art_bible, shot variety, motion, and primary sources', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-doc-check-'));
  try {
    const slopSpec = join(dir, 'slop.json');
    writeFileSync(
      slopSpec,
      JSON.stringify({
        title: 'Slideshow Clipart Slop',
        scenes: [
          {
            id: 's1',
            kind: 'parallax',
            duration: 5,
            camera: { zoom_from: 1, zoom_to: 1, pan_x: 0, pan_y: 0 },
            layers: [{ z: 0.5, overlay: 'light_shafts' }],
          },
          { id: 's2', kind: 'parallax', duration: 5, layers: [{ z: 0.5, overlay: 'light_shafts' }] },
          { id: 's3', kind: 'parallax', duration: 5, layers: [{ z: 0.5, overlay: 'light_shafts' }] },
          { id: 's4', kind: 'archival_doc', duration: 4, heading: 'Mystery Quote', lines: ['Line one'] },
        ],
      }),
    );
    const rSlop = spawnSync(py, ['-B', checkDocumentary, '--spec', slopSpec, '--json'], { encoding: 'utf8' });
    assert.equal(rSlop.status, 1);
    const slopReport = JSON.parse(rSlop.stdout);
    assert.equal(slopReport.ok, false);
    const failedChecks = new Set(
      slopReport.findings
        .filter((f: { status: string }) => f.status === 'FIX')
        .map((f: { check: string }) => f.check),
    );
    assert.ok(failedChecks.has('art_bible'));
    assert.ok(failedChecks.has('real_art_plates'));
    assert.ok(failedChecks.has('shot_variety'));
    assert.ok(failedChecks.has('motion_density'));
    assert.ok(failedChecks.has('primary_sources'));

    const goodSpec = join(dir, 'good.json');
    writeFileSync(
      goodSpec,
      JSON.stringify({
        title: 'Clean Studio Doc',
        size: '1920x822',
        art_bible: {
          aspect: '2.33:1',
          style: 'hand-inked gouache matte plates',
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
            layers: [{ z: 0.5, image: TINY_PNG }],
          },
          {
            id: 'm1',
            kind: 'tilted_map',
            duration: 3.5,
            map_image: TINY_PNG,
            title: 'THE FRONT',
            tilt_deg: 36,
          },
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
    const rGood = spawnSync(py, ['-B', checkDocumentary, '--spec', goodSpec, '--json'], { encoding: 'utf8' });
    assert.equal(rGood.status, 0, rGood.stdout + rGood.stderr);
    const goodReport = JSON.parse(rGood.stdout);
    assert.equal(goodReport.ok, true);
    assert.equal(goodReport.result, 'clean');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cinema_sfx.py synthesizes universal parametric 48kHz stereo WAV presets with controlled peaks', () => {
  const hasNumpy = spawnSync(py, ['-B', '-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
  if (!hasNumpy) return;
  const dir = mkdtempSync(join(tmpdir(), 'hg-sfx-'));
  try {
    const listRes = spawnSync(py, ['-B', cinemaSfx, '--list'], { encoding: 'utf8' });
    assert.equal(listRes.status, 0, listRes.stderr);
    assert.match(listRes.stdout, /structural_breach/);
    assert.match(listRes.stdout, /sharp_crack/);
    assert.match(listRes.stdout, /heavy_impact/);
    assert.match(listRes.stdout, /energy_riser/);

    for (const preset of ['structural_breach', 'sharp_crack', 'heavy_impact', 'room_ambience']) {
      const wavPath = join(dir, `${preset}.wav`);
      const res = spawnSync(
        py,
        [
          '-B',
          cinemaSfx,
          '--preset',
          preset,
          '--out',
          wavPath,
          '--duration',
          '0.6',
          '--pitch',
          '0.9',
          '--seed',
          '11',
        ],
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

    // spec-standards-F4: --intensity must measurably change output peak/RMS dynamics
    const lowPath = join(dir, 'low.wav');
    const highPath = join(dir, 'high.wav');
    const rLow = spawnSync(
      py,
      [
        '-B',
        cinemaSfx,
        '--preset',
        'heavy_impact',
        '--out',
        lowPath,
        '--duration',
        '0.5',
        '--intensity',
        '0.2',
        '--seed',
        '9',
      ],
      { encoding: 'utf8' },
    );
    const rHigh = spawnSync(
      py,
      [
        '-B',
        cinemaSfx,
        '--preset',
        'heavy_impact',
        '--out',
        highPath,
        '--duration',
        '0.5',
        '--intensity',
        '1.2',
        '--seed',
        '9',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(rLow.status, 0, rLow.stderr);
    assert.equal(rHigh.status, 0, rHigh.stderr);
    const lowInfo = JSON.parse(rLow.stdout);
    const highInfo = JSON.parse(rHigh.stdout);
    assert.ok(
      highInfo.peak_dbfs > lowInfo.peak_dbfs + 3.0,
      `intensity did not scale peak: ${lowInfo.peak_dbfs} vs ${highInfo.peak_dbfs}`,
    );
    assert.ok(
      highInfo.rms_dbfs > lowInfo.rms_dbfs + 3.0,
      `intensity did not scale rms: ${lowInfo.rms_dbfs} vs ${highInfo.rms_dbfs}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
