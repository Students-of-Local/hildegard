#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Deterministic 60fps HTML5 Canvas animated documentary scene engine for Hildegard.
// Built from structural analysis of The Armchair Historian, LEMMiNO, Epic History TV,
// Vox, Johnny Harris, Kurzgesagt, and fern:
//   - 2.33:1 CinemaScope (1920x822), 2:1 Univisium (1920x960), or 16:9 (1920x1080)
//   - Five interlocking shot grammars: chapter_card, parallax (multi-plane 2.5D + rack focus
//     + live secondary particles), tilted_map (3D perspective relief + expanding territory
//     control + upright 2.5D pawns + clash rings), split_panel (graphic-novel diagonal
//     juxtaposition), and archival_doc (2.5D tilted evidence + luminous highlight sweep)
//   - Accepts base64-inlined art-directed PNG/JPG/WebP alpha cutout layers OR built-in
//     cel-shaded bande-dessinee vector layers for zero-dependency offline renders.
//   - Exposes window.renderAt(t) and window.__hildegardCanvas for render_web.mjs.
//
//   node build_doc_scene.mjs doc.json out.html
//   node build_doc_scene.mjs --demo out.html

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SCENE_KINDS = new Set(['chapter_card', 'parallax', 'tilted_map', 'split_panel', 'archival_doc']);
const PARTICLE_KINDS = new Set(['none', 'smoke', 'dust', 'embers', 'snow', 'blossoms', 'rain']);
const VECTOR_MOTIFS = new Set([
  'sky_gradient',
  'mountain_range',
  'ruins_temple',
  'oil_derricks',
  'convoy_march',
  'shoji_window_train',
  'ornamental_tapestry',
  'city_silhouette',
  'foreground_frame',
  'faction_banner',
  'map_inset',
]);

export const DEMO_DOC_SPEC = {
  title: 'The Siege of Palmyra',
  size: '1920x822',
  fps: 30,
  art_bible: {
    aspect: '2.33:1',
    style: 'bande-dessinee dark ink outlines, matte cel-shaded gouache fills, subtle archival grain',
    palette: {
      bg: '#14171d',
      surface: '#e8dcc8',
      ink: '#1a1917',
      accent: '#c44b2b',
      secondary: '#c9973e',
      sky_top: '#1b2c3f',
      sky_bot: '#788e9c',
    },
    grain: 0.032,
    vignette: 0.28,
    font_head: 'Georgia, "Times New Roman", serif',
    font_body: '"Helvetica Neue", Arial, sans-serif',
  },
  scenes: [
    {
      id: 'open-stamp',
      kind: 'chapter_card',
      duration: 2.4,
      eyebrow: 'CHAPTER I',
      title: 'THE DESERT CROSSROADS',
      subtitle: 'SYRIA  |  MAY 2015',
      watermark: 'tapestry',
      transition: 'dip',
    },
    {
      id: 'desert-convoy',
      kind: 'parallax',
      duration: 3.4,
      caption: 'Columns advance across the Syrian steppe toward the ancient oasis.',
      camera: { zoom_from: 1.0, zoom_to: 1.12, pan_x: -0.05, pan_y: -0.015 },
      rack_focus: { from_z: 1.25, to_z: 0.55, strength: 3.5 },
      particles: { kind: 'dust', density: 48, wind: 1.1 },
      layers: [
        { z: 0.12, vector: 'sky_gradient', tint: '#d4a36a' },
        { z: 0.28, vector: 'mountain_range', tint: '#54463c' },
        { z: 0.56, vector: 'ruins_temple', tint: '#d8bc8a', fade_ruin_at: 0.62 },
        { z: 0.85, vector: 'convoy_march', tint: '#2a2723', speed: 0.14 },
        { z: 1.25, vector: 'foreground_frame', tint: '#161412' },
      ],
      transition: 'crossfade',
    },
    {
      id: 'strategic-front',
      kind: 'tilted_map',
      duration: 3.6,
      title: 'CENTRAL SYRIA CORRIDOR',
      date_start: 'MAY 13',
      date_end: 'MAY 21',
      tilt_deg: 36,
      camera: { x_from: 0.44, y_from: 0.56, x_to: 0.54, y_to: 0.48, zoom_from: 1.02, zoom_to: 1.24 },
      borders: [
        [
          [0.08, 0.22],
          [0.42, 0.16],
          [0.78, 0.24],
          [0.92, 0.56],
          [0.72, 0.84],
          [0.24, 0.82],
          [0.12, 0.52],
        ],
        [
          [0.46, 0.17],
          [0.52, 0.44],
          [0.64, 0.62],
          [0.74, 0.83],
        ],
      ],
      cities: [
        { name: 'HOMS', x: 0.28, y: 0.46, capital: false },
        { name: 'PALMYRA', x: 0.52, y: 0.5, capital: true },
        { name: 'DEIR EZ-ZOR', x: 0.76, y: 0.36, capital: false },
        { name: 'DAMASCUS', x: 0.22, y: 0.74, capital: true },
      ],
      territories: [
        {
          label: 'ADVANCE FRONT',
          color: '#2b2826',
          border: '#c44b2b',
          origin: [0.76, 0.36],
          points: [
            [0.44, 0.34],
            [0.82, 0.26],
            [0.88, 0.54],
            [0.68, 0.68],
            [0.46, 0.58],
          ],
          start_t: 0.15,
          end_t: 0.85,
        },
      ],
      pawns: [
        {
          label: 'COLUMN NORTH',
          color: '#c44b2b',
          badge: 'N',
          path: [
            [0.74, 0.36],
            [0.64, 0.41],
            [0.54, 0.48],
          ],
        },
        {
          label: 'GARRISON',
          color: '#346888',
          badge: 'G',
          path: [
            [0.48, 0.52],
            [0.4, 0.5],
            [0.32, 0.48],
          ],
        },
      ],
      clashes: [{ x: 0.52, y: 0.5, start_t: 0.48, end_t: 0.88 }],
      transition: 'wipe',
    },
    {
      id: 'economy-split',
      kind: 'split_panel',
      duration: 3.2,
      angle_deg: -10,
      caption: 'Control of highway junctions and desert oil fields funded the campaign.',
      left: {
        label: 'SUPPLY CORRIDOR',
        motif: 'map_inset',
        tint: '#3c5a4f',
        accent: '#c9973e',
      },
      right: {
        label: 'EASTERN OIL FIELDS',
        motif: 'oil_derricks',
        tint: '#c9973e',
        accent: '#c44b2b',
      },
      transition: 'crossfade',
    },
    {
      id: 'unesco-cable',
      kind: 'archival_doc',
      duration: 3.4,
      doc_type: 'ARCHIVAL DISPATCH',
      date: '21 MAY 2015',
      heading: 'HERITAGE DAMAGE ASSESSMENT: PALMYRA',
      lines: [
        'Satellite verification confirms the destruction of key monumental',
        'structures along the ancient colonnade and temple precinct.',
        'Regional transit routes remain contested across central Homs.',
      ],
      highlight_line: 1,
      source: 'Source: UNITAR-UNOSAT Satellite Heritage Bulletin (2015)',
      transition: 'dip',
    },
  ],
};

function fail(msg) {
  process.stderr.write(`build_doc_scene.mjs: ${msg}\n`);
  process.exit(1);
}

