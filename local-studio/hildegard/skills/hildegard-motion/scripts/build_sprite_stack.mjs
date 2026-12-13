#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Build a self-contained, zero-CDN headless fake-3D voxel sprite-stacking HTML5 canvas scene
// from a compact JSON spec so small and frontier models alike produce crisp isometric / orbiting
// stacked-slice 3D renders via render_web.mjs (deterministic window.renderAt(t) + __hildegardCanvas).
//
//   node build_sprite_stack.mjs spec.json out.html

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
const OBJECTS = new Set(['lighthouse', 'car', 'cottage', 'spaceship', 'castle', 'robot', 'tree', 'island']);
const THEMES = new Set(['dusk', 'daylight', 'midnight', 'studio']);
const CAMERAS = new Set(['orbit', 'turntable']);

function fail(msg) {
  process.stderr.write(`build_sprite_stack.mjs: ${msg}\n`);
  process.exit(1);
}

function str(v, name, maxLen = 120, required = false) {
  if (v === undefined || v === null) {
    if (required) fail(`${name} is required`);
    return '';
  }
  if (typeof v !== 'string') fail(`${name} must be a string`);
  const s = v.trim();
  if (required && !s) fail(`${name} must be non-empty`);
  return s.slice(0, maxLen);
}

function num(v, name, lo, hi, fallback) {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${name} must be a finite number`);
  if (v < lo || v > hi) fail(`${name} must be between ${lo} and ${hi}`);
  return v;
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function validateSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('spec root must be a JSON object');
  const object = str(raw.object ?? 'lighthouse', 'object', 24);
  if (!OBJECTS.has(object)) fail(`object must be one of ${[...OBJECTS].join(', ')}`);
  const theme = str(raw.theme ?? 'dusk', 'theme', 24);
  if (!THEMES.has(theme)) fail(`theme must be one of ${[...THEMES].join(', ')}`);
  const camera = str(raw.camera ?? 'orbit', 'camera', 24);
  if (!CAMERAS.has(camera)) fail(`camera must be one of ${[...CAMERAS].join(', ')}`);
  const rawAccent = str(raw.accent ?? '#f59e0b', 'accent', 16);
  if (!HEX_RE.test(rawAccent)) fail('accent must be a 6-digit hex color');
  const accent = rawAccent.startsWith('#') ? rawAccent : `#${rawAccent}`;

  const title = str(raw.title ?? '', 'title', 64);
  const subtitle = str(raw.subtitle ?? '', 'subtitle', 96);
  const duration = num(raw.duration, 'duration', 1.5, 30, 6);
  const fps = Math.round(num(raw.fps, 'fps', 12, 60, 30));
  const width = Math.round(num(raw.width, 'width', 320, 1920, 1080));
  const height = Math.round(num(raw.height, 'height', 320, 1920, 1080));
  const layers = Math.round(num(raw.layers, 'layers', 12, 48, 32));
  const stackSpread = num(raw.stack_spread, 'stack_spread', 1.2, 8.0, 4.4);
  const turns = num(raw.turns, 'turns', 0.25, 4.0, 1.0);

  let customLayers = null;
  if (raw.custom_layers !== undefined) {
    if (!Array.isArray(raw.custom_layers) || raw.custom_layers.length < 4 || raw.custom_layers.length > 48) {
      fail('custom_layers must be an array of 4 to 48 2D string slices');
    }
    const palette = raw.palette && typeof raw.palette === 'object' ? raw.palette : {};
    const cleanPal = {};
    for (const [k, v] of Object.entries(palette)) {
      if (k.length === 1 && typeof v === 'string' && HEX_RE.test(v)) {
        cleanPal[k] = v.startsWith('#') ? v : `#${v}`;
      }
    }
    customLayers = {
      palette: cleanPal,
      slices: raw.custom_layers.map((slice, si) => {
        if (!Array.isArray(slice) || slice.length < 4 || slice.length > 48) {
          fail(`custom_layers[${si}] must have 4 to 48 string rows`);
        }
        return slice.map((row, ri) => {
          if (typeof row !== 'string' || row.length < 4 || row.length > 48) {
            fail(`custom_layers[${si}][${ri}] must be a string of length 4 to 48`);
          }
          return row;
        });
      }),
    };
  }

  return {
    object,
    theme,
    camera,
    accent,
    title,
    subtitle,
    duration,
    fps,
    width,
    height,
    layers,
    stackSpread,
    turns,
    customLayers,
  };
}

