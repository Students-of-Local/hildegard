#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Build a self-contained, zero-CDN kinetic product launch reel (prompt-box typing opener with
// cursor click, staccato full-bleed color-flip beats with glossy procedural 3D emblems,
// 3D-fanned frosted notification stack, luminous ribbon-thread constellation reveal, and closing
// prompt card) from a compact JSON spec for deterministic 60fps rendering via render_web.mjs.
//
//   node build_launch_reel.mjs spec.json out.html

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
const KINDS = new Set(['prompt', 'flip', 'stack', 'thread', 'card']);
const PALETTES = new Set(['obsidian', 'cobalt', 'crimson', 'studio', 'emerald', 'amber']);
const EMBLEMS = new Set(['starburst', 'knot', 'prism', 'rings', 'cube', 'ribbon']);

function fail(msg) {
  process.stderr.write(`build_launch_reel.mjs: ${msg}\n`);
  process.exit(1);
}

function str(v, name, maxLen = 140, required = false) {
  if (v === undefined || v === null) {
    if (required) fail(`${name} is required`);
    return '';
  }
  if (typeof v === 'number' && Number.isFinite(v)) v = String(v);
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

function hex(v, name, fallback) {
  if (v === undefined || v === null) return fallback;
  const s = str(v, name, 16, true);
  if (!HEX_RE.test(s)) fail(`${name} must be a 6-digit hex color`);
  return s.startsWith('#') ? s : `#${s}`;
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function validateSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('spec root must be a JSON object');
  if (raw.beats === undefined && raw.spec && typeof raw.spec === 'object' && !Array.isArray(raw.spec)) {
    raw = raw.spec;
  }
  const title = str(raw.title ?? raw.project ?? 'Product Launch', 'title', 80, true);
  const width = Math.round(num(raw.width, 'width', 480, 3840, 1920));
  const height = Math.round(num(raw.height, 'height', 480, 2160, 1080));
  const fps = Math.round(num(raw.fps, 'fps', 24, 60, 30));
  const accent = hex(raw.accent ?? raw.accent_color, 'accent', '#3b82f6');

  if (!Array.isArray(raw.beats) || raw.beats.length < 1 || raw.beats.length > 16) {
    fail('beats must be an array of 1 to 16 beat objects');
  }

  let total = 0;
  const beats = raw.beats.map((b, i) => {
    if (!b || typeof b !== 'object' || Array.isArray(b)) fail(`beats[${i}] must be an object`);
    const kind = str(b.kind ?? 'flip', `beats[${i}].kind`, 16);
    if (!KINDS.has(kind)) fail(`beats[${i}].kind must be one of ${[...KINDS].join(', ')}`);
    const duration = num(b.duration, `beats[${i}].duration`, 0.5, 12.0, 2.0);
    const palette = str(b.palette ?? 'obsidian', `beats[${i}].palette`, 16);
    if (!PALETTES.has(palette)) fail(`beats[${i}].palette must be one of ${[...PALETTES].join(', ')}`);
    const emblem = str(b.emblem ?? 'starburst', `beats[${i}].emblem`, 16);
    if (!EMBLEMS.has(emblem)) fail(`beats[${i}].emblem must be one of ${[...EMBLEMS].join(', ')}`);
    const bAccent = hex(b.accent, `beats[${i}].accent`, accent);

    const headline = str(b.headline ?? b.text ?? '', `beats[${i}].headline`, 120);
    const subline = str(b.subline ?? b.badge ?? '', `beats[${i}].subline`, 120);

    const items = [];
    if (b.items !== undefined) {
      if (!Array.isArray(b.items) || b.items.length > 8) {
        fail(`beats[${i}].items must be an array of at most 8 entries`);
      }
      for (let j = 0; j < b.items.length; j++) {
        const it = b.items[j];
        if (typeof it === 'string') {
          if (it.trim()) items.push({ title: it.trim().slice(0, 48), body: '', badge: '', accent: bAccent });
          continue;
        }
        if (!it || typeof it !== 'object') fail(`beats[${i}].items[${j}] must be an object or string`);
        const itTitle = str(it.title ?? '', `beats[${i}].items[${j}].title`, 48);
        if (!itTitle) continue;
        const rawItAccent =
          typeof it.accent === 'string' && HEX_RE.test(it.accent.trim()) ? it.accent : bAccent;
        items.push({
          title: itTitle,
          body: str(it.body ?? '', `beats[${i}].items[${j}].body`, 72),
          badge: str(it.badge ?? 'now', `beats[${i}].items[${j}].badge`, 16),
          accent: hex(rawItAccent, `beats[${i}].items[${j}].accent`, bAccent),
        });
      }
    }

    const start = total;
    total += duration;
    return {
      kind,
      duration,
      start,
      end: total,
      palette,
      emblem,
      accent: bAccent,
      headline,
      subline,
      items,
    };
  });

  return { title, width, height, fps, accent, duration: Number(total.toFixed(4)), beats };
}

export function renderHtml(spec) {
  const safeCfg = JSON.stringify(spec).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(spec.title)} | Launch Reel</title>
<style>
:root { --bg: #05070c; }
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

  const PALS = {
    obsidian: { bg0: '#07090f', bg1: '#141925', ink: '#f8fafc', muted: '#94a3b8', surface: '#121621', border: 'rgba(255,255,255,0.14)' },
    cobalt:   { bg0: '#0b22a8', bg1: '#1d4ed8', ink: '#ffffff', muted: '#dbeafe', surface: '#172554', border: 'rgba(255,255,255,0.22)' },
    crimson:  { bg0: '#1c0907', bg1: '#3b120a', ink: '#fff7ed', muted: '#fed7aa', surface: '#280e0a', border: 'rgba(255,237,213,0.18)' },
    studio:   { bg0: '#eef1f6', bg1: '#ffffff', ink: '#0b0e14', muted: '#475569', surface: '#ffffff', border: 'rgba(15,23,42,0.14)' },
    emerald:  { bg0: '#041c17', bg1: '#0a3a2f', ink: '#ecfdf5', muted: '#a7f3d0', surface: '#072a22', border: 'rgba(167,243,208,0.18)' },
    amber:    { bg0: '#1a1207', bg1: '#33220a', ink: '#fffbeb', muted: '#fde68a', surface: '#261a08', border: 'rgba(253,230,138,0.18)' },
  };

  function hexRgba(hex, a) {
    const v = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')';
  }

  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function easeOutCubic(x) { const t = clamp01(x); return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(x) {
    const t = clamp01(x);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Glossy procedural 3D metallic/glass emblem renderer
  function drawEmblem(kind, cx, cy, R, angle, accent, isLightBg) {
    ctx.save();
    ctx.translate(cx, cy);

    // Volumetric rim glow behind emblem
    const halo = ctx.createRadialGradient(0, 0, R * 0.12, 0, 0, R * 1.45);
    halo.addColorStop(0, hexRgba(accent, isLightBg ? 0.22 : 0.42));
    halo.addColorStop(1, hexRgba(accent, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.45, 0, Math.PI * 2);
    ctx.fill();

    if (kind === 'starburst') {
      // Sculpted 3D extruded starburst rays with bevel lighting
      const rays = 10;
      for (let depth = 10; depth >= 0; depth--) {
        const dz = depth * 1.6;
        const bright = 0.45 + (1 - depth / 10) * 0.72;
        ctx.save();
        ctx.translate(dz * 0.5, dz * 0.65);
        ctx.rotate(angle * 0.8);
        for (let k = 0; k < rays; k++) {
          const a = (k / rays) * Math.PI * 2;
          const len = R * (k % 2 === 0 ? 0.94 : 0.72);
          ctx.save();
          ctx.rotate(a);
          ctx.beginPath();
          ctx.roundRect(0, -R * 0.085, len, R * 0.17, R * 0.085);
          ctx.fillStyle = depth === 0 ? '#fff5eb' : hexRgba(accent, Math.min(1, bright));
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = depth === 0 ? '#fff7ed' : hexRgba(accent, Math.min(1, bright));
        ctx.fill();
        ctx.restore();
      }
      // Specular highlight crescent
      ctx.beginPath();
      ctx.arc(-R * 0.06, -R * 0.06, R * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
    } else if (kind === 'knot') {
      // Interlocking metallic chrome torus-knot loops
      const loops = 6;
      for (let layer = 0; layer < 2; layer++) {
        for (let k = 0; k < loops; k++) {
          const a = angle + (k / loops) * Math.PI * 2;
          const ox = Math.cos(a) * R * 0.34;
          const oy = Math.sin(a) * R * 0.34;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(a + 0.55);
          ctx.beginPath();
          ctx.ellipse(0, 0, R * 0.46, R * 0.24, 0, 0, Math.PI * 2);
          ctx.lineWidth = layer === 0 ? R * 0.16 : R * 0.06;
          ctx.strokeStyle = layer === 0 ? hexRgba(accent, 0.88) : 'rgba(255,255,255,0.82)';
          ctx.stroke();
          ctx.restore();
        }
      }
    } else if (kind === 'prism') {
      // Chrome beveled liquid-metal crystal shard
      const w = R * 0.62;
      const h = R * 1.05;
      const tilt = Math.sin(angle) * 0.28;
      ctx.rotate(tilt);
      const g = ctx.createLinearGradient(-w, -h, w, h);
      g.addColorStop(0, '#090d16');
      g.addColorStop(0.35, '#e2e8f0');
      g.addColorStop(0.55, '#1e293b');
      g.addColorStop(0.8, accent);
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.quadraticCurveTo(w * 0.95, -h * 0.15, w * 0.48, h * 0.68);
      ctx.lineTo(0, h);
      ctx.quadraticCurveTo(-w * 0.92, h * 0.18, -w * 0.42, -h * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Inner glossy facet
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.72);
      ctx.lineTo(w * 0.28, 0);
      ctx.lineTo(0, h * 0.68);
      ctx.lineTo(-w * 0.22, -h * 0.08);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fill();
    } else if (kind === 'rings') {
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate(angle * (i % 2 === 0 ? 1 : -1) + i * 0.7);
        ctx.beginPath();
        ctx.ellipse(0, 0, R * (0.95 - i * 0.14), R * (0.38 + i * 0.08), 0, 0, Math.PI * 2);
        ctx.lineWidth = R * 0.08;
        ctx.strokeStyle = i % 2 === 0 ? accent : 'rgba(255,255,255,0.78)';
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else if (kind === 'cube') {
      // Wireframe + specular faceted rotating 3D cube
      const pts = [
        [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
        [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],
      ];
      const ca = Math.cos(angle), sa = Math.sin(angle);
      const cb = Math.cos(0.55), sb = Math.sin(0.55);
      const proj = pts.map(([x, y, z]) => {
        const x1 = x * ca - z * sa;
        const z1 = x * sa + z * ca;
        const y2 = y * cb - z1 * sb;
        const z2 = y * sb + z1 * cb;
        const s = (R * 0.68) / (1 + z2 * 0.18);
        return [x1 * s, y2 * s, z2];
      });
      const faces = [[0,1,2,3],[4,5,6,7],[0,1,5,4],[2,3,7,6],[1,2,6,5],[0,3,7,4]];
      faces
        .map((f) => ({ f, z: f.reduce((a, idx) => a + proj[idx][2], 0) / 4 }))
        .sort((a, b) => b.z - a.z)
        .forEach(({ f, z }) => {
          ctx.beginPath();
          f.forEach((idx, k) => (k === 0 ? ctx.moveTo(proj[idx][0], proj[idx][1]) : ctx.lineTo(proj[idx][0], proj[idx][1])));
          ctx.closePath();
          ctx.fillStyle = hexRgba(accent, 0.25 + clamp01((z + 1.5) / 3) * 0.55);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.72)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        });
    } else {
      // Swept glowing infinity ribbon
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = (i / 120) * Math.PI * 2;
        const x = Math.sin(u + angle) * R * 0.88;
        const y = Math.sin(u * 2 + angle) * R * 0.42;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.lineWidth = R * 0.15;
      ctx.strokeStyle = accent;
      ctx.stroke();
      ctx.lineWidth = R * 0.04;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBackground(pal, accent) {
    const g = ctx.createRadialGradient(W * 0.68, H * 0.42, W * 0.04, W * 0.5, H * 0.5, W * 0.85);
    g.addColorStop(0, pal.bg1);
    g.addColorStop(1, pal.bg0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.65, H * 0.5, 10, W * 0.65, H * 0.5, W * 0.46);
    glow.addColorStop(0, hexRgba(accent, pal === PALS.studio ? 0.12 : 0.24));
    glow.addColorStop(1, hexRgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  function renderPromptBeat(beat, localT) {
    const pal = PALS[beat.palette] || PALS.obsidian;
    drawBackground(pal, beat.accent);

    const p = clamp01(localT / beat.duration);
    const enter = 0.76 + 0.24 * easeOutCubic(localT / 0.26);
    const boxW = W * 0.68;
    const boxH = H * 0.24;
    const bx = (W - boxW) / 2;
    const by = (H - boxH) / 2 + (1 - enter) * 24;

    // Outer ambient glow + dark frosted prompt composer bar
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.shadowColor = hexRgba(beat.accent, 0.28);
    ctx.shadowBlur = 42;
    roundRect(bx, by, boxW, boxH, 32);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Typewriter prompt text
    const fullText = beat.headline || 'Ship it in one thread';
    const typeP = clamp01((p - 0.08) / 0.54);
    const shown = fullText.slice(0, Math.round(fullText.length * typeP));
    const fontSize = Math.round(H * 0.044);
    ctx.font = '500 ' + fontSize + 'px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const tx = bx + 48;
    const ty = by + boxH * 0.36;
    ctx.fillText(shown, tx, ty);

    // Blinking cursor bar
    const tw = ctx.measureText(shown).width;
    if (Math.floor(localT * 4) % 2 === 0 || typeP < 1) {
      ctx.fillStyle = beat.accent;
      ctx.fillRect(tx + tw + 4, ty - fontSize * 0.55, 4, fontSize * 1.1);
    }

    // Bottom composer toolbar: model pill + circular send button
    const badgeText = beat.subline || 'Local Model Ready';
    ctx.font = '600 ' + Math.round(H * 0.020) + 'px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'right';
    ctx.fillText(badgeText, bx + boxW - 126, by + boxH * 0.74);

    const btnR = Math.round(boxH * 0.18);
    const btnX = bx + boxW - 62;
    const btnY = by + boxH * 0.74;
    const clickP = clamp01((p - 0.76) / 0.12);
    const btnScale = 1 - Math.sin(clickP * Math.PI) * 0.14;

    if (p > 0.76) {
      const rp = clamp01((p - 0.76) / 0.22);
      ctx.beginPath();
      ctx.arc(btnX, btnY, btnR * (1 + rp * 1.4), 0, Math.PI * 2);
      ctx.strokeStyle = hexRgba(beat.accent, (1 - rp) * 0.75);
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(btnX, btnY);
    ctx.scale(btnScale, btnScale);
    ctx.beginPath();
    ctx.arc(0, 0, btnR, 0, Math.PI * 2);
    ctx.fillStyle = beat.accent;
    ctx.fill();
    // Crisp up-arrow glyph
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, btnR * 0.34);
    ctx.lineTo(0, -btnR * 0.34);
    ctx.moveTo(-btnR * 0.28, -btnR * 0.06);
    ctx.lineTo(0, -btnR * 0.34);
    ctx.lineTo(btnR * 0.28, -btnR * 0.06);
    ctx.stroke();
    ctx.restore();

    // Animated pointer gliding in to click send
    if (p > 0.48) {
      const moveP = easeOutCubic((p - 0.48) / 0.28);
      const curX = btnX + (1 - moveP) * 140;
      const curY = btnY + (1 - moveP) * 120;
      ctx.save();
      ctx.translate(curX, curY);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 34);
      ctx.lineTo(9, 26);
      ctx.lineTo(16, 39);
      ctx.lineTo(22, 36);
      ctx.lineTo(15, 23);
      ctx.lineTo(26, 23);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function renderFlipBeat(beat, localT) {
    const pal = PALS[beat.palette] || PALS.cobalt;
    drawBackground(pal, beat.accent);

    const enter = easeOutBack(localT / 0.38);
    const words = (beat.headline || 'Only Local').split(/\\s+/);
    const lines = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;

    // Tight-tracked bold display headline on the left with baseline clip reveal
    const fontSize = Math.round(H * (lines.length > 2 ? 0.11 : 0.145));
    const lineH = fontSize * 1.02;
    const startY = H * 0.5 - ((lines.length - 1) * lineH) / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + fontSize + 'px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = pal.ink;

    lines.forEach((line, idx) => {
      const lp = easeOutCubic((localT - idx * 0.08) / 0.32);
      const y = startY + idx * lineH;
      ctx.save();
      ctx.beginPath();
      ctx.rect(W * 0.07, y - lineH * 0.56, W * 0.54, lineH * 1.12);
      ctx.clip();
      ctx.fillText(line, W * 0.08, y + (1 - lp) * lineH * 0.9);
      ctx.restore();
    });

    if (beat.subline) {
      ctx.font = '600 ' + Math.round(H * 0.025) + 'px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = pal.muted;
      ctx.fillText(beat.subline.toUpperCase(), W * 0.082, startY + lines.length * lineH * 0.72 + 16);
    }

    // Spinning glossy 3D procedural emblem on the right
    const radius = Math.min(W, H) * 0.26 * Math.min(1.06, enter);
    drawEmblem(beat.emblem, W * 0.73, H * 0.5, radius, localT * 1.35, beat.accent, beat.palette === 'studio');
  }

  function renderStackBeat(beat, localT) {
    const pal = PALS[beat.palette] || PALS.obsidian;
    drawBackground(pal, beat.accent);

    const cards = beat.items.length
      ? beat.items
      : [
          { title: 'Review Gate', body: 'All checks passed cleanly', badge: 'now', accent: '#3b82f6' },
          { title: 'Render Engine', body: '60 fps frames locked', badge: '1m', accent: '#f97316' },
          { title: 'Local Audio', body: '-14.0 LUFS mastered', badge: '2m', accent: '#10b981' },
        ];

    const cardW = W * 0.44;
    const cardH = H * 0.14;
    const baseCx = W * 0.5;
    const baseCy = H * 0.5;

    cards.forEach((item, idx) => {
      const rel = idx - (cards.length - 1) / 2;
      const enter = easeOutBack((localT - idx * 0.11) / 0.42);
      const drift = Math.sin(localT * 1.5 + idx) * 6;
      const x = baseCx - cardW / 2 + rel * W * 0.045;
      const y = baseCy - cardH / 2 + rel * (cardH * 0.86) + (1 - enter) * 90 + drift;
      const rot = rel * 0.045;
      const isHero = idx === Math.floor(cards.length / 2);

      ctx.save();
      ctx.globalAlpha = clamp01(enter * (isHero ? 1 : 0.78));
      ctx.translate(x + cardW / 2, y + cardH / 2);
      ctx.rotate(rot);
      ctx.scale(isHero ? 1.05 : 0.94, isHero ? 1.05 : 0.94);

      const isLight = beat.palette === 'studio';
      ctx.shadowColor = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = isHero ? 40 : 18;
      roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
      ctx.fillStyle = isLight ? (isHero ? '#ffffff' : '#f1f5f9') : (isHero ? '#1e2536' : '#121722');
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isHero ? hexRgba(item.accent, 0.75) : pal.border;
      ctx.lineWidth = isHero ? 2.5 : 1.5;
      ctx.stroke();

      // Glowing icon badge
      const iconX = -cardW / 2 + 52;
      ctx.beginPath();
      ctx.arc(iconX, 0, cardH * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = hexRgba(item.accent, 0.22);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(iconX, 0, cardH * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = item.accent;
      ctx.fill();

      // Card text
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.ink;
      ctx.font = '700 ' + Math.round(H * 0.030) + 'px system-ui, -apple-system, sans-serif';
      ctx.fillText(item.title, -cardW / 2 + 104, -cardH * 0.14);

      if (item.body) {
        ctx.fillStyle = pal.muted;
        ctx.font = '500 ' + Math.round(H * 0.023) + 'px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.body, -cardW / 2 + 104, cardH * 0.18);
      }

      if (item.badge) {
        ctx.textAlign = 'right';
        ctx.fillStyle = pal.muted;
        ctx.font = '600 ' + Math.round(H * 0.019) + 'px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(item.badge, cardW / 2 - 28, -cardH * 0.16);
      }
      ctx.restore();
    });

    if (beat.headline) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = pal.muted;
      ctx.font = '600 ' + Math.round(H * 0.026) + 'px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(beat.headline.toUpperCase(), W * 0.5, H * 0.92);
    }
  }

  function renderThreadBeat(beat, localT) {
    const pal = PALS[beat.palette] || PALS.obsidian;
    drawBackground(pal, beat.accent);

    const p = clamp01(localT / beat.duration);
    const waveReveal = easeOutCubic(localT / 0.55);

    // Sweeping luminous sine-ribbon thread across screen
    ctx.save();
    ctx.beginPath();
    const maxX = W * waveReveal;
    for (let x = 0; x <= maxX; x += 12) {
      const u = x / W;
      const y = H * 0.38 + Math.sin(u * Math.PI * 3.2 - localT * 2.2) * H * 0.10;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = hexRgba(beat.accent, 0.35);
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = beat.accent;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 5 floating glossy emblems riding the glowing thread
    const emblems = ['starburst', 'knot', 'prism', 'rings', 'cube'];
    const colors = ['#f97316', '#3b82f6', '#e2e8f0', '#06b6d4', '#a855f7'];
    for (let i = 0; i < emblems.length; i++) {
      const u = 0.14 + (i / (emblems.length - 1)) * 0.72;
      const ex = u * W;
      const ey = H * 0.38 + Math.sin(u * Math.PI * 3.2 - localT * 2.2) * H * 0.10;
      const ep = easeOutBack((localT - i * 0.07) / 0.35);
      if (ep > 0.01) {
        drawEmblem(emblems[i], ex, ey, Math.min(W, H) * 0.075 * ep, localT * 1.5 + i, colors[i], false);
      }
    }

    // Crisp headline below the thread constellation
    const tp = easeOutCubic((localT - 0.18) / 0.35);
    ctx.save();
    ctx.globalAlpha = tp;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.ink;
    ctx.font = '800 ' + Math.round(H * 0.105) + 'px system-ui, -apple-system, sans-serif';
    ctx.fillText(beat.headline || 'all in one thread', W * 0.5, H * 0.68 + (1 - tp) * 28);
    if (beat.subline) {
      ctx.fillStyle = pal.muted;
      ctx.font = '600 ' + Math.round(H * 0.026) + 'px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(beat.subline, W * 0.5, H * 0.79);
    }
    ctx.restore();
  }

  function renderCardBeat(beat, localT) {
    const pal = PALS[beat.palette] || PALS.obsidian;
    drawBackground(pal, beat.accent);
    const enter = easeOutCubic(localT / 0.35);

    const cardW = W * 0.66;
    const cardH = H * 0.24;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2 + (1 - enter) * 20;

    ctx.save();
    ctx.globalAlpha = enter;
    roundRect(cx, cy, cardW, cardH, 28);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.ink;
    const text = beat.headline || CFG.title;
    let cSize = Math.round(H * 0.052);
    ctx.font = '700 ' + cSize + 'px system-ui, -apple-system, sans-serif';
    const measured = ctx.measureText(text).width;
    const maxW = cardW * 0.88;
    if (measured > maxW && measured > 0) {
      cSize = Math.max(18, Math.floor((cSize * maxW) / measured));
      ctx.font = '700 ' + cSize + 'px system-ui, -apple-system, sans-serif';
    }
    ctx.fillText(text, W * 0.5, cy + cardH * (beat.subline ? 0.42 : 0.5));

    if (beat.subline) {
      ctx.fillStyle = beat.accent;
      ctx.font = '600 ' + Math.round(H * 0.024) + 'px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(beat.subline, W * 0.5, cy + cardH * 0.72);
    }
    ctx.restore();
  }

  function renderAt(tSec) {
    const t = Math.max(0, Math.min(CFG.duration - 0.0001, tSec));
    let beat = CFG.beats[CFG.beats.length - 1];
    for (const b of CFG.beats) {
      if (t >= b.start && t < b.end) {
        beat = b;
        break;
      }
    }
    const localT = Math.max(0, t - beat.start);
    if (beat.kind === 'prompt') renderPromptBeat(beat, localT);
    else if (beat.kind === 'stack') renderStackBeat(beat, localT);
    else if (beat.kind === 'thread') renderThreadBeat(beat, localT);
    else if (beat.kind === 'card') renderCardBeat(beat, localT);
    else renderFlipBeat(beat, localT);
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
    process.stderr.write('usage: node build_launch_reel.mjs spec.json out.html\n');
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
    `${JSON.stringify({ ok: true, output: outPath, beats: spec.beats.length, seconds: spec.duration })}\n`,
  );
}