function num(v, name, lo, hi, integer = false) {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${name} must be a finite number`);
  if (integer && !Number.isInteger(v)) fail(`${name} must be an integer`);
  if (v < lo || v > hi) fail(`${name} must be between ${lo} and ${hi}`);
  return v;
}

function str(v, name, maxLen = 280, required = false) {
  if (v === undefined || v === null) {
    if (required) fail(`${name} is required`);
    return '';
  }
  if (typeof v !== 'string') fail(`${name} must be a string`);
  const s = v.trim();
  if (required && !s) fail(`${name} must be non-empty`);
  return s.slice(0, maxLen);
}

function checkHex(v, name, fallback) {
  const s = v === undefined || v === null ? fallback : String(v).trim();
  if (!HEX_RE.test(s)) fail(`${name} must be a 6-digit hex color like #c44b2b`);
  return s;
}

function inlineImageIfLocal(imgPath, baseDir, fieldName) {
  if (!imgPath) return null;
  if (imgPath.startsWith('data:image/')) return imgPath;
  const full = resolve(baseDir, imgPath);
  if (!existsSync(full)) fail(`${fieldName} image not found: ${full}`);
  const ext = extname(full).toLowerCase().replace('.', '');
  const mime =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'svg'
          ? 'image/svg+xml'
          : 'image/jpeg';
  const b64 = readFileSync(full).toString('base64');
  return `data:${mime};base64,${b64}`;
}

export function validateSpec(raw, baseDir = process.cwd()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('spec root must be a JSON object');
  const sizeStr = String(raw.size ?? '1920x822');
  const m = /^(\d+)x(\d+)$/i.exec(sizeStr);
  if (!m) fail('size must be WxH (for example 1920x822, 1920x960, or 1920x1080)');
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width < 320 || height < 240 || width > 3840 || height > 2160 || width % 2 || height % 2) {
    fail('size dimensions must be even integers within 320x240..3840x2160');
  }
  const fps = num(raw.fps ?? 30, 'fps', 1, 120, true);
  const title = str(raw.title ?? 'Documentary', 'title', 140, true);

  const ab = raw.art_bible;
  if (!ab || typeof ab !== 'object' || Array.isArray(ab)) {
    fail('art_bible object is required to lock visual style and prevent AI slop drift');
  }
  const pal = ab.palette && typeof ab.palette === 'object' ? ab.palette : {};
  const artBible = {
    aspect: str(ab.aspect ?? '2.33:1', 'art_bible.aspect', 24, true),
    style: str(ab.style ?? '', 'art_bible.style', 240, true),
    palette: {
      bg: checkHex(pal.bg, 'art_bible.palette.bg', '#14171d'),
      surface: checkHex(pal.surface, 'art_bible.palette.surface', '#e8dcc8'),
      ink: checkHex(pal.ink, 'art_bible.palette.ink', '#1a1917'),
      accent: checkHex(pal.accent, 'art_bible.palette.accent', '#c44b2b'),
      secondary: checkHex(pal.secondary, 'art_bible.palette.secondary', '#c9973e'),
      sky_top: checkHex(pal.sky_top, 'art_bible.palette.sky_top', '#1b2c3f'),
      sky_bot: checkHex(pal.sky_bot, 'art_bible.palette.sky_bot', '#788e9c'),
    },
    grain: num(ab.grain ?? 0.03, 'art_bible.grain', 0, 0.12),
    vignette: num(ab.vignette ?? 0.26, 'art_bible.vignette', 0, 0.7),
    font_head: str(ab.font_head ?? 'Georgia, "Times New Roman", serif', 'art_bible.font_head', 120),
    font_body: str(ab.font_body ?? '"Helvetica Neue", Arial, sans-serif', 'art_bible.font_body', 120),
  };

  if (!Array.isArray(raw.scenes) || raw.scenes.length === 0) {
    fail('scenes must be a non-empty array');
  }
  if (raw.scenes.length > 48) fail('scenes may have at most 48 entries');

  let totalSeconds = 0;
  const scenes = raw.scenes.map((s, i) => {
    if (!s || typeof s !== 'object' || Array.isArray(s)) fail(`scenes[${i}] must be an object`);
    const kind = str(s.kind, `scenes[${i}].kind`, 32, true);
    if (!SCENE_KINDS.has(kind)) fail(`scenes[${i}].kind must be one of ${[...SCENE_KINDS].join(', ')}`);
    const duration = num(s.duration ?? 3.5, `scenes[${i}].duration`, 0.8, 30.0);
    const id = str(s.id ?? `scene-${i + 1}`, `scenes[${i}].id`, 64, true);
    const transition = str(s.transition ?? 'crossfade', `scenes[${i}].transition`, 24);
    const startT = totalSeconds;
    totalSeconds += duration;

    const base = { id, kind, duration, start_t: startT, end_t: totalSeconds, transition };

    if (kind === 'chapter_card') {
      return {
        ...base,
        eyebrow: str(s.eyebrow ?? '', `scenes[${i}].eyebrow`, 60),
        title: str(s.title, `scenes[${i}].title`, 100, true),
        subtitle: str(s.subtitle ?? '', `scenes[${i}].subtitle`, 100),
        watermark: str(s.watermark ?? 'tapestry', `scenes[${i}].watermark`, 32),
      };
    }

    if (kind === 'parallax') {
      if (!Array.isArray(s.layers) || s.layers.length < 2 || s.layers.length > 8) {
        fail(`scenes[${i}].layers must have 2 to 8 depth planes for real 2.5D parallax`);
      }
      const layers = s.layers.map((l, j) => {
        if (!l || typeof l !== 'object') fail(`scenes[${i}].layers[${j}] must be an object`);
        const z = num(l.z ?? 0.5, `scenes[${i}].layers[${j}].z`, 0.05, 2.0);
        const imageData = l.image
          ? inlineImageIfLocal(
              str(l.image, `scenes[${i}].layers[${j}].image`, 400),
              baseDir,
              `scenes[${i}].layers[${j}].image`,
            )
          : null;
        const vector = l.vector ? str(l.vector, `scenes[${i}].layers[${j}].vector`, 48) : null;
        if (!imageData && !vector) fail(`scenes[${i}].layers[${j}] needs either image or vector`);
        if (vector && !VECTOR_MOTIFS.has(vector)) {
          fail(`scenes[${i}].layers[${j}].vector must be one of ${[...VECTOR_MOTIFS].join(', ')}`);
        }
        return {
          z,
          image: imageData,
          vector,
          tint: checkHex(l.tint, `scenes[${i}].layers[${j}].tint`, artBible.palette.surface),
          speed: num(l.speed ?? 0, `scenes[${i}].layers[${j}].speed`, -1.0, 1.0),
          fade_ruin_at:
            l.fade_ruin_at !== undefined
              ? num(l.fade_ruin_at, `scenes[${i}].layers[${j}].fade_ruin_at`, 0.1, 0.95)
              : null,
        };
      });
      const cam = s.camera && typeof s.camera === 'object' ? s.camera : {};
      const rf = s.rack_focus && typeof s.rack_focus === 'object' ? s.rack_focus : null;
      const pt =
        s.particles && typeof s.particles === 'object' ? s.particles : { kind: 'none', density: 0, wind: 0 };
      const pKind = str(pt.kind ?? 'none', `scenes[${i}].particles.kind`, 24);
      if (!PARTICLE_KINDS.has(pKind))
        fail(`scenes[${i}].particles.kind must be one of ${[...PARTICLE_KINDS].join(', ')}`);
      return {
        ...base,
        caption: str(s.caption ?? '', `scenes[${i}].caption`, 160),
        camera: {
          zoom_from: num(cam.zoom_from ?? 1.0, `scenes[${i}].camera.zoom_from`, 0.85, 1.6),
          zoom_to: num(cam.zoom_to ?? 1.08, `scenes[${i}].camera.zoom_to`, 0.85, 1.6),
          pan_x: num(cam.pan_x ?? -0.04, `scenes[${i}].camera.pan_x`, -0.25, 0.25),
          pan_y: num(cam.pan_y ?? 0, `scenes[${i}].camera.pan_y`, -0.25, 0.25),
        },
        rack_focus: rf
          ? {
              from_z: num(rf.from_z ?? 1.2, `scenes[${i}].rack_focus.from_z`, 0.05, 2.0),
              to_z: num(rf.to_z ?? 0.55, `scenes[${i}].rack_focus.to_z`, 0.05, 2.0),
              strength: num(rf.strength ?? 3.0, `scenes[${i}].rack_focus.strength`, 0, 10),
            }
          : null,
        particles: {
          kind: pKind,
          density: num(pt.density ?? 36, `scenes[${i}].particles.density`, 0, 140, true),
          wind: num(pt.wind ?? 0.8, `scenes[${i}].particles.wind`, -3, 3),
        },
        layers,
      };
    }

    if (kind === 'tilted_map') {
      const cam = s.camera && typeof s.camera === 'object' ? s.camera : {};
      return {
        ...base,
        title: str(s.title ?? '', `scenes[${i}].title`, 80),
        date_start: str(s.date_start ?? '', `scenes[${i}].date_start`, 32),
        date_end: str(s.date_end ?? '', `scenes[${i}].date_end`, 32),
        tilt_deg: num(s.tilt_deg ?? 36, `scenes[${i}].tilt_deg`, 12, 58),
        camera: {
          x_from: num(cam.x_from ?? 0.45, `scenes[${i}].camera.x_from`, 0.1, 0.9),
          y_from: num(cam.y_from ?? 0.55, `scenes[${i}].camera.y_from`, 0.1, 0.9),
          x_to: num(cam.x_to ?? 0.55, `scenes[${i}].camera.x_to`, 0.1, 0.9),
          y_to: num(cam.y_to ?? 0.48, `scenes[${i}].camera.y_to`, 0.1, 0.9),
          zoom_from: num(cam.zoom_from ?? 1.0, `scenes[${i}].camera.zoom_from`, 0.7, 2.2),
          zoom_to: num(cam.zoom_to ?? 1.2, `scenes[${i}].camera.zoom_to`, 0.7, 2.2),
        },
        borders: Array.isArray(s.borders) ? s.borders : [],
        cities: Array.isArray(s.cities) ? s.cities : [],
        territories: Array.isArray(s.territories) ? s.territories : [],
        pawns: Array.isArray(s.pawns) ? s.pawns : [],
        clashes: Array.isArray(s.clashes) ? s.clashes : [],
      };
    }

    if (kind === 'split_panel') {
      const left = s.left && typeof s.left === 'object' ? s.left : {};
      const right = s.right && typeof s.right === 'object' ? s.right : {};
      return {
        ...base,
        angle_deg: num(s.angle_deg ?? -10, `scenes[${i}].angle_deg`, -22, 22),
        caption: str(s.caption ?? '', `scenes[${i}].caption`, 160),
        left: {
          label: str(left.label ?? '', `scenes[${i}].left.label`, 64),
          motif: str(left.motif ?? 'map_inset', `scenes[${i}].left.motif`, 48),
          image: left.image
            ? inlineImageIfLocal(
                str(left.image, `scenes[${i}].left.image`, 400),
                baseDir,
                `scenes[${i}].left.image`,
              )
            : null,
          tint: checkHex(left.tint, `scenes[${i}].left.tint`, '#3c5a4f'),
          accent: checkHex(left.accent, `scenes[${i}].left.accent`, artBible.palette.secondary),
        },
        right: {
          label: str(right.label ?? '', `scenes[${i}].right.label`, 64),
          motif: str(right.motif ?? 'oil_derricks', `scenes[${i}].right.motif`, 48),
          image: right.image
            ? inlineImageIfLocal(
                str(right.image, `scenes[${i}].right.image`, 400),
                baseDir,
                `scenes[${i}].right.image`,
              )
            : null,
          tint: checkHex(right.tint, `scenes[${i}].right.tint`, artBible.palette.secondary),
          accent: checkHex(right.accent, `scenes[${i}].right.accent`, artBible.palette.accent),
        },
      };
    }

    // archival_doc
    if (!Array.isArray(s.lines) || s.lines.length === 0 || s.lines.length > 8) {
      fail(`scenes[${i}].lines must have 1 to 8 text lines`);
    }
    const source = str(s.source, `scenes[${i}].source`, 160, true);
    return {
      ...base,
      doc_type: str(s.doc_type ?? 'PRIMARY SOURCE', `scenes[${i}].doc_type`, 48),
      date: str(s.date ?? '', `scenes[${i}].date`, 40),
      heading: str(s.heading, `scenes[${i}].heading`, 120, true),
      lines: s.lines.map((ln, j) => str(ln, `scenes[${i}].lines[${j}]`, 120, true)),
      highlight_line: num(s.highlight_line ?? 0, `scenes[${i}].highlight_line`, 0, s.lines.length - 1, true),
      source,
    };
  });

  return {
    width,
    height,
    fps,
    title,
    total_seconds: Number(totalSeconds.toFixed(3)),
    art_bible: artBible,
    scenes,
  };
}

