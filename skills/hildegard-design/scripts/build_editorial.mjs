#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Build a self-contained, zero-CDN, :root-tokenized editorial poster or hero landing page
// from a compact JSON spec so small and frontier models alike hit museum-grade design craft
// and pass check_design.py --html at 1440px desktop and 390px mobile.
//
//   node build_editorial.mjs spec.json out.html

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const MODES = new Set(['site', 'poster']);
const THEMES = new Set(['obsidian', 'vellum']);
const FOCALS = new Set(['wavefront', 'terrain', 'orbits', 'prism']);

function fail(msg) {
  process.stderr.write(`build_editorial.mjs: ${msg}\n`);
  process.exit(1);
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

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function validateSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('spec root must be a JSON object');
  const mode = str(raw.mode ?? 'site', 'mode', 16);
  if (!MODES.has(mode)) fail(`mode must be one of ${[...MODES].join(', ')}`);
  const theme = str(raw.theme ?? 'obsidian', 'theme', 16);
  if (!THEMES.has(theme)) fail(`theme must be one of ${[...THEMES].join(', ')}`);
  const focal = str(raw.focal ?? 'wavefront', 'focal', 24);
  if (!FOCALS.has(focal)) fail(`focal must be one of ${[...FOCALS].join(', ')}`);
  const accent = str(raw.accent ?? (theme === 'obsidian' ? '#d9a441' : '#9e1c26'), 'accent', 16);
  if (!HEX_RE.test(accent)) fail('accent must be a 6-digit hex color');

  const brand = str(raw.brand ?? 'STUDIO', 'brand', 48, true);
  const eyebrow = str(raw.eyebrow ?? '', 'eyebrow', 72);
  const title = str(raw.title ?? '', 'title', 120, true);
  const subtitle = str(raw.subtitle ?? '', 'subtitle', 260);
  const cta = str(raw.cta ?? '', 'cta', 40);
  const secondaryCta = str(raw.secondary_cta ?? '', 'secondary_cta', 40);
  const storyTitle = str(raw.story_title ?? '', 'story_title', 100);
  const storyBody = str(raw.story_body ?? '', 'story_body', 420);

  let meta = [];
  if (raw.meta !== undefined) {
    if (!Array.isArray(raw.meta) || raw.meta.length > 6) fail('meta must be an array of at most 6 items');
    meta = raw.meta.map((item, i) => {
      if (!item || typeof item !== 'object') fail(`meta[${i}] must be an object`);
      return {
        label: str(item.label ?? '', `meta[${i}].label`, 32, true),
        value: str(item.value ?? '', `meta[${i}].value`, 48, true),
      };
    });
  }

  return {
    mode,
    theme,
    focal,
    accent,
    brand,
    eyebrow,
    title,
    subtitle,
    cta,
    secondaryCta,
    storyTitle,
    storyBody,
    meta,
  };
}

