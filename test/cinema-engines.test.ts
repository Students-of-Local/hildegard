// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const buildExplainer = resolve(import.meta.dirname, '../skills/hildegard-motion/scripts/build_explainer.mjs');
const buildParticles = resolve(import.meta.dirname, '../skills/hildegard-motion/scripts/build_particles.mjs');
const buildSpriteStack = resolve(
  import.meta.dirname,
  '../skills/hildegard-motion/scripts/build_sprite_stack.mjs',
);
const buildLaunchReel = resolve(
  import.meta.dirname,
  '../skills/hildegard-motion/scripts/build_launch_reel.mjs',
);
const buildEditorial = resolve(import.meta.dirname, '../skills/hildegard-design/scripts/build_editorial.mjs');
const renderWeb = resolve(import.meta.dirname, '../skills/hildegard-motion/scripts/render_web.mjs');
const checkDesign = resolve(import.meta.dirname, '../skills/hildegard-design/scripts/check_design.py');
const cinemaMix = resolve(import.meta.dirname, '../skills/hildegard-sound/scripts/cinema_mix.py');
const measureAudio = resolve(import.meta.dirname, '../skills/hildegard-sound/scripts/measure.py');

function hasChromium(): boolean {
  for (const b of ['chromium', 'chromium-browser', 'google-chrome', 'chrome']) {
    if (spawnSync(b, ['--version'], { encoding: 'utf8' }).status === 0) return true;
  }
  return false;
}

function hasFfmpeg(): boolean {
  return spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status === 0;
}