export function buildDocHtml(spec) {
  const safeJson = JSON.stringify(spec).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=${spec.width}, initial-scale=1" />
<title>${spec.title.replace(/[<>&"]/g, '')}</title>
<style>
  :root {
    --bg: ${spec.art_bible.palette.bg};
    --surface: ${spec.art_bible.palette.surface};
    --ink: ${spec.art_bible.palette.ink};
    --accent: ${spec.art_bible.palette.accent};
    --secondary: ${spec.art_bible.palette.secondary};
    --font-head: ${spec.art_bible.font_head};
    --font-body: ${spec.art_bible.font_body};
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${spec.width}px;
    height: ${spec.height}px;
    overflow-x: clip;
    overflow-y: clip;
    background: var(--bg);
    font-family: var(--font-body);
  }
  canvas { display: block; width: ${spec.width}px; height: ${spec.height}px; }
</style>
</head>
<body>
<canvas id="stage" width="${spec.width}" height="${spec.height}"></canvas>
<script>
const SPEC = ${safeJson};
const W = SPEC.width;
const H = SPEC.height;
const PAL = SPEC.art_bible.palette;
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
window.__hildegardCanvas = canvas;

// Preload any base64-inlined image layers cleanly before renderAt
const IMG_CACHE = new Map();
function collectImages() {
  const urls = [];
  for (const sc of SPEC.scenes) {
    if (sc.layers) for (const l of sc.layers) if (l.image) urls.push(l.image);
    if (sc.left && sc.left.image) urls.push(sc.left.image);
    if (sc.right && sc.right.image) urls.push(sc.right.image);
  }
  return Promise.all(urls.map((u) => new Promise((res) => {
    if (IMG_CACHE.has(u)) return res();
    const im = new Image();
    im.onload = () => { IMG_CACHE.set(u, im); res(); };
    im.onerror = () => res();
    im.src = u;
  })));
}
const READY = collectImages();

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, u) { return a + (b - a) * u; }
function easeOutCubic(u) { const c = clamp(u, 0, 1); return 1 - Math.pow(1 - c, 3); }
function easeInOutCubic(u) { const c = clamp(u, 0, 1); return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2; }
function hash1(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); }

// Deterministic offscreen grain tile (zero Math.random)
const grainCanvas = document.createElement('canvas');
grainCanvas.width = 160;
grainCanvas.height = 160;
{
  const gctx = grainCanvas.getContext('2d');
  const img = gctx.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(hash1(i * 0.25 + 17) * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  gctx.putImageData(img, 0, 0);
}

function drawInkOutlinePoly(c, pts, fill, stroke, lineW) {
  c.beginPath();
  pts.forEach((p, idx) => (idx === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1])));
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke && lineW > 0) { c.strokeStyle = stroke; c.lineWidth = lineW; c.lineJoin = 'round'; c.stroke(); }
}