export function renderHtml(spec) {
  const isObsidian = spec.theme === 'obsidian';
  const bg = isObsidian ? '#0a0d12' : '#f3ede0';
  const surface = isObsidian ? '#111620' : '#ebe3d2';
  const ink = isObsidian ? '#f4f0e8' : '#15181d';
  const muted = isObsidian ? '#96a0b0' : '#575c66';
  const line = isObsidian ? 'rgba(244, 240, 232, 0.14)' : 'rgba(21, 24, 29, 0.16)';
  const btnInk = isObsidian ? '#0a0d12' : '#f8f6f0';
  const safeCfg = JSON.stringify({ focal: spec.focal, theme: spec.theme, accent: spec.accent }).replace(
    /</g,
    '\\u003c',
  );

  const metaHtml = spec.meta.length
    ? `<dl class="meta-strip">${spec.meta
        .map((m) => `<div class="meta-item"><dt>${esc(m.label)}</dt><dd>${esc(m.value)}</dd></div>`)
        .join('')}</dl>`
    : '';

  const primaryHref = spec.storyTitle || spec.storyBody ? '#story' : '#meta';
  const ctaHtml =
    spec.cta || spec.secondaryCta
      ? `<div class="actions">${spec.cta ? `<a class="btn btn-primary" href="${primaryHref}">${esc(spec.cta)}</a>` : ''}${
          spec.secondaryCta ? `<a class="btn btn-ghost" href="#meta">${esc(spec.secondaryCta)}</a>` : ''
        }</div>`
      : '';

  const storyHtml =
    spec.storyTitle || spec.storyBody
      ? `<section id="story" class="story"><h2>${esc(spec.storyTitle || 'Overview')}</h2><p>${esc(spec.storyBody)}</p></section>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="${isObsidian ? 'dark' : 'light'}">
<title>${esc(spec.brand)} | ${esc(spec.title)}</title>
<style>
:root {
  color-scheme: ${isObsidian ? 'dark' : 'light'};
  --bg: ${bg};
  --surface: ${surface};
  --ink: ${ink};
  --muted: ${muted};
  --line: ${line};
  --accent: ${spec.accent};
  --btn-ink: ${btnInk};
  --font-display: Georgia, "Times New Roman", serif;
  --font-sans: system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
  --font-mono: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font-sans);
  overflow-x: clip;
  -webkit-font-smoothing: antialiased;
  scrollbar-width: thin;
  scrollbar-color: var(--line) var(--bg);
}
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: var(--bg); }
::-webkit-scrollbar-thumb { background: var(--line); border-radius: 999px; }
::-webkit-scrollbar-thumb:hover { background: var(--muted); }
.shell {
  min-height: 100vh;
  max-width: ${spec.mode === 'poster' ? '960px' : '1280px'};
  margin: 0 auto;
  padding: clamp(20px, 4vw, 48px);
  display: flex;
  flex-direction: column;
  gap: clamp(24px, 4vw, 44px);
}
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--line);
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
}
.brand { color: var(--ink); font-weight: 700; }
.hero {
  display: flex;
  flex-direction: column;
  gap: clamp(18px, 2.5vw, 28px);
}
.eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--accent);
}
h1 {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 500;
  font-size: clamp(2.4rem, 6.2vw, 5.25rem);
  line-height: 1.02;
  letter-spacing: -0.025em;
  max-width: 16ch;
}
.lead-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 20px;
}
.subtitle {
  margin: 0;
  font-size: clamp(1rem, 1.4vw, 1.18rem);
  line-height: 1.55;
  color: var(--muted);
  max-width: 52ch;
}
.actions { display: flex; flex-wrap: wrap; gap: 12px; }
.btn {
  display: inline-flex;
  align-items: center;
  padding: 12px 22px;
  border-radius: 999px;
  text-decoration: none;
  font-size: 0.92rem;
  font-weight: 600;
  letter-spacing: 0.01em;
}
.btn-primary { background: var(--accent); color: var(--btn-ink); }
.btn-ghost { border: 1px solid var(--line); color: var(--ink); }
.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.focal-frame {
  position: relative;
  margin: 0;
  width: 100%;
  aspect-ratio: ${spec.mode === 'poster' ? '4 / 3' : '16 / 8.2'};
  background: var(--surface);
  border: 1px solid var(--line);
  overflow: hidden;
}
.focal-frame canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.story {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.8fr);
  gap: clamp(16px, 3vw, 48px);
  padding-top: 24px;
  border-top: 1px solid var(--line);
}
.story h2 {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 500;
  font-size: clamp(1.35rem, 2.2vw, 1.85rem);
  line-height: 1.2;
}
.story p {
  margin: 0;
  color: var(--muted);
  font-size: 1rem;
  line-height: 1.65;
}
.meta-strip {
  margin: auto 0 0 0;
  padding-top: 20px;
  border-top: 1px solid var(--line);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 16px 24px;
  font-variant-numeric: tabular-nums;
}
.meta-item dt {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 6px;
}
.meta-item dd {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 600;
  color: var(--ink);
}
@media (max-width: 720px) {
  .story { grid-template-columns: 1fr; }
  .focal-frame { aspect-ratio: 4 / 3; }
}
</style>
</head>
<body>
<main class="shell">
  <header class="topbar">
    <span class="brand">${esc(spec.brand)}</span>
    <span>${esc(spec.mode === 'poster' ? 'EDITION 01' : 'FIELD ARCHIVE')}</span>
  </header>
  <section class="hero">
    ${spec.eyebrow ? `<p class="eyebrow">${esc(spec.eyebrow)}</p>` : ''}
    <h1>${esc(spec.title)}</h1>
    <div class="lead-row">
      ${spec.subtitle ? `<p class="subtitle">${esc(spec.subtitle)}</p>` : ''}
      ${ctaHtml}
    </div>
    <figure class="focal-frame" aria-label="Procedural editorial focal artwork">
      <canvas id="focal"></canvas>
    </figure>
  </section>
  ${storyHtml}
  <footer id="meta">${metaHtml}</footer>
</main>
<script id="cfg" type="application/json">${safeCfg}</script>
<script>
(() => {
  const CFG = JSON.parse(document.getElementById('cfg').textContent);
  const c = document.getElementById('focal');
  const ctx = c.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = c.getBoundingClientRect();
  const W = Math.max(640, Math.round(rect.width * dpr));
  const H = Math.max(360, Math.round(rect.height * dpr));
  c.width = W;
  c.height = H;

  const isDark = CFG.theme === 'obsidian';
  const bg0 = isDark ? '#0b0f17' : '#ebe2cf';
  const bg1 = isDark ? '#151d2b' : '#ded2ba';
  const accent = CFG.accent;

  const grd = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.05, W * 0.5, H * 0.5, W * 0.72);
  grd.addColorStop(0, bg1);
  grd.addColorStop(1, bg0);
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  function hexRgba(hex, a) {
    const v = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')';
  }

  if (CFG.focal === 'wavefront') {
    // Luminous harmonic interference ribbons across pure dark/vellum ground
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.5, 4, W * 0.5, H * 0.5, W * 0.42);
    glow.addColorStop(0, hexRgba(accent, isDark ? 0.32 : 0.18));
    glow.addColorStop(1, hexRgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 42; i++) {
      const u = i / 41;
      const dist = Math.abs(u - 0.5) * 2;
      ctx.beginPath();
      for (let s = 0; s <= 180; s++) {
        const x = (s / 180) * W;
        const env = Math.sin((s / 180) * Math.PI);
        const y = H * 0.5
          + (u - 0.5) * H * 0.58 * (0.35 + 0.65 * env)
          + Math.sin((s / 180) * Math.PI * 3.5 + u * 4.2) * H * 0.11 * env
          + Math.cos((s / 180) * Math.PI * 7.0 - u * 2.8) * H * 0.03 * env;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hexRgba(accent, (1 - dist * 0.78) * (isDark ? 0.72 : 0.58));
      ctx.lineWidth = (1 - dist) * 2.2 + 0.6;
      ctx.stroke();
    }
  } else if (CFG.focal === 'terrain') {
    // Wireframe mountain ridges + warm solar horizon glow
    const sun = ctx.createRadialGradient(W * 0.5, H * 0.34, 4, W * 0.5, H * 0.34, W * 0.3);
    sun.addColorStop(0, hexRgba(accent, 0.85));
    sun.addColorStop(0.28, hexRgba(accent, 0.25));
    sun.addColorStop(1, hexRgba(accent, 0));
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, W, H);

    for (let row = 0; row < 28; row++) {
      const v = row / 27;
      const baseY = H * (0.36 + v * 0.62);
      ctx.beginPath();
      for (let col = 0; col <= 140; col++) {
        const x = (col / 140) * W;
        const nx = (col / 140 - 0.5) * 6.0;
        const ridge = Math.exp(-nx * nx * 0.35) * (Math.sin(nx * 2.6 + row * 0.35) * 0.55 + Math.cos(nx * 5.2 - row * 0.22) * 0.28 + 0.65);
        const y = baseY - ridge * H * 0.22 * (1 - v * 0.45);
        if (col === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = hexRgba(accent, 0.16 + v * 0.56);
      ctx.lineWidth = 0.8 + v * 1.4;
      ctx.stroke();
    }
  } else if (CFG.focal === 'orbits') {
    // Precision celestial interferometer concentric rings + radial axes
    const cx = W * 0.5;
    const cy = H * 0.52;
    const maxR = Math.min(W, H) * 0.46;
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxR * 1.1);
    glow.addColorStop(0, hexRgba(accent, 0.28));
    glow.addColorStop(1, hexRgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = isDark ? 'rgba(244,240,232,0.1)' : 'rgba(21,24,29,0.12)';
    ctx.lineWidth = 1;
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * maxR * 1.3, cy + Math.sin(ang) * maxR * 1.3);
      ctx.stroke();
    }
    for (let k = 1; k <= 14; k++) {
      const r = (k / 14) * maxR;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.35, r * 0.62, -0.18, 0, Math.PI * 2);
      ctx.strokeStyle = hexRgba(accent, 0.18 + (k % 3 === 0 ? 0.55 : 0.15));
      ctx.lineWidth = k % 3 === 0 ? 2 : 1;
      ctx.stroke();
      const rot = -0.18;
      const lx = Math.cos(k * 1.3) * r * 1.35;
      const ly = Math.sin(k * 1.3) * r * 0.62;
      const px = cx + lx * Math.cos(rot) - ly * Math.sin(rot);
      const py = cy + lx * Math.sin(rot) + ly * Math.cos(rot);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(px, py, k % 3 === 0 ? 4 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Architectural golden-ratio prism light planes
    for (let p = 0; p < 16; p++) {
      const u = p / 15;
      ctx.fillStyle = hexRgba(accent, 0.05 + u * 0.07);
      ctx.beginPath();
      ctx.moveTo(W * (0.12 + u * 0.35), H);
      ctx.lineTo(W * (0.48 + u * 0.22), 0);
      ctx.lineTo(W * (0.58 + u * 0.24), 0);
      ctx.lineTo(W * (0.28 + u * 0.38), H);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Deterministic subtle 3% film grain
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  let s = 918273;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = (((s >>> 24) & 31) - 16) * 0.6;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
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
    process.stderr.write('usage: node build_editorial.mjs spec.json out.html\n');
    process.exit(args.includes('--help') || args.includes('-h') ? 0 : 2);
  }
  const specPath = resolve(args[0]);
  const outPath = resolve(args[1]);
  let raw;
  try {
    raw = JSON.parse(readFileSync(specPath, 'utf8'));
  } catch (e) {
    fail(`cannot read JSON spec ${specPath}: ${e.message}`);
  }
  const spec = validateSpec(raw);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, renderHtml(spec), 'utf8');
  process.stdout.write(
    `${JSON.stringify({ ok: true, html: outPath, mode: spec.mode, theme: spec.theme, focal: spec.focal })}\n`,
  );
}