export function renderHtml(spec) {
  const safeCfg = JSON.stringify(spec).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(spec.title || spec.object)} | Voxel Sprite Stack</title>
<style>
:root { --bg: #0c101b; }
html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: var(--bg); }
canvas { display: block; width: 100vw; height: 100vh; }
</style>
</head>
<body>
<canvas id="stage" width="${spec.width}" height="${spec.height}"></canvas>
<script id="cfg" type="application/json">${safeCfg}</script>
<script>
(() => {
  const CFG = JSON.parse(document.getElementById('cfg').textContent);
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  window.__hildegardCanvas = canvas;

  const W = CFG.width;
  const H = CFG.height;
  const GRID = 48;
  const HALF = GRID / 2;

  const THEMES = {
    dusk: {
      top: '#0f1629',
      mid: '#1f2945',
      bot: '#382a3f',
      glow: 'rgba(245, 158, 11, 0.22)',
      plinth: 'rgba(8, 11, 20, 0.56)',
      grid: 'rgba(244, 240, 232, 0.09)',
      ink: '#f7f3eb',
      muted: 'rgba(247, 243, 235, 0.72)',
      stars: true,
    },
    daylight: {
      top: '#cfe2f2',
      mid: '#e7eff4',
      bot: '#f4efe2',
      glow: 'rgba(255, 255, 255, 0.55)',
      plinth: 'rgba(28, 42, 58, 0.22)',
      grid: 'rgba(28, 42, 58, 0.08)',
      ink: '#17202a',
      muted: 'rgba(23, 32, 42, 0.68)',
      stars: false,
    },
    midnight: {
      top: '#05070d',
      mid: '#0c1220',
      bot: '#141d30',
      glow: 'rgba(56, 189, 248, 0.22)',
      plinth: 'rgba(0, 0, 0, 0.68)',
      grid: 'rgba(148, 163, 184, 0.12)',
      ink: '#f1f5f9',
      muted: 'rgba(203, 213, 225, 0.72)',
      stars: true,
    },
    studio: {
      top: '#e7dfd0',
      mid: '#f2ece0',
      bot: '#ddd3bf',
      glow: 'rgba(217, 164, 65, 0.16)',
      plinth: 'rgba(30, 24, 18, 0.22)',
      grid: 'rgba(30, 24, 18, 0.09)',
      ink: '#1d1b18',
      muted: 'rgba(29, 27, 24, 0.68)',
      stars: false,
    },
  };
  const PAL = THEMES[CFG.theme] || THEMES.dusk;

  function shadeHex(hex, factor) {
    const v = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, Math.round(((v >> 16) & 255) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((v >> 8) & 255) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((v & 255) * factor)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function makeLayerCanvas(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  function px(lctx, x, y, w, h, color) {
    lctx.fillStyle = color;
    lctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function disk(lctx, cx, cy, r, color) {
    lctx.fillStyle = color;
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) lctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function ring(lctx, cx, cy, rOut, rIn, color) {
    lctx.fillStyle = color;
    const ro2 = rOut * rOut;
    const ri2 = rIn * rIn;
    for (let y = Math.floor(cy - rOut); y <= Math.ceil(cy + rOut); y++) {
      for (let x = Math.floor(cx - rOut); x <= Math.ceil(cx + rOut); x++) {
        const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d2 <= ro2 && d2 >= ri2) lctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Build crisp pixel-art slices bottom (z=0) to top (z=N-1)
  function buildSlices() {
    if (CFG.customLayers) {
      const slices = [];
      const total = CFG.customLayers.slices.length;
      for (let z = 0; z < total; z++) {
        const rows = CFG.customLayers.slices[z];
        const sz = Math.max(rows.length, rows[0].length);
        const c = makeLayerCanvas(sz);
        const lc = c.getContext('2d');
        const ao = 0.72 + (z / Math.max(1, total - 1)) * 0.34;
        for (let y = 0; y < rows.length; y++) {
          for (let x = 0; x < rows[y].length; x++) {
            const ch = rows[y][x];
            const col = CFG.customLayers.palette[ch];
            if (col) px(lc, x, y, 1, 1, shadeHex(col, ao));
          }
        }
        slices.push(c);
      }
      return slices;
    }

    const N = CFG.layers;
    const slices = [];
    const accent = CFG.accent;

    for (let z = 0; z < N; z++) {
      const c = makeLayerCanvas(GRID);
      const lc = c.getContext('2d');
      const u = z / Math.max(1, N - 1);
      // Subtle ambient occlusion: deeper slices darker, upper surfaces luminous
      const ao = 0.70 + u * 0.36;

      if (CFG.object === 'lighthouse') {
        if (u < 0.16) {
          // Coastal rock island base
          disk(lc, HALF, HALF, 16 - u * 24, shadeHex('#4b5563', ao));
          disk(lc, HALF - 3, HALF + 2, 11 - u * 16, shadeHex('#6b7280', ao));
          if (u < 0.06) ring(lc, HALF, HALF, 18, 16, shadeHex('#38bdf8', 0.85));
        } else if (u < 0.74) {
          // Tapered crimson & cream striped lighthouse shaft
          const t = (u - 0.16) / 0.58;
          const r = 8.4 - t * 3.1;
          const stripe = Math.floor(t * 5) % 2 === 0;
          disk(lc, HALF, HALF, r, shadeHex(stripe ? '#f3ece0' : '#c23b2b', ao));
          if (Math.abs(t - 0.42) < 0.06 || Math.abs(t - 0.78) < 0.06) {
            px(lc, HALF - 1, HALF + r - 1, 3, 2, '#1e293b');
          }
        } else if (u < 0.80) {
          // Iron gallery balcony
          disk(lc, HALF, HALF, 7.2, shadeHex('#1f2937', ao));
          ring(lc, HALF, HALF, 7.2, 5.8, shadeHex('#374151', ao * 1.1));
        } else if (u < 0.92) {
          // Glowing glass lantern housing
          disk(lc, HALF, HALF, 4.6, shadeHex(accent, 1.15));
          disk(lc, HALF, HALF, 2.8, '#fff7ed');
          for (let a = 0; a < 4; a++) {
            const ang = (a * Math.PI) / 2 + 0.4;
            px(lc, HALF + Math.cos(ang) * 4.2, HALF + Math.sin(ang) * 4.2, 1, 1, '#1f2937');
          }
        } else {
          // Pointed copper cupola cap
          const t = (u - 0.92) / 0.08;
          disk(lc, HALF, HALF, Math.max(0.8, 5.2 * (1 - t)), shadeHex('#b91c1c', ao * 1.05));
        }
      } else if (CFG.object === 'car') {
        // Retro rally coupe facing +X
        if (u < 0.22) {
          // 4 rubber tires + dark underbody
          px(lc, 12, 14, 7, 4, shadeHex('#18181b', ao));
          px(lc, 29, 14, 7, 4, shadeHex('#18181b', ao));
          px(lc, 12, 30, 7, 4, shadeHex('#18181b', ao));
          px(lc, 29, 30, 7, 4, shadeHex('#18181b', ao));
          if (u > 0.08) px(lc, 11, 17, 26, 14, shadeHex('#27272a', ao));
        } else if (u < 0.54) {
          // Lower sculpted rally chassis + racing stripe + lights
          px(lc, 9, 15, 30, 18, shadeHex(accent, ao));
          px(lc, 10, 22, 28, 4, shadeHex('#f8fafc', ao));
          // Headlights (+X front) & taillights (-X rear)
          if (u > 0.30 && u < 0.46) {
            px(lc, 38, 17, 2, 3, '#fef08a');
            px(lc, 38, 28, 2, 3, '#fef08a');
            px(lc, 8, 17, 2, 3, '#ef4444');
            px(lc, 8, 28, 2, 3, '#ef4444');
          }
        } else if (u < 0.84) {
          // Tinted glass cabin + rear wing
          const inset = Math.round((u - 0.54) * 10);
          px(lc, 14 + inset, 17 + Math.floor(inset * 0.4), 17 - inset * 1.5, 14 - Math.floor(inset * 0.8), shadeHex('#0f172a', ao * 1.1));
          px(lc, 16 + inset, 18 + Math.floor(inset * 0.4), 13 - inset * 1.5, 12 - Math.floor(inset * 0.8), shadeHex('#38bdf8', ao * 0.85));
          // Rear spoiler struts
          if (u < 0.72) {
            px(lc, 10, 17, 2, 2, shadeHex('#18181b', ao));
            px(lc, 10, 29, 2, 2, shadeHex('#18181b', ao));
          } else {
            px(lc, 9, 15, 4, 18, shadeHex('#18181b', ao * 1.15));
          }
        } else {
          // Roof panel + rally scoop
          px(lc, 17, 19, 11, 10, shadeHex(accent, ao * 1.05));
          px(lc, 20, 22, 5, 4, shadeHex('#f8fafc', ao));
        }
      } else if (CFG.object === 'cottage') {
        if (u < 0.14) {
          px(lc, 8, 10, 32, 28, shadeHex('#3f6212', ao));
          px(lc, 10, 12, 28, 24, shadeHex('#4d7c0f', ao));
          px(lc, 22, 34, 5, 6, shadeHex('#a8a29e', ao));
        } else if (u < 0.54) {
          px(lc, 13, 15, 22, 18, shadeHex('#efe5d1', ao));
          // Timber corner beams
          px(lc, 13, 15, 2, 2, '#5c3a21');
          px(lc, 33, 15, 2, 2, '#5c3a21');
          px(lc, 13, 31, 2, 2, '#5c3a21');
          px(lc, 33, 31, 2, 2, '#5c3a21');
          // Glowing windows + oak door
          if (u > 0.24 && u < 0.44) {
            px(lc, 16, 32, 4, 2, '#fbbf24');
            px(lc, 28, 32, 4, 2, '#fbbf24');
            px(lc, 12, 21, 2, 6, '#fbbf24');
          }
          if (u < 0.42) px(lc, 22, 32, 4, 2, '#78350f');
          // Stone chimney
          px(lc, 31, 17, 5, 5, shadeHex('#64748b', ao));
        } else {
          // Pitched terracotta roof
          const t = (u - 0.54) / 0.46;
          const spanY = Math.max(2, Math.round(22 * (1 - t)));
          const y0 = Math.round(HALF - spanY / 2);
          px(lc, 11, y0, 26, spanY, shadeHex('#b45309', ao * (0.95 + t * 0.2)));
          if (t < 0.72) px(lc, 31, 17, 5, 5, shadeHex('#64748b', ao));
          if (t > 0.74) disk(lc, 33 + Math.sin(t * 8) * 1.5, 19, 2.2, 'rgba(241,245,249,0.75)');
        }
      } else if (CFG.object === 'spaceship') {
        const mid = Math.abs(u - 0.48);
        if (u > 0.14 && u < 0.82) {
          // Delta fuselage + swept wings
          const wingHalf = Math.max(4, Math.round(19 - mid * 44));
          for (let x = 10; x <= 38; x++) {
            const prog = (x - 10) / 28;
            const halfW = Math.max(2, Math.round(wingHalf * (1 - prog * 0.86)));
            px(lc, x, HALF - halfW, 1, halfW * 2, shadeHex(prog > 0.75 ? accent : '#e2e8f0', ao));
          }
          // Twin engine pods + plasma exhaust
          if (u > 0.28 && u < 0.66) {
            px(lc, 10, HALF - 8, 9, 4, shadeHex('#334155', ao));
            px(lc, 10, HALF + 4, 9, 4, shadeHex('#334155', ao));
            px(lc, 7, HALF - 7, 3, 2, '#38bdf8');
            px(lc, 7, HALF + 5, 3, 2, '#38bdf8');
          }
        }
        if (u >= 0.54 && u < 0.82) {
          // Cockpit canopy
          const r = 4.2 * (1 - (u - 0.54) / 0.35);
          disk(lc, 26, HALF, Math.max(1, r), shadeHex('#0ea5e9', 1.1));
        }
        if (u >= 0.62) {
          // Dorsal vertical stabilizer
          px(lc, 11, HALF - 1, Math.max(3, Math.round(12 * (1 - (u - 0.62) / 0.45))), 2, shadeHex(accent, ao));
        }
      } else if (CFG.object === 'castle') {
        if (u < 0.14) {
          px(lc, 8, 8, 32, 32, shadeHex('#4d7c0f', ao));
        } else if (u < 0.68) {
          // Curtain walls
          px(lc, 12, 12, 24, 24, shadeHex('#94a3b8', ao));
          px(lc, 16, 16, 16, 16, shadeHex('#64748b', ao));
          // Corner towers
          for (const [tx, ty] of [[12, 12], [36, 12], [12, 36], [36, 36]]) {
            disk(lc, tx, ty, 5.2, shadeHex('#cbd5e1', ao));
          }
          if (u < 0.36) px(lc, 21, 33, 6, 4, '#5c3a21');
        } else if (u < 0.84) {
          // Inner keep + corner roofs
          px(lc, 17, 17, 14, 14, shadeHex('#e2e8f0', ao));
          const rt = (u - 0.68) / 0.16;
          for (const [tx, ty] of [[12, 12], [36, 12], [12, 36], [36, 36]]) {
            disk(lc, tx, ty, Math.max(1, 5.2 * (1 - rt)), shadeHex(accent, ao));
          }
        } else {
          // Central spire + banner
          const rt = (u - 0.84) / 0.16;
          disk(lc, HALF, HALF, Math.max(1, 6.2 * (1 - rt)), shadeHex(accent, ao * 1.08));
        }
      } else if (CFG.object === 'robot') {
        if (u < 0.14) {
          px(lc, 14, 18, 7, 12, shadeHex('#334155', ao));
          px(lc, 27, 18, 7, 12, shadeHex('#334155', ao));
        } else if (u < 0.42) {
          px(lc, 15, 20, 6, 8, shadeHex('#64748b', ao));
          px(lc, 27, 20, 6, 8, shadeHex('#64748b', ao));
        } else if (u < 0.74) {
          // Armored chassis + glowing chest core + shoulder pods
          px(lc, 14, 17, 20, 14, shadeHex('#cbd5e1', ao));
          px(lc, 8, 19, 6, 10, shadeHex(accent, ao));
          px(lc, 34, 19, 6, 10, shadeHex(accent, ao));
          if (u > 0.52 && u < 0.66) px(lc, 21, 30, 6, 2, '#38bdf8');
        } else {
          // Head unit + glowing visor
          px(lc, 17, 18, 14, 12, shadeHex('#e2e8f0', ao));
          if (u > 0.80 && u < 0.92) px(lc, 19, 29, 10, 2, accent);
        }
      } else if (CFG.object === 'tree') {
        if (u < 0.18) {
          disk(lc, HALF, HALF, 14 - u * 16, shadeHex('#78716c', ao));
          disk(lc, HALF, HALF, 12 - u * 16, shadeHex('#65a30d', ao));
        } else if (u < 0.46) {
          const bend = Math.sin(u * 8) * 2;
          disk(lc, HALF + bend, HALF, 3.6 - u * 2, shadeHex('#78350f', ao));
          if (u < 0.30) px(lc, HALF + 6, HALF + 4, 3, 3, shadeHex(accent, 1.1));
        } else {
          // Tiered voxel bonsai canopy clusters
          const t = (u - 0.46) / 0.54;
          const r1 = Math.max(2, 13 * Math.sin(t * Math.PI));
          disk(lc, HALF - 3, HALF - 2, r1, shadeHex('#15803d', ao));
          disk(lc, HALF + 5, HALF + 3, r1 * 0.78, shadeHex('#16a34a', ao * 1.06));
          if (t > 0.45) disk(lc, HALF, HALF - 4, r1 * 0.65, shadeHex('#4ade80', ao));
        }
      } else {
        // Floating sky island + torii shrine
        if (u < 0.44) {
          const r = 3 + (u / 0.44) * 14;
          disk(lc, HALF, HALF, r, shadeHex('#57534e', ao));
          disk(lc, HALF + 3, HALF - 2, r * 0.72, shadeHex('#78716c', ao));
        } else if (u < 0.56) {
          disk(lc, HALF, HALF, 16.5, shadeHex('#4d7c0f', ao));
          disk(lc, HALF - 2, HALF + 2, 12.5, shadeHex('#65a30d', ao));
          px(lc, HALF + 8, HALF - 2, 4, 4, '#38bdf8');
        } else if (u < 0.86) {
          // Shrine pillars + tiny bonsai
          px(lc, HALF - 6, HALF - 2, 2, 2, shadeHex(accent, ao));
          px(lc, HALF + 4, HALF - 2, 2, 2, shadeHex(accent, ao));
          const f = Math.sin(((u - 0.56) / 0.30) * Math.PI);
          disk(lc, HALF - 8, HALF + 7, 1.5 + f * 4.5, shadeHex('#15803d', ao));
        } else {
          // Swept shrine lintel
          px(lc, HALF - 9, HALF - 3, 18, 4, shadeHex(accent, ao * 1.1));
        }
      }

      slices.push(c);
    }
    return slices;
  }

  const slices = buildSlices();

  // Deterministic starfield for dark themes
  const stars = [];
  let seed = 424242;
  for (let i = 0; i < 64; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const sx = (seed / 4294967296) * W;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const sy = (seed / 4294967296) * H * 0.72;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const sr = 1 + (seed / 4294967296) * 1.8;
    stars.push([sx, sy, sr]);
  }

  function renderAt(tSec) {
    const p = Math.max(0, Math.min(1, tSec / Math.max(0.1, CFG.duration)));

    // 1. Atmospheric gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, PAL.top);
    bg.addColorStop(0.58, PAL.mid);
    bg.addColorStop(1, PAL.bot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    if (PAL.stars) {
      for (const [sx, sy, sr] of stars) {
        const tw = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * 2.4 + sx * 0.05));
        ctx.fillStyle = 'rgba(248, 250, 252,' + tw.toFixed(3) + ')';
        ctx.fillRect(sx, sy, sr, sr);
      }
    }

    const cx = W * 0.5;
    const cy = H * 0.69;

    // 2. Radial accent halo behind object
    const halo = ctx.createRadialGradient(cx, cy - H * 0.08, 12, cx, cy - H * 0.08, Math.min(W, H) * 0.44);
    halo.addColorStop(0, PAL.glow);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    // 3. Camera angle + subtle bob
    let angle;
    let bob = 0;
    if (CFG.camera === 'turntable') {
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      angle = -0.65 + ease * Math.PI * 2 * CFG.turns;
      bob = Math.sin(p * Math.PI * 4) * 6;
    } else {
      angle = -0.55 + p * Math.PI * 2 * CFG.turns;
      bob = Math.sin(p * Math.PI * 2) * 5;
    }

    const minDim = Math.min(W, H);
    const scale = (minDim * 0.48) / slices[0].width;
    const squashY = 0.54;
    const stepY = CFG.stackSpread * (minDim / 640);

    // 4. Isometric floor turntable ring + soft cast shadow
    ctx.save();
    ctx.translate(cx, cy + stepY * 3);
    ctx.scale(1, squashY);
    ctx.beginPath();
    ctx.arc(0, 0, minDim * 0.27, 0, Math.PI * 2);
    ctx.strokeStyle = PAL.grid;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, minDim * 0.20, 0, Math.PI * 2);
    ctx.fillStyle = PAL.plinth;
    ctx.fill();
    ctx.restore();

    // 5. Fake-3D sprite stack pass (bottom to top, crisp nearest-neighbor voxels)
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const halfDraw = (slices[0].width * scale) / 2;
    for (let z = 0; z < slices.length; z++) {
      const y = cy + bob - z * stepY;
      ctx.save();
      ctx.translate(cx, y);
      ctx.scale(1, squashY);
      ctx.rotate(angle);
      ctx.drawImage(slices[z], -halfDraw, -halfDraw, halfDraw * 2, halfDraw * 2);
      ctx.restore();
    }
    ctx.restore();

    // 6. Optional Lighthouse rotating volumetric beam
    if (!CFG.customLayers && CFG.object === 'lighthouse') {
      const topY = cy + bob - (slices.length - 4) * stepY;
      ctx.save();
      ctx.translate(cx, topY);
      const beamAng = angle + 0.35;
      const bx = Math.cos(beamAng) * minDim * 0.42;
      const by = Math.sin(beamAng) * minDim * 0.22;
      const g = ctx.createLinearGradient(0, 0, bx, by);
      g.addColorStop(0, 'rgba(255, 247, 214, 0.55)');
      g.addColorStop(1, 'rgba(255, 247, 214, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(bx - by * 0.24, by + bx * 0.24);
      ctx.lineTo(bx + by * 0.24, by - bx * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 7. Editorial title & spec footer (stays inside 6% safe margin)
    if (CFG.title || CFG.subtitle) {
      const padX = Math.round(W * 0.06);
      const padY = Math.round(H * 0.065);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      if (CFG.title) {
        ctx.fillStyle = PAL.ink;
        ctx.font = '700 ' + Math.round(minDim * 0.048) + 'px system-ui, -apple-system, sans-serif';
        ctx.fillText(CFG.title, padX, padY);
      }
      if (CFG.subtitle) {
        ctx.fillStyle = PAL.muted;
        ctx.font = '600 ' + Math.round(minDim * 0.018) + 'px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(CFG.subtitle, padX, padY + Math.round(minDim * 0.058));
      }
    }
  }

  window.renderAt = renderAt;
  renderAt(0);
})();
</script>
</body>
</html>
`;
}

if (
  process.argv[1] &&
  realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]))
) {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args.includes('--help') || args.includes('-h')) {
    process.stderr.write('usage: node build_sprite_stack.mjs spec.json out.html\n');
    process.exit(args.includes('--help') || args.includes('-h') ? 0 : 2);
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(args[0], 'utf8'));
  } catch (err) {
    fail(`could not read spec JSON: ${err.message}`);
  }
  const spec = validateSpec(raw);
  const outPath = resolve(args[1]);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, renderHtml(spec), 'utf8');
  process.stdout.write(
    `${JSON.stringify({
      ok: true,
      output: outPath,
      object: spec.object,
      theme: spec.theme,
      layers: spec.customLayers ? spec.customLayers.slices.length : spec.layers,
      seconds: spec.duration,
    })}\n`,
  );
}