function drawOrnamentalTapestry(c, x, y, w, h, baseTint, accent) {
  c.save();
  c.fillStyle = baseTint || PAL.secondary;
  c.fillRect(x, y, w, h);
  c.strokeStyle = accent || '#6e4214';
  c.lineWidth = 2;
  const step = Math.max(64, Math.round(h * 0.14));
  for (let gx = x - step; gx < x + w + step; gx += step) {
    for (let gy = y - step; gy < y + h + step; gy += step) {
      c.save();
      c.translate(gx, gy);
      c.globalAlpha = 0.24;
      for (let k = 0; k < 8; k++) {
        c.rotate(Math.PI / 4);
        c.beginPath();
        c.ellipse(0, step * 0.22, step * 0.09, step * 0.2, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.beginPath();
      c.arc(0, 0, step * 0.11, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
  }
  c.restore();
}

function drawVectorMotif(c, motif, w, h, p, layer) {
  const ink = PAL.ink;
  const tint = layer.tint || PAL.surface;
  const accent = layer.accent || PAL.accent;
  if (motif === 'sky_gradient') {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, PAL.sky_top);
    g.addColorStop(0.58, PAL.sky_bot);
    g.addColorStop(1, tint);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // Subtle sun/haze glow
    const rg = c.createRadialGradient(w * 0.72, h * 0.34, 10, w * 0.72, h * 0.34, w * 0.35);
    rg.addColorStop(0, 'rgba(255, 232, 186, 0.26)');
    rg.addColorStop(1, 'rgba(255, 232, 186, 0)');
    c.fillStyle = rg;
    c.fillRect(0, 0, w, h);
  } else if (motif === 'mountain_range') {
    const yBase = h * 0.66;
    const pts = [[0, h], [0, yBase - h * 0.08]];
    const peaks = [
      [0.08, 0.22], [0.19, 0.12], [0.31, 0.28], [0.44, 0.16],
      [0.58, 0.27], [0.71, 0.15], [0.86, 0.24], [1.0, 0.14],
    ];
    for (const [px, py] of peaks) pts.push([w * px, yBase - h * py]);
    pts.push([w, h]);
    drawInkOutlinePoly(c, pts, tint, ink, 2.5);
    // Cel-shaded sunlit eastern ridge facets
    c.save();
    c.globalAlpha = 0.24;
    for (let i = 0; i < peaks.length - 1; i += 2) {
      const [px, py] = peaks[i];
      const [nx, ny] = peaks[i + 1];
      drawInkOutlinePoly(c, [
        [w * px, yBase - h * py],
        [w * (px + 0.05), yBase - h * (py * 0.45)],
        [w * nx, yBase - h * ny],
      ], '#f7dfba', null, 0);
    }
    c.restore();
    // Desert steppe floor
    c.fillStyle = '#332d28';
    c.fillRect(0, h * 0.68, w, h * 0.32);
    c.strokeStyle = ink;
    c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(0, h * 0.68); c.lineTo(w, h * 0.68); c.stroke();
  } else if (motif === 'ruins_temple') {
    // Bande-dessinee classical sandstone temple + monumental arch (with optional dramatic collapse/vanish)
    const groundY = h * 0.72;
    const vanish = layer.fade_ruin_at ? clamp((p - layer.fade_ruin_at) / 0.18, 0, 1) : 0;
    const bx = w * 0.18;
    const bw = w * 0.36;
    const bh = h * 0.32;

    // Main temple wall (fades into dust cloud on collapse beat)
    if (vanish < 0.99) {
      c.save();
      c.globalAlpha = 1 - vanish;
      drawInkOutlinePoly(c, [
        [bx, groundY], [bx, groundY - bh], [bx + bw, groundY - bh * 0.94], [bx + bw, groundY]
      ], tint, ink, 3);
      // Warm cel-shaded side face
      drawInkOutlinePoly(c, [
        [bx, groundY], [bx - w * 0.05, groundY - h * 0.02], [bx - w * 0.05, groundY - bh * 0.92], [bx, groundY - bh]
      ], '#9f865e', ink, 2.5);
      // Sandstone masonry courses & classical pediment windows
      c.strokeStyle = 'rgba(26,25,23,0.32)';
      c.lineWidth = 1.4;
      for (let r = 1; r <= 6; r++) {
        const ly = groundY - (bh * r) / 7;
        c.beginPath(); c.moveTo(bx + 4, ly); c.lineTo(bx + bw - 4, ly); c.stroke();
      }
      for (let k = 0; k < 2; k++) {
        const wx = bx + bw * (0.28 + k * 0.24);
        const wy = groundY - bh * 0.58;
        c.fillStyle = '#5f4f38';
        c.fillRect(wx, wy, w * 0.032, h * 0.09);
        c.strokeStyle = ink; c.lineWidth = 2.2;
        c.strokeRect(wx, wy, w * 0.032, h * 0.09);
      }
      c.restore();
    }

    // Iconic monumental triumphal arch (remains standing)
    const ax = w * 0.56;
    const aw = w * 0.14;
    const ah = h * 0.37;
    const pillarW = aw * 0.26;
    // Left & right piers + lintel
    drawInkOutlinePoly(c, [[ax, groundY], [ax, groundY - ah], [ax + pillarW, groundY - ah], [ax + pillarW, groundY]], tint, ink, 3);
    drawInkOutlinePoly(c, [[ax + aw - pillarW, groundY], [ax + aw - pillarW, groundY - ah], [ax + aw, groundY - ah], [ax + aw, groundY]], '#b89b6d', ink, 3);
    drawInkOutlinePoly(c, [[ax - 12, groundY - ah + 46], [ax - 12, groundY - ah - 22], [ax + aw + 12, groundY - ah - 22], [ax + aw + 12, groundY - ah + 46]], tint, ink, 3);
    // Rubble stones at base
    for (let r = 0; r < 14; r++) {
      const rx = w * (0.14 + hash1(r * 7.3) * 0.72);
      const rw = 18 + hash1(r * 13.1) * 34;
      const rh = 10 + hash1(r * 5.7) * 18;
      drawInkOutlinePoly(c, [[rx, groundY + 6], [rx + 4, groundY - rh], [rx + rw, groundY - rh * 0.7], [rx + rw + 6, groundY + 6]], '#a78c62', ink, 2);
    }
  } else if (motif === 'convoy_march') {
    const roadY = h * 0.79;
    const shift = p * w * (layer.speed || 0.14);
    for (let k = 0; k < 2; k++) {
      const vx = w * (0.22 + k * 0.36) + shift;
      const vy = roadY;
      // Armored utility vehicle silhouette in bande-dessinee ink
      drawInkOutlinePoly(c, [
        [vx - 110, vy - 24], [vx - 102, vy - 74], [vx - 54, vy - 112],
        [vx + 48, vy - 112], [vx + 68, vy - 74], [vx + 116, vy - 64],
        [vx + 120, vy - 24]
      ], '#cfc5b2', ink, 3);
      // Shaded lower hull & windows
      c.fillStyle = '#47433c';
      c.fillRect(vx - 44, vy - 102, 42, 26);
      c.fillRect(vx + 6, vy - 102, 36, 26);
      c.strokeStyle = ink; c.lineWidth = 2;
      c.strokeRect(vx - 44, vy - 102, 42, 26);
      c.strokeRect(vx + 6, vy - 102, 36, 26);
      // Wheels
      for (const wx of [vx - 66, vx + 74]) {
        c.beginPath(); c.arc(wx, vy - 22, 24, 0, Math.PI * 2);
        c.fillStyle = '#1f1d1b'; c.fill(); c.strokeStyle = ink; c.lineWidth = 3; c.stroke();
        c.beginPath(); c.arc(wx, vy - 22, 10, 0, Math.PI * 2);
        c.fillStyle = '#7e7669'; c.fill();
      }
      // Striding infantry silhouettes alongside vehicle
      for (let s = 0; s < 3; s++) {
        const sx = vx - 138 + s * 116 + Math.sin(p * 12 + s * 2.1 + k) * 6;
        const bob = Math.abs(Math.sin(p * 11 + s * 1.7)) * 5;
        c.fillStyle = tint;
        c.beginPath(); c.arc(sx, vy - 74 - bob, 9, 0, Math.PI * 2); c.fill();
        drawInkOutlinePoly(c, [[sx - 10, vy - 64 - bob], [sx + 12, vy - 64 - bob], [sx + 16, vy - 18], [sx - 14, vy - 18]], tint, ink, 2);
      }
    }
  } else if (motif === 'oil_derricks') {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9db9c4');
    g.addColorStop(0.62, '#e2cfa8');
    g.addColorStop(1, '#c6a472');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const groundY = h * 0.78;
    // Refinery stacks in background with animated smoke plumes
    for (let i = 0; i < 6; i++) {
      const rx = w * (0.14 + i * 0.14);
      const rh = h * (0.22 + hash1(i * 9.1) * 0.16);
      c.fillStyle = '#6f6559';
      c.fillRect(rx, groundY - rh, 14, rh);
      c.strokeStyle = ink; c.lineWidth = 2; c.strokeRect(rx, groundY - rh, 14, rh);
      // Drifting smoke puff trail
      for (let q = 0; q < 5; q++) {
        const drift = ((p * 0.5 + q * 0.22) % 1);
        c.fillStyle = 'rgba(62, 68, 74, ' + (0.34 * (1 - drift)).toFixed(2) + ')';
        c.beginPath();
        c.arc(rx + 8 + drift * 120, groundY - rh - drift * 90, 12 + drift * 28, 0, Math.PI * 2);
        c.fill();
      }
    }
    // Animated nodding pumpjack centered cleanly in panel
    const px = w * 0.64;
    const py = groundY;
    const nod = Math.sin(p * Math.PI * 3.2) * 0.22;
    drawInkOutlinePoly(c, [[px - 44, py], [px - 6, py - 150], [px + 12, py - 150], [px + 48, py]], '#2b241f', ink, 3);
    c.save();
    c.translate(px + 2, py - 146);
    c.rotate(nod);
    drawInkOutlinePoly(c, [[-118, -12], [116, -8], [116, 12], [-118, 12]], '#352b25', ink, 3);
    // Horsehead arc
    c.beginPath(); c.arc(-118, 0, 34, -0.8, 0.8);
    c.lineWidth = 10; c.strokeStyle = '#231d19'; c.stroke();
    c.restore();
    c.fillStyle = '#b49263';
    c.fillRect(0, groundY, w, h - groundY);
    c.strokeStyle = ink; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, groundY); c.lineTo(w, groundY); c.stroke();
  } else if (motif === 'ornamental_tapestry') {
    drawOrnamentalTapestry(c, 0, 0, w, h, tint, accent);
  } else if (motif === 'foreground_frame') {
    // Dark framing rocky ridges / silhouette edges on left & right for cinematic depth
    drawInkOutlinePoly(c, [[0, h], [0, h * 0.52], [w * 0.11, h * 0.68], [w * 0.19, h]], tint, ink, 3);
    drawInkOutlinePoly(c, [[w, h], [w, h * 0.48], [w * 0.87, h * 0.66], [w * 0.81, h]], tint, ink, 3);
  } else if (motif === 'map_inset') {
    c.fillStyle = '#1e2c33';
    c.fillRect(0, 0, w, h);
    // Cartographic grid
    c.strokeStyle = 'rgba(232,220,200,0.12)';
    c.lineWidth = 1;
    for (let x = 0; x < w; x += 48) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y < h; y += 48) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    // Landmass polygon + interior topographic ridges + animated supply corridor
    drawInkOutlinePoly(c, [
      [w * 0.05, h * 0.16], [w * 0.42, h * 0.12], [w * 0.54, h * 0.46],
      [w * 0.46, h * 0.86], [w * 0.09, h * 0.82]
    ], tint, '#e8dcc8', 2.5);
    // Subtle terrain contour bands inside landmass
    drawInkOutlinePoly(c, [
      [w * 0.12, h * 0.3], [w * 0.34, h * 0.24], [w * 0.39, h * 0.52], [w * 0.18, h * 0.62]
    ], 'rgba(232,220,200,0.09)', 'rgba(232,220,200,0.2)', 1.2);
    c.save();
    c.strokeStyle = accent;
    c.lineWidth = 5;
    c.setLineDash([12, 8]);
    c.lineDashOffset = -p * 90;
    c.beginPath();
    c.moveTo(w * 0.12, h * 0.66);
    c.quadraticCurveTo(w * 0.26, h * 0.38, w * 0.41, h * 0.46);
    c.stroke();
    c.restore();
    // Origin & destination hub markers
    c.beginPath(); c.arc(w * 0.12, h * 0.66, 7, 0, Math.PI * 2);
    c.fillStyle = '#e8dcc8'; c.fill();
    const r = 10 + Math.sin(p * Math.PI * 4) * 3;
    c.beginPath(); c.arc(w * 0.41, h * 0.46, r, 0, Math.PI * 2);
    c.fillStyle = accent; c.fill();
    c.strokeStyle = '#fff5e4'; c.lineWidth = 2.5; c.stroke();
  } else if (motif === 'city_silhouette' || motif === 'shoji_window_train' || motif === 'faction_banner') {
    c.fillStyle = tint;
    c.fillRect(0, h * 0.65, w, h * 0.35);
    const shift = p * w * (layer.speed || 0.22);
    for (let i = 0; i < 9; i++) {
      const bx = ((i * w * 0.14 + shift) % (w + 180)) - 90;
      const bh = h * (0.14 + hash1(i * 4.3) * 0.22);
      drawInkOutlinePoly(c, [[bx, h * 0.7], [bx, h * 0.7 - bh], [bx + 76, h * 0.7 - bh], [bx + 76, h * 0.7]], '#262b33', ink, 2.5);
    }
  }
}

function drawParticles(c, pt, p) {
  if (!pt || pt.kind === 'none' || pt.density <= 0) return;
  c.save();
  for (let i = 0; i < pt.density; i++) {
    const sx = hash1(i * 19.3 + 1.1);
    const sy = hash1(i * 37.7 + 4.2);
    const sz = 0.5 + hash1(i * 11.9) * 1.5;
    let x = ((sx + p * 0.18 * pt.wind * sz) % 1 + 1) % 1;
    let y = sy;
    if (pt.kind === 'dust' || pt.kind === 'smoke') {
      y = ((sy - p * 0.08 * sz) % 1 + 1) % 1;
      c.fillStyle = pt.kind === 'smoke' ? 'rgba(42,46,54,0.22)' : 'rgba(235,205,155,0.22)';
      c.beginPath();
      c.arc(x * W, y * H, (pt.kind === 'smoke' ? 28 : 5) * sz, 0, Math.PI * 2);
      c.fill();
    } else if (pt.kind === 'embers') {
      y = ((sy - p * 0.28 * sz) % 1 + 1) % 1;
      c.fillStyle = 'rgba(242, 134, 52, 0.78)';
      c.beginPath(); c.arc(x * W, y * H, 2.6 * sz, 0, Math.PI * 2); c.fill();
    } else if (pt.kind === 'snow' || pt.kind === 'blossoms') {
      y = ((sy + p * 0.22 * sz) % 1 + 1) % 1;
      x = ((x + Math.sin(p * 6 + i) * 0.02) % 1 + 1) % 1;
      c.fillStyle = pt.kind === 'blossoms' ? 'rgba(242, 174, 192, 0.72)' : 'rgba(245, 248, 255, 0.72)';
      c.beginPath(); c.arc(x * W, y * H, 3.4 * sz, 0, Math.PI * 2); c.fill();
    } else if (pt.kind === 'rain') {
      y = ((sy + p * 0.9 * sz) % 1 + 1) % 1;
      c.strokeStyle = 'rgba(205, 224, 240, 0.35)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x * W, y * H);
      c.lineTo(x * W - 6 * pt.wind, y * H + 26 * sz);
      c.stroke();
    }
  }
  c.restore();
}

function drawCaptionBar(c, text, alpha) {
  if (!text) return;
  c.save();
  c.globalAlpha = clamp(alpha, 0, 1);
  const barH = Math.round(H * 0.125);
  const g = c.createLinearGradient(0, H - barH * 1.65, 0, H);
  g.addColorStop(0, 'rgba(12,14,18,0)');
  g.addColorStop(1, 'rgba(12,14,18,0.9)');
  c.fillStyle = g;
  c.fillRect(0, H - barH * 1.65, W, barH * 1.65);
  c.fillStyle = PAL.surface;
  c.font = '600 ' + Math.round(H * 0.042) + 'px ' + SPEC.art_bible.font_body;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, W * 0.5, H - barH * 0.44, W * 0.88);
  c.restore();
}