function hasNumpy(): boolean {
  return spawnSync(py, ['-B', '-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
}

test('build_explainer.mjs validates specs and generates deterministic canvas HTML', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-exp-'));
  try {
    const bad = join(dir, 'bad.json');
    const out = join(dir, 'out.html');
    writeFileSync(bad, JSON.stringify({ size: '101x100', beats: [{ headline: 'Hi' }] }));
    const rBad = spawnSync(process.execPath, [buildExplainer, bad, out], { encoding: 'utf8' });
    assert.notEqual(rBad.status, 0);

    const spec = join(dir, 'spec.json');
    writeFileSync(
      spec,
      JSON.stringify({
        size: '720x1280',
        fps: 24,
        theme: 'parchment',
        accent: '#9e1c26',
        brand: 'BRIEF',
        beats: [
          {
            kind: 'stat',
            duration: 1.5,
            headline: 'Top Rate',
            from_value: 20,
            value: 87,
            unit: '%',
            caption: 'High tax.',
            source: 'Source: OECD',
          },
          {
            kind: 'spike',
            duration: 1.5,
            headline: 'Rate Spike',
            unit: '%',
            date: 'Sept 16, 1992',
            series: [
              { label: 'AUG', value: 16 },
              { label: 'SEP', value: 500, highlight: true },
              { label: 'NOV', value: 12 },
            ],
            caption: 'Overnight hike.',
            source: 'Source: Riksbank',
          },
          {
            kind: 'compare',
            duration: 1.5,
            headline: 'Tax Cut',
            unit: '%',
            series: [
              { label: '1989', value: 52 },
              { label: 'Now', value: 20.6, highlight: true },
            ],
            benchmark: { label: 'OECD Avg', value: 23.9 },
            caption: 'Below average.',
            source: 'Source: Tax Foundation',
          },
        ],
      }),
    );
    const rOk = spawnSync(process.execPath, [buildExplainer, spec, out], { encoding: 'utf8' });
    assert.equal(rOk.status, 0, rOk.stderr);
    const meta = JSON.parse(rOk.stdout);
    assert.equal(meta.ok, true);
    assert.equal(meta.beats, 3);
    assert.equal(meta.seconds, 4.5);
    const html = readFileSync(out, 'utf8');
    assert.match(html, /window\.renderAt/);
    assert.match(html, /window\.__hildegardCanvas/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build_particles.mjs validates specs and generates deterministic bioluminescent 3D HTML', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-pt-'));
  try {
    const spec = join(dir, 'particles.json');
    const out = join(dir, 'particles.html');
    writeFileSync(
      spec,
      JSON.stringify({
        size: '1280x720',
        fps: 24,
        particles: 4000,
        label: 'ATLAS',
        forms: [
          { name: 'Vesper', shape: 'jellyfish', color: '#ff9e5e', accent: '#ff4d6d', hold: 1.5, morph: 1.0 },
          { name: 'Helix', shape: 'nautilus', color: '#4de8a0', accent: '#28b8d5', hold: 1.5 },
        ],
      }),
    );
    const res = spawnSync(process.execPath, [buildParticles, spec, out], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const meta = JSON.parse(res.stdout);
    assert.equal(meta.ok, true);
    assert.equal(meta.forms, 2);
    assert.equal(meta.seconds, 4);
    const html = readFileSync(out, 'utf8');
    assert.match(html, /window\.renderAt/);
    assert.match(html, /window\.__hildegardCanvas/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build_editorial.mjs generates :root-tokenized obsidian & vellum pages that pass check_design.py', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-ed-'));
  try {
    for (const [mode, theme, focal] of [
      ['site', 'obsidian', 'orbits'],
      ['poster', 'vellum', 'terrain'],
    ]) {
      const spec = join(dir, `${mode}.json`);
      const out = join(dir, `${mode}.html`);
      writeFileSync(
        spec,
        JSON.stringify({
          mode,
          theme,
          focal,
          brand: 'AETHER',
          eyebrow: 'SURVEY',
          title: 'Listening to First Light.',
          subtitle: 'Sixty-four linked dishes at high altitude.',
          cta: 'Explore',
          meta: [
            { label: 'Altitude', value: '5,050 m' },
            { label: 'Dishes', value: '64' },
          ],
        }),
      );
      const r = spawnSync(process.execPath, [buildEditorial, spec, out], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      const html = readFileSync(out, 'utf8');
      assert.match(html, /color-scheme:/);
      assert.match(html, /scrollbar-color:/);
      const chk = spawnSync(py, ['-B', checkDesign, '--html', out], { encoding: 'utf8' });
      assert.equal(chk.status, 0, chk.stdout + chk.stderr);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cinema_mix.py builds a 4-layer mastered soundtrack with voice, room tone, bed, cues, and optional video mux', (t) => {
  if (!hasFfmpeg() || !hasNumpy()) {
    t.skip('ffmpeg or numpy not available');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'hg-cmix-'));
  try {
    const vo = join(dir, 'vo.wav');
    const vid = join(dir, 'silent.mp4');
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=240:sample_rate=48000:duration=2.0',
      '-c:a',
      'pcm_s16le',
      vo,
    ]);
    execFileSync('ffmpeg', [
      '-hide_banner',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=0x1b2432:s=320x180:r=24:d=3',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-an',
      vid,
    ]);

    const spec = join(dir, 'mix.json');
    const outMp4 = join(dir, 'final.mp4');
    writeFileSync(
      spec,
      JSON.stringify({
        seconds: 3.0,
        lufs: -14,
        peak: -1.5,
        room_tone: true,
        voice: { path: 'vo.wav', start: 0.2 },
        bed: { mood: 'obsidian_pulse', volume_db: -15 },
        cues: [
          { at: 0.04, kind: 'sub_hit', volume_db: -5 },
          { at: 1.5, kind: 'riser', volume_db: -8 },
          { at: 1.54, kind: 'whoosh', volume_db: -7 },
          { at: 2.2, kind: 'tick', volume_db: -8 },
          { at: 2.4, kind: 'shimmer', volume_db: -7 },
        ],
      }),
    );

    const res = spawnSync(py, ['-B', cinemaMix, spec, outMp4, '--video', vid], {
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.equal(res.status, 0, res.stderr);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.two_pass_loudnorm, true);
    assert.equal(report.muxed_video, true);
    assert.equal(report.cues, 5);
    assert.ok(existsSync(outMp4));

    const meas = spawnSync(py, ['-B', measureAudio, outMp4, '--lufs', '-14', '--peak', '-1'], {
      encoding: 'utf8',
    });
    assert.equal(meas.status, 0, meas.stdout + meas.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('builder CLI guards work from paths containing spaces and render_web.mjs supports WebGL + canvasFast', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-space-'));
  try {
    const spaced = join(dir, 'Application Support');
    mkdirSync(spaced, { recursive: true });
    const copied = join(spaced, 'build_editorial.mjs');
    copyFileSync(buildEditorial, copied);
    const spec = join(spaced, 'ed.json');
    const out = join(spaced, 'ed.html');
    writeFileSync(spec, JSON.stringify({ brand: 'SPACE', title: 'Path Safety Test' }));
    const res = spawnSync(process.execPath, [copied, spec, out], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    assert.ok(existsSync(out));
    assert.equal(JSON.parse(res.stdout).ok, true);

    if (!hasFfmpeg() || !hasChromium()) {
      t.skip('ffmpeg or chromium not available');
      return;
    }
    const webglHtml = join(dir, 'gl.html');
    const webglMp4 = join(dir, 'gl.mp4');
    writeFileSync(
      webglHtml,
      `<!doctype html><html><body style="margin:0"><canvas id="c" width="160" height="90"></canvas><script>
      const c = document.getElementById('c');
      const gl = c.getContext('webgl2', { preserveDrawingBuffer: true }) || c.getContext('webgl', { preserveDrawingBuffer: true });
      if (!gl) throw new Error('NO_WEBGL_CONTEXT');
      window.__hildegardCanvas = c;
      window.renderAt = (t) => { gl.clearColor(0.1 + t * 0.4, 0.25, 0.45, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
      </script></body></html>`,
    );
    const rw = spawnSync(
      process.execPath,
      [
        renderWeb,
        webglHtml,
        webglMp4,
        '--seconds',
        '0.2',
        '--fps',
        '10',
        '--size',
        '160x90',
        '--verify-determinism',
      ],
      { encoding: 'utf8', timeout: 60000 },
    );
    assert.equal(rw.status, 0, rw.stderr);
    assert.equal(JSON.parse(rw.stdout).ok, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build_sprite_stack.mjs and build_launch_reel.mjs generate deterministic canvas HTML and normalize small-model specs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-vxl-'));
  try {
    const vSpec = join(dir, 'voxel.json');
    const vOut = join(dir, 'voxel.html');
    writeFileSync(
      vSpec,
      JSON.stringify({
        title: 'Lighthouse',
        object: 'lighthouse',
        theme: 'dusk',
        accent: 'FF5733',
        camera: 'orbit',
        duration: 4,
      }),
    );
    const rv = spawnSync(process.execPath, [buildSpriteStack, vSpec, vOut], { encoding: 'utf8' });
    assert.equal(rv.status, 0, rv.stderr);
    const vMeta = JSON.parse(rv.stdout);
    assert.equal(vMeta.ok, true);
    assert.equal(vMeta.object, 'lighthouse');
    const vHtml = readFileSync(vOut, 'utf8');
    assert.match(vHtml, /window\.renderAt/);
    assert.match(vHtml, /window\.__hildegardCanvas/);
    assert.match(vHtml, /#FF5733/);

    const lSpec = join(dir, 'launch.json');
    const lOut = join(dir, 'launch.html');
    writeFileSync(
      lSpec,
      JSON.stringify({
        spec: {
          project: 'Local Studio',
          accent_color: '3b82f6',
          beats: [
            { kind: 'prompt', duration: 1.5, headline: 'ship locally' },
            { kind: 'flip', duration: 1.2, palette: 'cobalt', emblem: 'knot', headline: 'only code' },
            { kind: 'stack', duration: 1.4, items: [{ title: null, accent: 'obsidian' }] },
            { kind: 'thread', duration: 1.4, headline: 'all in one' },
            { kind: 'card', duration: 1.2, headline: 'npx skills add Students-of-Local/hildegard' },
          ],
        },
      }),
    );
    const rl = spawnSync(process.execPath, [buildLaunchReel, lSpec, lOut], { encoding: 'utf8' });
    assert.equal(rl.status, 0, rl.stderr);
    const lMeta = JSON.parse(rl.stdout);
    assert.equal(lMeta.ok, true);
    assert.equal(lMeta.beats, 5);
    const lHtml = readFileSync(lOut, 'utf8');
    assert.match(lHtml, /window\.renderAt/);
    assert.match(lHtml, /window\.__hildegardCanvas/);
    // Regression: flip headline must split on whitespace (\s+), never literal 's+'.
    assert.match(lHtml, /\.split\(\/\\s\+\/\)/);
    assert.doesNotMatch(lHtml, /\.split\(\/s\+\/\)/);
    // Regression: studio light palette stack cards must use light card surfaces, not dark fills.
    assert.match(lHtml, /isLight \? \(isHero \? '#ffffff' : '#f1f5f9'\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('build_editorial.mjs showcase mode builds interactive multi-section sites that pass check_design.py', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-shw-'));
  try {
    const spec = join(dir, 'showcase.json');
    const out = join(dir, 'showcase.html');
    writeFileSync(
      spec,
      JSON.stringify({
        mode: 'showcase',
        theme: 'vellum',
        scene: 'antarctic',
        focal: 'orbits',
        accent: '0f4c81',
        brand: 'POLAR ATLAS',
        eyebrow: 'EXPEDITION',
        title: 'Southern Ocean Field Atlas',
        subtitle: 'Mapping deep thermal orbits.',
        cta: 'Explore',
        hero_note: { caption: 'Depth', stat: 4200, detail: 'Meters measured.' },
        meta: [
          { label: 'Year', value: 2026, note: 'Edition' },
          { label: 'Stations', value: 14, note: 'Active buoys' },
        ],
        cards: [
          {
            tag: 'Currents',
            title: 'Circumpolar Drift',
            metric: '130 Sv',
            summary: 'Continuous deep ocean ring.',
            specs: [{ label: 'Depth', value: 4200 }],
          },
          {
            tag: 'Ice',
            title: 'Ross Shelf',
            metric: '487k km2',
            summary: 'Largest floating ice shelf.',
          },
        ],
        chapter: {
          eyebrow: 'ATLAS',
          title: 'Deep Circulation',
          body: 'Cold dense water drives global thermohaline exchange.',
          points: [{ label: 'Temp', value: '-1.8 C' }],
        },
      }),
    );
    const r = spawnSync(process.execPath, [buildEditorial, spec, out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const meta = JSON.parse(r.stdout);
    assert.equal(meta.ok, true);
    assert.equal(meta.mode, 'showcase');
    const html = readFileSync(out, 'utf8');
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /<dialog class="dossier"/);
    const chk = spawnSync(py, ['-B', checkDesign, '--html', out], { encoding: 'utf8' });
    assert.equal(chk.status, 0, chk.stdout + chk.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
