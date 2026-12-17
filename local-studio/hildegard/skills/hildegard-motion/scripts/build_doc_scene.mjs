#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Deterministic 60fps HTML5 Canvas 2.5D Studio Documentary Compositor for Hildegard.
//
// IRON LAW: Never draw characters, vehicles, architecture, or terrain with crude JS polygons.
// This engine composites REAL art-directed plates, alpha-cutout layers, shaded satellite/DEM
// relief map imagery, and archival scans (from hildegard-art, Blender/Baku 3D, or lss archives)
// into broadcast 2.33:1 CinemaScope / 2:1 Univisium / 16:9 cinema motion:
//   - chapter_card : CinemaScope date/place stamp + ornamental watermark + silence-drop dips
//   - parallax     : Multi-plane 2.5D camera push/pan over real art plates + rack-focus DOF +
//                    volumetric light shafts + seeded smoke/dust/embers/snow/rain
//   - tilted_map   : True 3D perspective-warped real relief map image + glowing borders +
//                    animated expanding territory fills + upright 2.5D pawns + clash bursts
//   - split_panel  : Graphic-novel angled diagonal divider juxtaposing two live animated art plates
//   - archival_doc : 2.5D tilted primary-source document + tungsten spot + luminous highlight sweep
//
// Exposes window.renderAt(t) and window.__hildegardCanvas for render_web.mjs.
//
//   node build_doc_scene.mjs doc.json out.html

import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const FONT_ALLOW_RE = /^[A-Za-z0-9 ,"'_-]+$/;
const DATA_IMG_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const ALLOWED_IMG_EXTS = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
]);
const ALLOWED_PALETTE_KEYS = new Set(['bg', 'surface', 'ink', 'accent', 'secondary']);
const MAX_IMG_BYTES = 24 * 1024 * 1024;
const SCENE_KINDS = new Set(['chapter_card', 'parallax', 'tilted_map', 'split_panel', 'archival_doc']);
const PARTICLE_KINDS = new Set(['none', 'smoke', 'dust', 'embers', 'snow', 'blossoms', 'rain']);
const OVERLAY_KINDS = new Set([
  'light_shafts',
  'atmospheric_haze',
  'foreground_vignette',
  'ornamental_tapestry',
]);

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

function checkFont(v, name, fallback) {
  const s = v === undefined || v === null ? fallback : str(v, name, 120, true);
  if (!FONT_ALLOW_RE.test(s)) {
    fail(`${name} contains disallowed characters (allowed: letters, digits, spaces, commas, quotes, _, -)`);
  }
  return s;
}