function renderChapterCard(sc, p) {
  ctx.fillStyle = PAL.bg;
  ctx.fillRect(0, 0, W, H);
  if (sc.watermark === 'tapestry') {
    ctx.save();
    ctx.globalAlpha = 0.12;
    drawOrnamentalTapestry(ctx, 0, 0, W, H, PAL.bg, PAL.secondary);
    ctx.restore();
  }
  const intro = easeOutCubic(clamp(p / 0.35, 0, 1));
  const outro = 1 - clamp((p - 0.82) / 0.18, 0, 1);
  const alpha = intro * outro;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (sc.eyebrow) {
    ctx.fillStyle = PAL.secondary;
    ctx.font = '700 ' + Math.round(H * 0.028) + 'px ' + SPEC.art_bible.font_body;
    ctx.fillText(sc.eyebrow, W * 0.5, H * 0.36);
  }
  const ruleW = W * 0.28 * intro;
  ctx.strokeStyle = PAL.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - ruleW * 0.5, H * 0.42);
  ctx.lineTo(W * 0.5 + ruleW * 0.5, H * 0.42);
  ctx.stroke();

  const scale = lerp(0.97, 1.03, p);
  ctx.save();
  ctx.translate(W * 0.5, H * 0.53);
  ctx.scale(scale, scale);
  ctx.fillStyle = PAL.surface;
  ctx.font = '700 ' + Math.round(H * 0.092) + 'px ' + SPEC.art_bible.font_head;
  ctx.fillText(sc.title, 0, 0, W * 0.86);
  ctx.restore();

  if (sc.subtitle) {
    ctx.fillStyle = 'rgba(232,220,200,0.82)';
    ctx.font = '600 ' + Math.round(H * 0.032) + 'px ' + SPEC.art_bible.font_body;
    ctx.fillText(sc.subtitle, W * 0.5, H * 0.66);
  }
  ctx.restore();
}

function renderParallax(sc, p) {
  ctx.fillStyle = PAL.bg;
  ctx.fillRect(0, 0, W, H);
  const e = easeInOutCubic(p);
  const baseZoom = lerp(sc.camera.zoom_from, sc.camera.zoom_to, e);
  const focusZ = sc.rack_focus ? lerp(sc.rack_focus.from_z, sc.rack_focus.to_z, easeInOutCubic(clamp((p - 0.15) / 0.55, 0, 1))) : null;

  const sorted = [...sc.layers].sort((a, b) => a.z - b.z);
  for (const layer of sorted) {
    const zScale = 1 + (baseZoom - 1) * (0.45 + layer.z * 0.85);
    const ox = sc.camera.pan_x * W * e * layer.z;
    const oy = sc.camera.pan_y * H * e * layer.z;
    ctx.save();
    if (focusZ !== null && sc.rack_focus.strength > 0) {
      const blurPx = Math.abs(layer.z - focusZ) * sc.rack_focus.strength;
      if (blurPx > 0.35) ctx.filter = 'blur(' + blurPx.toFixed(1) + 'px)';
    }
    ctx.translate(W * 0.5 + ox, H * 0.5 + oy);
    ctx.scale(zScale, zScale);
    ctx.translate(-W * 0.5, -H * 0.5);
    if (layer.image && IMG_CACHE.has(layer.image)) {
      const im = IMG_CACHE.get(layer.image);
      ctx.drawImage(im, 0, 0, W, H);
    } else if (layer.vector) {
      drawVectorMotif(ctx, layer.vector, W, H, p, layer);
    }
    ctx.restore();
  }
  drawParticles(ctx, sc.particles, p);
  drawCaptionBar(ctx, sc.caption, easeOutCubic(clamp(p / 0.2, 0, 1)));
}