function inlineImage(rawVal, baseDir, fieldName, required = false) {
  if (rawVal === undefined || rawVal === null || rawVal === '') {
    if (required) {
      fail(
        `${fieldName} is required (real art-directed image plate or Blender render; never programmer-art boxes)`,
      );
    }
    return null;
  }
  if (typeof rawVal !== 'string') fail(`${fieldName} must be a string`);
  const imgPath = rawVal.trim();
  if (!imgPath) {
    if (required) fail(`${fieldName} must be non-empty`);
    return null;
  }
  if (imgPath.startsWith('data:')) {
    if (imgPath.length > Math.ceil((MAX_IMG_BYTES * 4) / 3) + 64) {
      fail(`${fieldName} data URI exceeds maximum image size`);
    }
    if (!DATA_IMG_RE.test(imgPath)) {
      fail(`${fieldName} data URI must be a valid base64 data:image/(png|jpeg|webp|svg+xml) URI`);
    }
    return imgPath;
  }
  if (imgPath.length > 400) fail(`${fieldName} file path exceeds 400 characters`);
  if (isAbsolute(imgPath) || imgPath.startsWith('~')) {
    fail(`${fieldName} must be a relative path inside the spec directory (absolute paths are rejected)`);
  }
  const realBase = realpathSync(resolve(baseDir));
  const candidate = resolve(realBase, imgPath);
  if (!existsSync(candidate)) fail(`${fieldName} image not found: ${imgPath}`);
  const realFull = realpathSync(candidate);
  const rel = relative(realBase, realFull);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    fail(`${fieldName} escapes the spec directory (path traversal and external symlinks are blocked)`);
  }
  const st = statSync(realFull);
  if (!st.isFile()) fail(`${fieldName} must be a regular file`);
  if (st.size > MAX_IMG_BYTES) fail(`${fieldName} exceeds ${MAX_IMG_BYTES} byte limit`);
  const ext = extname(realFull).toLowerCase();
  const mime = ALLOWED_IMG_EXTS.get(ext);
  if (!mime)
    fail(`${fieldName} extension ${ext || '(none)'} not allowed (use .png, .jpg, .jpeg, .webp, or .svg)`);
  const b64 = readFileSync(realFull).toString('base64');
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
  const pal = ab.palette && typeof ab.palette === 'object' && !Array.isArray(ab.palette) ? ab.palette : null;
  if (!pal)
    fail('art_bible.palette object is required with canonical keys: bg, surface, ink, accent, secondary');
  const unknownPalKeys = Object.keys(pal).filter((k) => !ALLOWED_PALETTE_KEYS.has(k));
  if (unknownPalKeys.length > 0) {
    fail(
      `art_bible.palette has unknown key(s): ${unknownPalKeys.join(', ')} (allowed: bg, surface, ink, accent, secondary)`,
    );
  }
  const artBible = {
    aspect: str(ab.aspect ?? '2.33:1', 'art_bible.aspect', 24, true),
    style: str(ab.style ?? '', 'art_bible.style', 260, true),
    palette: {
      bg: checkHex(pal.bg, 'art_bible.palette.bg', '#12151b'),
      surface: checkHex(pal.surface, 'art_bible.palette.surface', '#eadfce'),
      ink: checkHex(pal.ink, 'art_bible.palette.ink', '#181614'),
      accent: checkHex(pal.accent, 'art_bible.palette.accent', '#c44b2b'),
      secondary: checkHex(pal.secondary, 'art_bible.palette.secondary', '#d4a048'),
    },
    grain: num(ab.grain ?? 0.03, 'art_bible.grain', 0, 0.12),
    vignette: num(ab.vignette ?? 0.3, 'art_bible.vignette', 0, 0.75),
    font_head: checkFont(ab.font_head, 'art_bible.font_head', 'Georgia, "Times New Roman", serif'),
    font_body: checkFont(ab.font_body, 'art_bible.font_body', '"Helvetica Neue", Arial, sans-serif'),
  };

  if (!Array.isArray(raw.scenes) || raw.scenes.length === 0) fail('scenes must be a non-empty array');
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
        backdrop_image: s.backdrop_image
          ? inlineImage(s.backdrop_image, baseDir, `scenes[${i}].backdrop_image`)
          : null,
      };
    }

    if (kind === 'parallax') {
      if (!Array.isArray(s.layers) || s.layers.length < 1 || s.layers.length > 8) {
        fail(`scenes[${i}].layers must have 1 to 8 planes`);
      }
      let realImageCount = 0;
      const layers = s.layers.map((l, j) => {
        if (!l || typeof l !== 'object') fail(`scenes[${i}].layers[${j}] must be an object`);
        const z = num(l.z ?? 0.5, `scenes[${i}].layers[${j}].z`, 0.05, 2.0);
        const imageData = l.image ? inlineImage(l.image, baseDir, `scenes[${i}].layers[${j}].image`) : null;
        if (imageData) realImageCount++;
        const overlay = l.overlay ? str(l.overlay, `scenes[${i}].layers[${j}].overlay`, 40) : null;
        if (!imageData && !overlay) {
          fail(
            `scenes[${i}].layers[${j}] needs a real art image plate or an atmospheric overlay (${[...OVERLAY_KINDS].join(', ')})`,
          );
        }
        if (overlay && !OVERLAY_KINDS.has(overlay)) {
          fail(`scenes[${i}].layers[${j}].overlay must be one of ${[...OVERLAY_KINDS].join(', ')}`);
        }
        return {
          z,
          image: imageData,
          overlay,
          opacity: num(l.opacity ?? 1.0, `scenes[${i}].layers[${j}].opacity`, 0.05, 1.0),
          tint: checkHex(l.tint, `scenes[${i}].layers[${j}].tint`, artBible.palette.secondary),
          dx: num(l.dx ?? 0, `scenes[${i}].layers[${j}].dx`, -0.4, 0.4),
          dy: num(l.dy ?? 0, `scenes[${i}].layers[${j}].dy`, -0.4, 0.4),
          scale: num(l.scale ?? 1.0, `scenes[${i}].layers[${j}].scale`, 0.2, 2.5),
          blend: str(l.blend ?? 'source-over', `scenes[${i}].layers[${j}].blend`, 24),
        };
      });
      if (realImageCount === 0) {
        fail(`scenes[${i}] (parallax) requires at least one real art-directed image plate`);
      }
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
          zoom_from: num(cam.zoom_from ?? 1.02, `scenes[${i}].camera.zoom_from`, 0.9, 1.6),
          zoom_to: num(cam.zoom_to ?? 1.12, `scenes[${i}].camera.zoom_to`, 0.9, 1.6),
          pan_x: num(cam.pan_x ?? -0.04, `scenes[${i}].camera.pan_x`, -0.25, 0.25),
          pan_y: num(cam.pan_y ?? -0.01, `scenes[${i}].camera.pan_y`, -0.25, 0.25),
        },
        rack_focus: rf
          ? {
              from_z: num(rf.from_z ?? 1.2, `scenes[${i}].rack_focus.from_z`, 0.05, 2.0),
              to_z: num(rf.to_z ?? 0.55, `scenes[${i}].rack_focus.to_z`, 0.05, 2.0),
              strength: num(rf.strength ?? 3.5, `scenes[${i}].rack_focus.strength`, 0, 12),
            }
          : null,
        particles: {
          kind: pKind,
          density: num(pt.density ?? 40, `scenes[${i}].particles.density`, 0, 140, true),
          wind: num(pt.wind ?? 0.9, `scenes[${i}].particles.wind`, -3, 3),
        },
        layers,
      };
    }

    if (kind === 'tilted_map') {
      const mapImage = inlineImage(s.map_image, baseDir, `scenes[${i}].map_image`, true);
      const cam = s.camera && typeof s.camera === 'object' ? s.camera : {};
      const pawns = (Array.isArray(s.pawns) ? s.pawns : []).map((pw, k) => ({
        ...pw,
        portrait_image: pw.portrait_image
          ? inlineImage(pw.portrait_image, baseDir, `scenes[${i}].pawns[${k}].portrait_image`)
          : null,
      }));
      return {
        ...base,
        map_image: mapImage,
        title: str(s.title ?? '', `scenes[${i}].title`, 80),
        date_start: str(s.date_start ?? '', `scenes[${i}].date_start`, 32),
        date_end: str(s.date_end ?? '', `scenes[${i}].date_end`, 32),
        tilt_deg: num(s.tilt_deg ?? 34, `scenes[${i}].tilt_deg`, 12, 54),
        camera: {
          x_from: num(cam.x_from ?? 0.45, `scenes[${i}].camera.x_from`, 0.1, 0.9),
          y_from: num(cam.y_from ?? 0.54, `scenes[${i}].camera.y_from`, 0.1, 0.9),
          x_to: num(cam.x_to ?? 0.54, `scenes[${i}].camera.x_to`, 0.1, 0.9),
          y_to: num(cam.y_to ?? 0.47, `scenes[${i}].camera.y_to`, 0.1, 0.9),
          zoom_from: num(cam.zoom_from ?? 1.05, `scenes[${i}].camera.zoom_from`, 0.8, 2.2),
          zoom_to: num(cam.zoom_to ?? 1.24, `scenes[${i}].camera.zoom_to`, 0.8, 2.2),
        },
        borders: Array.isArray(s.borders) ? s.borders : [],
        cities: Array.isArray(s.cities) ? s.cities : [],
        territories: Array.isArray(s.territories) ? s.territories : [],
        pawns,
        clashes: Array.isArray(s.clashes) ? s.clashes : [],
      };
    }

    if (kind === 'split_panel') {
      const left = s.left && typeof s.left === 'object' ? s.left : {};
      const right = s.right && typeof s.right === 'object' ? s.right : {};
      const leftImg = inlineImage(left.image, baseDir, `scenes[${i}].left.image`, true);
      const rightImg = inlineImage(right.image, baseDir, `scenes[${i}].right.image`, true);
      return {
        ...base,
        angle_deg: num(s.angle_deg ?? -10, `scenes[${i}].angle_deg`, -22, 22),
        caption: str(s.caption ?? '', `scenes[${i}].caption`, 160),
        particles:
          s.particles && typeof s.particles === 'object'
            ? {
                kind: str(s.particles.kind ?? 'none', `scenes[${i}].particles.kind`, 24),
                density: num(s.particles.density ?? 28, `scenes[${i}].particles.density`, 0, 120, true),
                wind: num(s.particles.wind ?? 0.8, `scenes[${i}].particles.wind`, -3, 3),
              }
            : { kind: 'none', density: 0, wind: 0 },
        left: {
          label: str(left.label ?? '', `scenes[${i}].left.label`, 64),
          image: leftImg,
          pan_x: num(left.pan_x ?? -0.03, `scenes[${i}].left.pan_x`, -0.2, 0.2),
          zoom_to: num(left.zoom_to ?? 1.1, `scenes[${i}].left.zoom_to`, 1.0, 1.4),
        },
        right: {
          label: str(right.label ?? '', `scenes[${i}].right.label`, 64),
          image: rightImg,
          pan_x: num(right.pan_x ?? 0.03, `scenes[${i}].right.pan_x`, -0.2, 0.2),
          zoom_to: num(right.zoom_to ?? 1.12, `scenes[${i}].right.zoom_to`, 1.0, 1.4),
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

const IMG_CACHE = new Map();
function collectImages() {
  const urls = [];
  for (const sc of SPEC.scenes) {
    if (sc.backdrop_image) urls.push(sc.backdrop_image);
    if (sc.map_image) urls.push(sc.map_image);
    if (sc.layers) for (const l of sc.layers) if (l.image) urls.push(l.image);
    if (sc.left && sc.left.image) urls.push(sc.left.image);
    if (sc.right && sc.right.image) urls.push(sc.right.image);
    if (sc.pawns) for (const pw of sc.pawns) if (pw.portrait_image) urls.push(pw.portrait_image);
  }
  return Promise.all(urls.map((u) => new Promise((res, rej) => {
    if (IMG_CACHE.has(u)) return res();
    const im = new Image();
    im.onload = () => { IMG_CACHE.set(u, im); res(); };
    im.onerror = () => rej(new Error('Failed to decode inlined image plate'));
    im.src = u;
  })));
}
const READY = collectImages();

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, u) { return a + (b - a) * u; }
function easeOutCubic(u) { const c = clamp(u, 0, 1); return 1 - Math.pow(1 - c, 3); }
function easeInOutCubic(u) { const c = clamp(u, 0, 1); return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2; }
function hash1(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); }

// Deterministic film-grain tile (zero Math.random)
const grainCanvas = document.createElement('canvas');
grainCanvas.width = 160;
grainCanvas.height = 160;
{
  const gctx = grainCanvas.getContext('2d');
  const img = gctx.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(hash1(i * 0.25 + 17) * 255);
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  gctx.putImageData(img, 0, 0);
}

// Draw an image covering W x H cleanly preserving aspect ratio (no squash)
function drawCover(c, im, targetW, targetH) {
  const ir = im.width / Math.max(1, im.height);
  const tr = targetW / Math.max(1, targetH);
  let dw = targetW;
  let dh = targetH;
  if (ir > tr) { dh = targetH; dw = targetH * ir; }
  else { dw = targetW; dh = targetW / ir; }
  c.drawImage(im, (targetW - dw) * 0.5, (targetH - dh) * 0.5, dw, dh);
}

function drawOrnamentalTapestry(c, x, y, w, h, strokeColor) {
  c.save();
  c.strokeStyle = strokeColor || PAL.secondary;
  c.lineWidth = 1.6;
  const step = Math.max(68, Math.round(h * 0.16));
  for (let gx = x - step; gx < x + w + step; gx += step) {
    for (let gy = y - step; gy < y + h + step; gy += step) {
      c.save();
      c.translate(gx, gy);
      c.globalAlpha = 0.2;
      for (let k = 0; k < 8; k++) {
        c.rotate(Math.PI / 4);
        c.beginPath();
        c.ellipse(0, step * 0.22, step * 0.08, step * 0.2, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.beginPath(); c.arc(0, 0, step * 0.1, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
  }
  c.restore();
}

function drawOverlay(c, overlay, tint, p) {
  if (overlay === 'light_shafts') {
    c.save();
    for (let i = 0; i < 4; i++) {
      const sx = W * (0.12 + i * 0.24 + Math.sin(p * 1.4 + i) * 0.02);
      const grad = c.createLinearGradient(sx, 0, sx + W * 0.18, H);
      grad.addColorStop(0, 'rgba(255, 224, 166, 0.14)');
      grad.addColorStop(0.65, 'rgba(255, 210, 140, 0.04)');
      grad.addColorStop(1, 'rgba(255, 210, 140, 0)');
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(sx - 40, 0); c.lineTo(sx + 95, 0);
      c.lineTo(sx + W * 0.26, H); c.lineTo(sx + W * 0.08, H);
      c.closePath();
      c.fill();
    }
    c.restore();
  } else if (overlay === 'atmospheric_haze') {
    const g = c.createLinearGradient(0, H * 0.45, 0, H);
    g.addColorStop(0, 'rgba(230, 185, 130, 0)');
    g.addColorStop(0.7, 'rgba(218, 168, 108, 0.16)');
    g.addColorStop(1, 'rgba(18, 18, 22, 0.42)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  } else if (overlay === 'foreground_vignette') {
    const g = c.createRadialGradient(W * 0.5, H * 0.5, W * 0.25, W * 0.5, H * 0.5, W * 0.65);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(10,10,12,0.55)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  } else if (overlay === 'ornamental_tapestry') {
    drawOrnamentalTapestry(c, 0, 0, W, H, tint);
  }
}

function drawParticles(c, pt, p) {
  if (!pt || pt.kind === 'none' || pt.density <= 0) return;
  c.save();
  for (let i = 0; i < pt.density; i++) {
    const sx = hash1(i * 19.3 + 1.1);
    const sy = hash1(i * 37.7 + 4.2);
    const sz = 0.5 + hash1(i * 11.9) * 1.6;
    let x = ((sx + p * 0.18 * pt.wind * sz) % 1 + 1) % 1;
    let y = sy;
    if (pt.kind === 'dust' || pt.kind === 'smoke') {
      y = ((sy - p * 0.09 * sz) % 1 + 1) % 1;
      const rad = (pt.kind === 'smoke' ? 42 : 4.2) * sz;
      const g = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, rad);
      if (pt.kind === 'smoke') {
        g.addColorStop(0, 'rgba(38, 42, 48, 0.26)');
        g.addColorStop(1, 'rgba(38, 42, 48, 0)');
      } else {
        g.addColorStop(0, 'rgba(246, 218, 162, 0.34)');
        g.addColorStop(1, 'rgba(246, 218, 162, 0)');
      }
      c.fillStyle = g;
      c.beginPath(); c.arc(x * W, y * H, rad, 0, Math.PI * 2); c.fill();
    } else if (pt.kind === 'embers') {
      y = ((sy - p * 0.32 * sz) % 1 + 1) % 1;
      c.fillStyle = 'rgba(245, 138, 48, 0.82)';
      c.beginPath(); c.arc(x * W, y * H, 2.4 * sz, 0, Math.PI * 2); c.fill();
    } else if (pt.kind === 'snow' || pt.kind === 'blossoms') {
      y = ((sy + p * 0.22 * sz) % 1 + 1) % 1;
      x = ((x + Math.sin(p * 6 + i) * 0.02) % 1 + 1) % 1;
      c.fillStyle = pt.kind === 'blossoms' ? 'rgba(242, 174, 192, 0.72)' : 'rgba(245, 248, 255, 0.75)';
      c.beginPath(); c.arc(x * W, y * H, 3.2 * sz, 0, Math.PI * 2); c.fill();
    } else if (pt.kind === 'rain') {
      y = ((sy + p * 0.9 * sz) % 1 + 1) % 1;
      c.strokeStyle = 'rgba(205, 224, 240, 0.35)';
      c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(x * W, y * H); c.lineTo(x * W - 6 * pt.wind, y * H + 28 * sz); c.stroke();
    }
  }
  c.restore();
}

function drawCaptionBar(c, text, alpha) {
  if (!text) return;
  c.save();
  c.globalAlpha = clamp(alpha, 0, 1);
  const barH = Math.round(H * 0.13);
  const g = c.createLinearGradient(0, H - barH * 1.75, 0, H);
  g.addColorStop(0, 'rgba(10,12,16,0)');
  g.addColorStop(0.55, 'rgba(10,12,16,0.62)');
  g.addColorStop(1, 'rgba(10,12,16,0.92)');
  c.fillStyle = g;
  c.fillRect(0, H - barH * 1.75, W, barH * 1.75);
  c.fillStyle = PAL.surface;
  c.font = '600 ' + Math.round(H * 0.042) + 'px ' + SPEC.art_bible.font_body;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = 'rgba(0,0,0,0.75)';
  c.shadowBlur = 8;
  c.fillText(text, W * 0.5, H - barH * 0.44, W * 0.88);
  c.restore();
}

function renderChapterCard(sc, p) {
  ctx.fillStyle = PAL.bg;
  ctx.fillRect(0, 0, W, H);
  if (sc.backdrop_image && IMG_CACHE.has(sc.backdrop_image)) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.translate(W * 0.5, H * 0.5);
    const z = lerp(1.02, 1.08, p);
    ctx.scale(z, z);
    ctx.translate(-W * 0.5, -H * 0.5);
    drawCover(ctx, IMG_CACHE.get(sc.backdrop_image), W, H);
    ctx.restore();
  }
  if (sc.watermark === 'tapestry') {
    ctx.save();
    ctx.globalAlpha = 0.16;
    drawOrnamentalTapestry(ctx, 0, 0, W, H, PAL.secondary);
    ctx.restore();
  }
  const intro = easeOutCubic(clamp(p / 0.35, 0, 1));
  const outro = 1 - clamp((p - 0.84) / 0.16, 0, 1);
  const alpha = intro * outro;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (sc.eyebrow) {
    ctx.fillStyle = PAL.secondary;
    ctx.font = '700 ' + Math.round(H * 0.03) + 'px ' + SPEC.art_bible.font_body;
    ctx.fillText(sc.eyebrow, W * 0.5, H * 0.35);
  }
  const ruleW = W * 0.26 * intro;
  ctx.strokeStyle = PAL.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - ruleW * 0.5, H * 0.415);
  ctx.lineTo(W * 0.5 + ruleW * 0.5, H * 0.415);
  ctx.stroke();

  const scale = lerp(0.97, 1.03, p);
  ctx.save();
  ctx.translate(W * 0.5, H * 0.53);
  ctx.scale(scale, scale);
  ctx.fillStyle = PAL.surface;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.font = '700 ' + Math.round(H * 0.098) + 'px ' + SPEC.art_bible.font_head;
  ctx.fillText(sc.title, 0, 0, W * 0.86);
  ctx.restore();

  if (sc.subtitle) {
    ctx.fillStyle = 'rgba(234,223,206,0.85)';
    ctx.font = '600 ' + Math.round(H * 0.034) + 'px ' + SPEC.art_bible.font_body;
    ctx.fillText(sc.subtitle, W * 0.5, H * 0.67);
  }
  ctx.restore();
}

function renderParallax(sc, p) {
  ctx.fillStyle = PAL.bg;
  ctx.fillRect(0, 0, W, H);
  const e = easeInOutCubic(p);
  const baseZoom = lerp(sc.camera.zoom_from, sc.camera.zoom_to, e);
  const focusZ = sc.rack_focus
    ? lerp(sc.rack_focus.from_z, sc.rack_focus.to_z, easeInOutCubic(clamp((p - 0.12) / 0.58, 0, 1)))
    : null;

  const sorted = [...sc.layers].sort((a, b) => a.z - b.z);
  for (const layer of sorted) {
    const zScale = (1 + (baseZoom - 1) * (0.45 + layer.z * 0.85)) * layer.scale;
    const ox = (sc.camera.pan_x * e * layer.z + layer.dx) * W;
    const oy = (sc.camera.pan_y * e * layer.z + layer.dy) * H;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = layer.blend || 'source-over';
    if (focusZ !== null && sc.rack_focus.strength > 0 && layer.image) {
      const blurPx = Math.abs(layer.z - focusZ) * sc.rack_focus.strength;
      if (blurPx > 0.35) ctx.filter = 'blur(' + blurPx.toFixed(1) + 'px)';
    }
    ctx.translate(W * 0.5 + ox, H * 0.5 + oy);
    ctx.scale(zScale, zScale);
    ctx.translate(-W * 0.5, -H * 0.5);
    if (layer.image && IMG_CACHE.has(layer.image)) {
      drawCover(ctx, IMG_CACHE.get(layer.image), W, H);
    } else if (layer.overlay) {
      drawOverlay(ctx, layer.overlay, layer.tint, p);
    }
    ctx.restore();
  }
  drawParticles(ctx, sc.particles, p);
  drawCaptionBar(ctx, sc.caption, easeOutCubic(clamp(p / 0.2, 0, 1)));
}

// Perspective-projected real shaded relief map + animated frontlines + upright 2.5D pawns
function renderTiltedMap(sc, p) {
  const e = easeInOutCubic(p);
  const camX = lerp(sc.camera.x_from, sc.camera.x_to, e);
  const camY = lerp(sc.camera.y_from, sc.camera.y_to, e);
  const zoom = lerp(sc.camera.zoom_from, sc.camera.zoom_to, e);
  const tiltRad = (sc.tilt_deg * Math.PI) / 180;
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);

  function project(u, v) {
    const dx = (u - camX) * 1.35 * zoom;
    const dy = (v - camY) * 1.35 * zoom;
    const yTilt = dy * cosT;
    const depth = 1.65 - dy * sinT;
    const persp = 1.65 / Math.max(0.32, depth);
    return [W * 0.5 + dx * W * 0.72 * persp, H * 0.52 + yTilt * H * 1.05 * persp, persp];
  }

  ctx.fillStyle = '#0d151d';
  ctx.fillRect(0, 0, W, H);

  // Perspective-warped real shaded relief map texture via horizontal scanline strips
  const im = sc.map_image && IMG_CACHE.get(sc.map_image);
  if (im) {
    const strips = 96;
    for (let s = 0; s < strips; s++) {
      const v0 = s / strips;
      const v1 = (s + 1) / strips;
      const [lx0, sy0] = project(0, v0);
      const [rx0] = project(1, v0);
      const [, sy1] = project(0, v1);
      const rowH = sy1 - sy0;
      if (rowH <= 0.2 || sy1 < -4 || sy0 > H + 4) continue;
      ctx.drawImage(
        im,
        0,
        v0 * im.height,
        im.width,
        Math.max(1, (v1 - v0) * im.height),
        lx0,
        sy0,
        rx0 - lx0,
        rowH + 1.2,
      );
    }
    // Subtle dark atmospheric depth gradient toward far horizon
    const fog = ctx.createLinearGradient(0, 0, 0, H * 0.42);
    fog.addColorStop(0, 'rgba(13, 21, 29, 0.72)');
    fog.addColorStop(1, 'rgba(13, 21, 29, 0)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, W, H * 0.42);
  }

  // Animated spreading territory control zones
  for (const terr of sc.territories) {
    const st = terr.start_t ?? 0.1;
    const et = terr.end_t ?? 0.85;
    const prog = easeOutCubic(clamp((p - st) / Math.max(0.05, et - st), 0, 1));
    if (prog <= 0.01) continue;
    const [ou, ov] = terr.origin || [0.5, 0.5];
    const pts = (terr.points || []).map(([u, v]) => project(lerp(ou, u, prog), lerp(ov, v, prog)));
    ctx.save();
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
    ctx.closePath();
    ctx.fillStyle = terr.color || 'rgba(26, 22, 20, 0.68)';
    ctx.globalAlpha = 0.62;
    ctx.fill();
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = terr.border || PAL.accent;
    ctx.lineWidth = 3.5;
    ctx.shadowColor = terr.border || PAL.accent;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();
  }

  // Glowing national borders
  for (const poly of sc.borders) {
    if (!Array.isArray(poly) || poly.length < 2) continue;
    const proj = poly.map(([u, v]) => project(u, v));
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 245, 220, 0.86)';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255, 232, 180, 0.6)';
    ctx.shadowBlur = 9;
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
    ctx.font = '700 ' + Math.round(clamp(18 * pr, 13, 28)) + 'px ' + SPEC.art_bible.font_body;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(10,12,16,0.9)'; ctx.lineWidth = 5;
    ctx.strokeText(city.name, sx + r + 9, sy);
    ctx.fillStyle = PAL.surface;
    ctx.fillText(city.name, sx + r + 9, sy);
  }

  // Upright 2.5D unit/leader pawns gliding along routes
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

    ctx.save();
    ctx.strokeStyle = pawn.color || PAL.accent;
    ctx.lineWidth = 3.5 * pr;
    ctx.setLineDash([10, 7]);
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

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(sx, sy, 24 * pr, 9 * pr, 0, 0, Math.PI * 2); ctx.fill();
    const hPawn = 48 * pr;
    const rad = 21 * pr;
    ctx.beginPath();
    ctx.moveTo(sx, sy); ctx.lineTo(sx - 16 * pr, sy - hPawn); ctx.lineTo(sx + 16 * pr, sy - hPawn);
    ctx.closePath();
    ctx.fillStyle = pawn.color || PAL.accent; ctx.fill();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.stroke();

    const pIm = pawn.portrait_image && IMG_CACHE.get(pawn.portrait_image);
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy - hPawn - 10 * pr, rad, 0, Math.PI * 2);
    ctx.fillStyle = pawn.color || PAL.accent; ctx.fill();
    if (pIm) {
      ctx.clip();
      ctx.drawImage(pIm, sx - rad, sy - hPawn - 10 * pr - rad, rad * 2, rad * 2);
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(sx, sy - hPawn - 10 * pr, rad, 0, Math.PI * 2);
    ctx.strokeStyle = PAL.surface; ctx.lineWidth = 2.8; ctx.stroke();
    if (!pIm) {
      ctx.fillStyle = PAL.surface;
      ctx.font = '700 ' + Math.round(17 * pr) + 'px ' + SPEC.art_bible.font_body;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pawn.badge || '', sx, sy - hPawn - 10 * pr);
    }
  }

  // Animated clash bursts
  for (const cl of sc.clashes) {
    if (p < cl.start_t || p > cl.end_t) continue;
    const cp = (p - cl.start_t) / Math.max(0.05, cl.end_t - cl.start_t);
    const [sx, sy, pr] = project(cl.x, cl.y);
    ctx.save();
    ctx.strokeStyle = PAL.accent;
    ctx.lineWidth = 4.5 * (1 - cp);
    ctx.globalAlpha = 1 - cp;
    ctx.beginPath(); ctx.arc(sx, sy, (16 + cp * 76) * pr, 0, Math.PI * 2); ctx.stroke();
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, (32 * (1 - cp) + 6) * pr);
    g.addColorStop(0, 'rgba(255, 224, 130, 0.95)');
    g.addColorStop(0.5, 'rgba(218, 86, 38, 0.65)');
    g.addColorStop(1, 'rgba(218, 86, 38, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, (32 * (1 - cp) + 6) * pr, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Top-left cinema HUD stamp
  if (sc.title || sc.date_start) {
    const hudW = Math.round(W * 0.31);
    const hudH = Math.round(H * 0.13);
    ctx.save();
    ctx.fillStyle = 'rgba(14, 18, 24, 0.86)';
    ctx.fillRect(Math.round(W * 0.03), Math.round(H * 0.05), hudW, hudH);
    ctx.fillStyle = PAL.accent;
    ctx.fillRect(Math.round(W * 0.03), Math.round(H * 0.05), 6, hudH);
    ctx.fillStyle = PAL.surface;
    ctx.font = '700 ' + Math.round(H * 0.038) + 'px ' + SPEC.art_bible.font_head;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(sc.title || 'STRATEGIC THEATER', Math.round(W * 0.046), Math.round(H * 0.068));
    if (sc.date_start) {
      ctx.fillStyle = PAL.secondary;
      ctx.font = '700 ' + Math.round(H * 0.025) + 'px ' + SPEC.art_bible.font_body;
      const dateTxt = sc.date_end ? sc.date_start + '  ->  ' + sc.date_end : sc.date_start;
      ctx.fillText(dateTxt, Math.round(W * 0.046), Math.round(H * 0.125));
    }
    ctx.restore();
  }
}

function renderSplitPanel(sc, p) {
  ctx.fillStyle = PAL.bg;
  ctx.fillRect(0, 0, W, H);
  const slide = easeOutCubic(clamp(p / 0.32, 0, 1));
  const slant = Math.tan((sc.angle_deg * Math.PI) / 180) * H * 0.5;
  const splitX = lerp(W * 1.12, W * 0.5, slide);

  // Left art-directed plate (center interpolates smoothly from 0.50 -> 0.36 so [0, splitX] stays fully covered)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(splitX + slant, 0);
  ctx.lineTo(splitX - slant, H); ctx.lineTo(0, H);
  ctx.closePath();
  ctx.clip();
  const lIm = IMG_CACHE.get(sc.left.image);
  if (lIm) {
    const z = lerp(1.06, Math.max(1.16, sc.left.zoom_to), p);
    const cx = lerp(W * 0.5, W * 0.36, slide) + sc.left.pan_x * W * p;
    ctx.translate(cx, H * 0.5);
    ctx.scale(z, z);
    ctx.translate(-W * 0.5, -H * 0.5);
    drawCover(ctx, lIm, W, H);
  }
  ctx.restore();

  // Right art-directed plate
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(splitX + slant, 0); ctx.lineTo(W, 0);
  ctx.lineTo(W, H); ctx.lineTo(splitX - slant, H);
  ctx.closePath();
  ctx.clip();
  const rIm = IMG_CACHE.get(sc.right.image);
  if (rIm) {
    const z = lerp(1.06, Math.max(1.16, sc.right.zoom_to), p);
    const cx = lerp(W * 0.5, W * 0.64, slide) + sc.right.pan_x * W * p;
    ctx.translate(cx, H * 0.5);
    ctx.scale(z, z);
    ctx.translate(-W * 0.5, -H * 0.5);
    drawCover(ctx, rIm, W, H);
  }
  ctx.restore();

  // Crisp graphic-novel ink gutter border
  ctx.save();
  ctx.strokeStyle = PAL.surface;
  ctx.lineWidth = Math.max(10, Math.round(W * 0.008));
  ctx.beginPath(); ctx.moveTo(splitX + slant, -24); ctx.lineTo(splitX - slant, H + 24); ctx.stroke();
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.font = '700 ' + Math.round(H * 0.03) + 'px ' + SPEC.art_bible.font_body;
  const tagH = Math.round(H * 0.068);
  const tagW = Math.round(W * 0.22);
  if (sc.left.label) {
    ctx.fillStyle = 'rgba(14,16,20,0.88)';
    ctx.fillRect(Math.round(W * 0.025), Math.round(H * 0.05), tagW, tagH);
    ctx.fillStyle = PAL.surface;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(sc.left.label, Math.round(W * 0.038), Math.round(H * 0.05 + tagH * 0.5));
  }
  if (sc.right.label && slide > 0.3) {
    ctx.globalAlpha = clamp((slide - 0.3) / 0.7, 0, 1);
    ctx.fillStyle = 'rgba(14,16,20,0.88)';
    ctx.fillRect(W - Math.round(W * 0.025) - tagW, Math.round(H * 0.05), tagW, tagH);
    ctx.fillStyle = PAL.secondary;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(sc.right.label, W - Math.round(W * 0.038), Math.round(H * 0.05 + tagH * 0.5));
  }
  ctx.restore();
  drawParticles(ctx, sc.particles, p);
  drawCaptionBar(ctx, sc.caption, slide);
}

function renderArchivalDoc(sc, p) {
  const desk = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, W * 0.65);
  desk.addColorStop(0, '#2a241e');
  desk.addColorStop(1, '#0c0d10');
  ctx.fillStyle = desk;
  ctx.fillRect(0, 0, W, H);

  const driftScale = lerp(0.96, 1.08, easeInOutCubic(p));
  const rotRad = lerp(-0.042, -0.012, easeInOutCubic(p));
  const docW = Math.round(W * 0.62);
  const docH = Math.round(H * 0.74);

  ctx.save();
  ctx.translate(W * 0.5, H * 0.49);
  ctx.scale(driftScale, driftScale);
  ctx.rotate(rotRad);

  ctx.shadowColor = 'rgba(0,0,0,0.62)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = PAL.surface;
  ctx.fillRect(-docW * 0.5, -docH * 0.5, docW, docH);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(26,25,23,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-docW * 0.5, -docH * 0.5, docW, docH);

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

  ctx.fillStyle = PAL.ink;
  ctx.font = '700 ' + Math.round(docW * 0.036) + 'px ' + SPEC.art_bible.font_head;
  ctx.textAlign = 'left';
  ctx.fillText(sc.heading, -docW * 0.5 + padX, topY + Math.round(docH * 0.115), docW - padX * 2);

  const bodyY = topY + Math.round(docH * 0.25);
  const footerRuleY = docH * 0.5 - Math.round(docH * 0.155);
  const availH = Math.max(80, footerRuleY - bodyY - 14);
  const lineH = Math.min(Math.round(docH * 0.115), Math.floor(availH / Math.max(1, sc.lines.length)));
  const bodyPx = Math.min(Math.round(docW * 0.03), Math.max(12, Math.floor(lineH * 0.64)));
  const hlProg = easeOutCubic(clamp((p - 0.16) / 0.48, 0, 1));
  ctx.font = '500 ' + bodyPx + 'px ' + SPEC.art_bible.font_head;
  sc.lines.forEach((ln, idx) => {
    const ly = bodyY + idx * lineH;
    if (idx === sc.highlight_line && hlProg > 0.01) {
      const tw = Math.min(docW - padX * 2, ctx.measureText(ln).width + 16);
      ctx.fillStyle = 'rgba(232, 178, 66, 0.44)';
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
  if (SPEC.art_bible.vignette > 0) {
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.28, W * 0.5, H * 0.5, W * 0.68);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,' + SPEC.art_bible.vignette.toFixed(2) + ')');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }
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

  if (sc.transition === 'dip' && localP > 0.88) {
    const fade = clamp((localP - 0.88) / 0.12, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,' + fade.toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  applyFilmicFinish(clampedT);
};

const qT = Number(new URLSearchParams(location.search).get('t') || '0');
window.renderAt(Number.isFinite(qT) ? qT : 0);
</script>
</body>
</html>
`;
}

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(
      'Usage: node build_doc_scene.mjs <doc.json> <out.html>\n       node build_doc_scene.mjs --schema\n',
    );
    process.exit(0);
  }
  if (argv.includes('--schema')) {
    process.stdout.write(
      `${JSON.stringify(
        {
          size: '1920x822',
          fps: 30,
          title: 'Documentary Title',
          art_bible: {
            aspect: '2.33:1',
            style: 'locked visual medium, line weight, shading, and lighting description',
            palette: {
              bg: '#12151b',
              surface: '#eadfce',
              ink: '#181614',
              accent: '#c44b2b',
              secondary: '#d4a048',
            },
            grain: 0.03,
            vignette: 0.3,
            font_head: 'Georgia, serif',
            font_body: 'Helvetica Neue, Arial, sans-serif',
          },
          scenes: [
            {
              id: 'c1',
              kind: 'chapter_card',
              duration: 2.2,
              title: 'CHAPTER TITLE',
              subtitle: 'PLACE | YEAR',
            },
            {
              id: 'p1',
              kind: 'parallax',
              duration: 3.5,
              layers: [
                { z: 0.5, image: 'plates/scene1.png' },
                { z: 0.9, overlay: 'light_shafts' },
              ],
            },
            {
              id: 'm1',
              kind: 'tilted_map',
              duration: 3.5,
              map_image: 'plates/relief_map.jpg',
              title: 'REGION',
            },
            {
              id: 's1',
              kind: 'split_panel',
              duration: 3.2,
              left: { label: 'LEFT', image: 'plates/left.jpg' },
              right: { label: 'RIGHT', image: 'plates/right.jpg' },
            },
            {
              id: 'a1',
              kind: 'archival_doc',
              duration: 3.4,
              heading: 'DOCUMENT HEADING',
              lines: ['Verified quote line.'],
              highlight_line: 0,
              source: 'Source: Verified Archive',
            },
          ],
        },
        null,
        2,
      )}\n`,
    );
    process.exit(0);
  }
  if (argv.length !== 2) fail('expected <doc.json> and <out.html>');
  const specPath = resolve(argv[0]);
  const raw = JSON.parse(readFileSync(specPath, 'utf8'));
  const spec = validateSpec(raw, dirname(specPath));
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