function renderTiltedMap(sc, p) {
  const e = easeInOutCubic(p);
  const camX = lerp(sc.camera.x_from, sc.camera.x_to, e);
  const camY = lerp(sc.camera.y_from, sc.camera.y_to, e);
  const zoom = lerp(sc.camera.zoom_from, sc.camera.zoom_to, e);
  const tiltRad = (sc.tilt_deg * Math.PI) / 180;
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);

  // True perspective projection from normalized map (u,v) in [0..1] to screen (sx,sy)
  function project(u, v) {
    const dx = (u - camX) * 1.45 * zoom;
    const dy = (v - camY) * 1.45 * zoom;
    const yTilt = dy * cosT;
    const depth = 1.65 + dy * sinT;
    const persp = 1.65 / Math.max(0.35, depth);
    return [W * 0.5 + dx * W * 0.62 * persp, H * 0.52 + yTilt * H * 0.95 * persp, persp];
  }

  // Deep ocean / satellite backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#111b24');
  bg.addColorStop(1, '#1d2b35');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Perspective-tilted topographic relief terrain tiles + contour rings
  ctx.save();
  const terrainCorners = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]].map(([u, v]) => project(u, v));
  drawInkOutlinePoly(ctx, terrainCorners, '#7e6c52', '#3a3026', 2);

  // Shaded relief contour bands
  for (let r = 0; r < 14; r++) {
    const cu = 0.14 + hash1(r * 13.7) * 0.72;
    const cv = 0.18 + hash1(r * 29.1) * 0.66;
    const rad = 0.06 + hash1(r * 5.3) * 0.12;
    const pts = [];
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      const wob = 1 + Math.sin(a * 3 + r) * 0.22;
      pts.push(project(cu + Math.cos(a) * rad * wob, cv + Math.sin(a) * rad * wob));
    }
    drawInkOutlinePoly(ctx, pts, r % 2 === 0 ? 'rgba(62,50,38,0.22)' : 'rgba(218,196,158,0.16)', 'rgba(26,22,18,0.14)', 1);
  }

  // Perspective lat/lon graticule
  ctx.strokeStyle = 'rgba(232,220,200,0.12)';
  ctx.lineWidth = 1;
  for (let g = 0.1; g <= 0.9; g += 0.1) {
    const a = project(g, 0.05); const b = project(g, 0.95);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    const c1 = project(0.05, g); const c2 = project(0.95, g);
    ctx.beginPath(); ctx.moveTo(c1[0], c1[1]); ctx.lineTo(c2[0], c2[1]); ctx.stroke();
  }

  // Animated spreading territory control masks
  for (const terr of sc.territories) {
    const prog = easeOutCubic(clamp((p - (terr.start_t ?? 0.1)) / Math.max(0.05, (terr.end_t ?? 0.85) - (terr.start_t ?? 0.1)), 0, 1));
    if (prog <= 0.01) continue;
    const [ou, ov] = terr.origin || [0.5, 0.5];
    const pts = (terr.points || []).map(([u, v]) => project(lerp(ou, u, prog), lerp(ov, v, prog)));
    ctx.save();
    ctx.globalAlpha = 0.72;
    drawInkOutlinePoly(ctx, pts, terr.color || '#2b2826', terr.border || PAL.accent, 3.5);
    ctx.restore();
  }

  // Glowing national borders
  for (const poly of sc.borders) {
    if (!Array.isArray(poly) || poly.length < 2) continue;
    const proj = poly.map(([u, v]) => project(u, v));
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.shadowColor = 'rgba(255, 232, 180, 0.55)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    proj.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
    ctx.stroke();
    ctx.restore();
  }

  // Cities
  for (const city of sc.cities) {
    const [sx, sy, pr] = project(city.x, city.y);
    const r = (city.capital ? 7 : 5) * pr;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = city.capital ? PAL.secondary : PAL.surface;
    ctx.fill();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '700 ' + Math.round(clamp(16 * pr, 12, 24)) + 'px ' + SPEC.art_bible.font_body;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(14,17,22,0.85)'; ctx.lineWidth = 4;
    ctx.strokeText(city.name, sx + r + 8, sy);
    ctx.fillStyle = PAL.surface;
    ctx.fillText(city.name, sx + r + 8, sy);
  }

  // Upright 2.5D illustrated pawns gliding along routes
  for (const pawn of sc.pawns) {
    const pts = pawn.path || [];
    if (pts.length < 2) continue;
    const segs = pts.length - 1;
    const pos = easeInOutCubic(p) * segs;
    const idx = Math.min(segs - 1, Math.floor(pos));
    const localU = pos - idx;
    const u = lerp(pts[idx][0], pts[idx + 1][0], localU);
    const v = lerp(pts[idx][1], pts[idx + 1][1], localU);
    const [sx, sy, pr] = project(u, v);

    // Trail arrow
    ctx.save();
    ctx.strokeStyle = pawn.color || PAL.accent;
    ctx.lineWidth = 3 * pr;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    const p0 = project(pts[0][0], pts[0][1]);
    ctx.moveTo(p0[0], p0[1]);
    for (let k = 1; k <= idx; k++) {
      const pk = project(pts[k][0], pts[k][1]);
      ctx.lineTo(pk[0], pk[1]);
    }
    ctx.lineTo(sx, sy);
    ctx.stroke();
    ctx.restore();

    // Ground contact shadow + upright billboard bust/medallion
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(sx, sy, 22 * pr, 9 * pr, 0, 0, Math.PI * 2); ctx.fill();
    const hPawn = 44 * pr;
    drawInkOutlinePoly(ctx, [[sx, sy], [sx - 18 * pr, sy - hPawn], [sx + 18 * pr, sy - hPawn]], pawn.color || PAL.accent, PAL.ink, 2.5);
    ctx.beginPath(); ctx.arc(sx, sy - hPawn - 10 * pr, 19 * pr, 0, Math.PI * 2);
    ctx.fillStyle = pawn.color || PAL.accent; ctx.fill();
    ctx.strokeStyle = PAL.surface; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = PAL.surface;
    ctx.font = '700 ' + Math.round(16 * pr) + 'px ' + SPEC.art_bible.font_body;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pawn.badge || '', sx, sy - hPawn - 10 * pr);
  }

  // Animated clash / explosion bursts
  for (const cl of sc.clashes) {
    if (p < cl.start_t || p > cl.end_t) continue;
    const cp = (p - cl.start_t) / Math.max(0.05, cl.end_t - cl.start_t);
    const [sx, sy, pr] = project(cl.x, cl.y);
    ctx.save();
    ctx.strokeStyle = PAL.accent;
    ctx.lineWidth = 4 * (1 - cp);
    ctx.globalAlpha = 1 - cp;
    ctx.beginPath(); ctx.arc(sx, sy, (14 + cp * 68) * pr, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f5ba42';
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, (16 * (1 - cp)) * pr), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Top-left cinema HUD stamp (region + date scrubber)
  if (sc.title || sc.date_start) {
    ctx.save();
    ctx.fillStyle = 'rgba(16, 20, 26, 0.84)';
    ctx.fillRect(42, 34, 420, 74);
    ctx.fillStyle = PAL.accent;
    ctx.fillRect(42, 34, 6, 74);
    ctx.fillStyle = PAL.surface;
    ctx.font = '700 22px ' + SPEC.art_bible.font_head;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(sc.title || 'STRATEGIC THEATER', 64, 46);
    if (sc.date_start) {
      ctx.fillStyle = PAL.secondary;
      ctx.font = '700 15px ' + SPEC.art_bible.font_body;
      const dateTxt = sc.date_end ? sc.date_start + '  ->  ' + sc.date_end : sc.date_start;
      ctx.fillText(dateTxt, 64, 78);
    }
    ctx.restore();
  }
}

function renderSplitPanel(sc, p) {
  const slide = easeOutCubic(clamp(p / 0.32, 0, 1));
  const slant = Math.tan((sc.angle_deg * Math.PI) / 180) * H * 0.5;
  const splitX = lerp(W * 1.12, W * 0.48, slide);

  // Left panel
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(splitX + slant, 0);
  ctx.lineTo(splitX - slant, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.clip();
  if (sc.left.image && IMG_CACHE.has(sc.left.image)) {
    ctx.drawImage(IMG_CACHE.get(sc.left.image), 0, 0, W, H);
  } else {
    drawVectorMotif(ctx, sc.left.motif, W, H, p, sc.left);
  }
  ctx.restore();

  // Right panel
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(splitX + slant, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, H);
  ctx.lineTo(splitX - slant, H);
  ctx.closePath();
  ctx.clip();
  ctx.translate(W * 0.14, 0);
  if (sc.right.image && IMG_CACHE.has(sc.right.image)) {
    ctx.drawImage(IMG_CACHE.get(sc.right.image), -W * 0.14, 0, W, H);
  } else {
    drawVectorMotif(ctx, sc.right.motif, W * 0.86, H, p, sc.right);
  }
  ctx.restore();

  // Crisp graphic-novel ink gutter border
  ctx.save();
  ctx.strokeStyle = PAL.surface;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(splitX + slant, -20);
  ctx.lineTo(splitX - slant, H + 20);
  ctx.stroke();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Top corner panel labels
  ctx.font = '700 18px ' + SPEC.art_bible.font_body;
  if (sc.left.label) {
    ctx.fillStyle = 'rgba(18,20,24,0.86)';
    ctx.fillRect(36, 32, 260, 40);
    ctx.fillStyle = PAL.surface;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(sc.left.label, 52, 52);
  }
  if (sc.right.label && slide > 0.3) {
    ctx.globalAlpha = clamp((slide - 0.3) / 0.7, 0, 1);
    ctx.fillStyle = 'rgba(18,20,24,0.86)';
    ctx.fillRect(W - 296, 32, 260, 40);
    ctx.fillStyle = PAL.secondary;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(sc.right.label, W - 52, 52);
  }
  ctx.restore();
  drawCaptionBar(ctx, sc.caption, slide);
}

function renderArchivalDoc(sc, p) {
  // Dark archive desk backdrop with warm tungsten overhead spot
  const desk = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, W * 0.65);
  desk.addColorStop(0, '#2a2520');
  desk.addColorStop(1, '#0e0f12');
  ctx.fillStyle = desk;
  ctx.fillRect(0, 0, W, H);

  const driftScale = lerp(0.96, 1.07, easeInOutCubic(p));
  const rotRad = lerp(-0.045, -0.015, easeInOutCubic(p));
  const docW = Math.round(W * 0.62);
  const docH = Math.round(H * 0.74);

  ctx.save();
  ctx.translate(W * 0.5, H * 0.49);
  ctx.scale(driftScale, driftScale);
  ctx.rotate(rotRad);

  // Soft elevation shadow
  ctx.shadowColor = 'rgba(0,0,0,0.58)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = PAL.surface;
  ctx.fillRect(-docW * 0.5, -docH * 0.5, docW, docH);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(26,25,23,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-docW * 0.5, -docH * 0.5, docW, docH);

  // Header metadata rule (resolution-proportional)
  const padX = Math.round(docW * 0.075);
  const topY = -docH * 0.5 + Math.round(docH * 0.12);
  ctx.fillStyle = PAL.accent;
  ctx.font = '700 ' + Math.round(docW * 0.02) + 'px ' + SPEC.art_bible.font_body;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(sc.doc_type, -docW * 0.5 + padX, topY);
  if (sc.date) {
    ctx.fillStyle = '#5a5248';
    ctx.textAlign = 'right';
    ctx.fillText(sc.date, docW * 0.5 - padX, topY);
  }
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = Math.max(1.5, docW * 0.0024);
  ctx.beginPath();
  ctx.moveTo(-docW * 0.5 + padX, topY + Math.round(docH * 0.068));
  ctx.lineTo(docW * 0.5 - padX, topY + Math.round(docH * 0.068));
  ctx.stroke();

  // Document heading
  ctx.fillStyle = PAL.ink;
  ctx.font = '700 ' + Math.round(docW * 0.036) + 'px ' + SPEC.art_bible.font_head;
  ctx.textAlign = 'left';
  ctx.fillText(sc.heading, -docW * 0.5 + padX, topY + Math.round(docH * 0.115), docW - padX * 2);

  // Body lines with animated luminous highlight sweep
  const bodyY = topY + Math.round(docH * 0.27);
  const lineH = Math.round(docH * 0.115);
  const bodyPx = Math.round(docW * 0.03);
  const hlProg = easeOutCubic(clamp((p - 0.18) / 0.45, 0, 1));
  ctx.font = '500 ' + bodyPx + 'px ' + SPEC.art_bible.font_head;
  sc.lines.forEach((ln, idx) => {
    const ly = bodyY + idx * lineH;
    if (idx === sc.highlight_line && hlProg > 0.01) {
      const tw = Math.min(docW - padX * 2, ctx.measureText(ln).width + 16);
      ctx.fillStyle = 'rgba(232, 178, 66, 0.42)';
      ctx.fillRect(-docW * 0.5 + padX - 8, ly - 5, tw * hlProg, Math.round(bodyPx * 1.42));
      ctx.strokeStyle = PAL.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-docW * 0.5 + padX - 4, ly + Math.round(bodyPx * 1.24));
      ctx.lineTo(-docW * 0.5 + padX - 4 + tw * hlProg, ly + Math.round(bodyPx * 1.24));
      ctx.stroke();
    }
    ctx.fillStyle = PAL.ink;
    ctx.fillText(ln, -docW * 0.5 + padX, ly, docW - padX * 2);
  });

  // Verified primary source stamp
  ctx.strokeStyle = 'rgba(26,25,23,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-docW * 0.5 + padX, docH * 0.5 - Math.round(docH * 0.155));
  ctx.lineTo(docW * 0.5 - padX, docH * 0.5 - Math.round(docH * 0.155));
  ctx.stroke();
  ctx.fillStyle = '#4e473e';
  ctx.font = '600 ' + Math.round(docW * 0.0185) + 'px ' + SPEC.art_bible.font_body;
  ctx.fillText(sc.source, -docW * 0.5 + padX, docH * 0.5 - Math.round(docH * 0.115), docW - padX * 2);
  ctx.restore();
}

function renderScene(sc, p) {
  if (sc.kind === 'chapter_card') renderChapterCard(sc, p);
  else if (sc.kind === 'parallax') renderParallax(sc, p);
  else if (sc.kind === 'tilted_map') renderTiltedMap(sc, p);
  else if (sc.kind === 'split_panel') renderSplitPanel(sc, p);
  else renderArchivalDoc(sc, p);
}

function applyFilmicFinish(t) {
  // Subtle anamorphic edge vignette
  if (SPEC.art_bible.vignette > 0) {
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.28, W * 0.5, H * 0.5, W * 0.68);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,' + SPEC.art_bible.vignette.toFixed(2) + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }
  // Subtle deterministic film grain shifted cleanly per frame
  if (SPEC.art_bible.grain > 0) {
    ctx.save();
    ctx.globalAlpha = SPEC.art_bible.grain;
    ctx.globalCompositeOperation = 'overlay';
    const ox = Math.floor(hash1(Math.floor(t * 24) * 3.1) * 80);
    const oy = Math.floor(hash1(Math.floor(t * 24) * 7.7) * 80);
    for (let x = -ox; x < W; x += 160) {
      for (let y = -oy; y < H; y += 160) ctx.drawImage(grainCanvas, x, y);
    }
    ctx.restore();
  }
}

window.renderAt = async function renderAt(t) {
  await READY;
  const clampedT = clamp(t, 0, Math.max(0.001, SPEC.total_seconds - 0.0001));
  let idx = SPEC.scenes.length - 1;
  for (let i = 0; i < SPEC.scenes.length; i++) {
    if (clampedT < SPEC.scenes[i].end_t) { idx = i; break; }
  }
  const sc = SPEC.scenes[idx];
  const localP = clamp((clampedT - sc.start_t) / Math.max(0.001, sc.duration), 0, 1);
  renderScene(sc, localP);

  // Subtle dip-to-black transition edge on dip cuts
  if (sc.transition === 'dip' && localP > 0.88) {
    const fade = clamp((localP - 0.88) / 0.12, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,' + fade.toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  applyFilmicFinish(clampedT);
};

// Support ?t=<seconds> interactive browser preview
const qT = Number(new URLSearchParams(location.search).get('t') || '0');
window.renderAt(Number.isFinite(qT) ? qT : 0);
</script>
</body>
</html>
`;
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write('Usage: node build_doc_scene.mjs <doc.json | --demo> <out.html>\n');
    process.exit(0);
  }
  if (argv.length !== 2) fail('expected <doc.json | --demo> and <out.html>');
  const isDemo = argv[0] === '--demo';
  const baseDir = isDemo ? process.cwd() : dirname(resolve(argv[0]));
  const raw = isDemo ? DEMO_DOC_SPEC : JSON.parse(readFileSync(resolve(argv[0]), 'utf8'));
  const spec = validateSpec(raw, baseDir);
  const outPath = resolve(argv[1]);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buildDocHtml(spec), 'utf8');
  process.stdout.write(
    `${JSON.stringify({
      ok: true,
      out: outPath,
      width: spec.width,
      height: spec.height,
      fps: spec.fps,
      scenes: spec.scenes.length,
      seconds: spec.total_seconds,
      aspect: spec.art_bible.aspect,
    })}\n`,
  );
}

const isEntry =
  process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
if (isEntry) main(process.argv.slice(2));
