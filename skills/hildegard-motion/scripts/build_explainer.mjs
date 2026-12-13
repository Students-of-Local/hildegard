#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Build a deterministic, zero-CDN HTML5 Canvas editorial data explainer (window.renderAt)
// from a compact JSON spec so small and frontier models alike produce broadcast-grade
// documentary motion graphics with zero truncated labels or colliding captions.
//
//   node build_explainer.mjs spec.json out.html

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const KINDS = new Set(['stat', 'spike', 'compare', 'quote']);
const THEMES = new Set(['parchment', 'obsidian']);

function fail(msg) {
  process.stderr.write(`build_explainer.mjs: ${msg}\n`);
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

export function validateSpec(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail('spec root must be a JSON object');
  const sizeStr = String(raw.size ?? '1080x1920');
  const m = /^(\d+)x(\d+)$/i.exec(sizeStr);
  if (!m) fail('size must be WxH (for example 1080x1920 or 1920x1080)');
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width < 320 || height < 320 || width > 3840 || height > 3840 || width % 2 || height % 2) {
    fail('size dimensions must be even integers between 320 and 3840');
  }
  const fps = num(raw.fps ?? 30, 'fps', 1, 120, true);
  const theme = str(raw.theme ?? 'parchment', 'theme', 32);
  if (!THEMES.has(theme)) fail(`theme must be one of ${[...THEMES].join(', ')}`);
  const accent = str(raw.accent ?? (theme === 'parchment' ? '#9e1c26' : '#e14938'), 'accent', 16);
  if (!HEX_RE.test(accent)) fail('accent must be a 6-digit hex color like #9e1c26');
  const brand = str(raw.brand ?? '', 'brand', 48);
  const title = str(raw.title ?? '', 'title', 140);

  if (!Array.isArray(raw.beats) || raw.beats.length === 0) fail('beats must be a non-empty array');
  if (raw.beats.length > 24) fail('beats may have at most 24 items');

  let totalSeconds = 0;
  const beats = raw.beats.map((b, i) => {
    if (!b || typeof b !== 'object' || Array.isArray(b)) fail(`beats[${i}] must be an object`);
    const kind = str(b.kind ?? 'stat', `beats[${i}].kind`, 24);
    if (!KINDS.has(kind)) fail(`beats[${i}].kind must be one of ${[...KINDS].join(', ')}`);
    const duration = num(b.duration ?? 2.5, `beats[${i}].duration`, 0.8, 20.0);
    totalSeconds += duration;
    const eyebrow = str(b.eyebrow ?? '', `beats[${i}].eyebrow`, 60);
    const headline = str(b.headline ?? '', `beats[${i}].headline`, 120, true);
    const caption = str(b.caption ?? '', `beats[${i}].caption`, 160);
    const source = str(b.source ?? '', `beats[${i}].source`, 90);
    const unit = str(b.unit ?? '', `beats[${i}].unit`, 24);
    const date = str(b.date ?? '', `beats[${i}].date`, 40);
    const quote = str(b.quote ?? '', `beats[${i}].quote`, 240);
    const value = b.value !== undefined ? num(b.value, `beats[${i}].value`, -1e9, 1e9) : null;
    const fromValue = b.from_value !== undefined ? num(b.from_value, `beats[${i}].from_value`, -1e9, 1e9) : 0;

    let series = null;
    if (b.series !== undefined) {
      if (!Array.isArray(b.series) || b.series.length < 2 || b.series.length > 32) {
        fail(`beats[${i}].series must have 2 to 32 entries`);
      }
      series = b.series.map((pt, j) => {
        if (!pt || typeof pt !== 'object') fail(`beats[${i}].series[${j}] must be an object`);
        return {
          label: str(pt.label ?? String(j + 1), `beats[${i}].series[${j}].label`, 24),
          value: num(pt.value, `beats[${i}].series[${j}].value`, -1e9, 1e9),
          highlight: Boolean(pt.highlight),
        };
      });
    }

    let benchmark = null;
    if (b.benchmark !== undefined && b.benchmark !== null) {
      if (typeof b.benchmark !== 'object') fail(`beats[${i}].benchmark must be an object`);
      benchmark = {
        label: str(b.benchmark.label ?? 'Benchmark', `beats[${i}].benchmark.label`, 40),
        value: num(b.benchmark.value, `beats[${i}].benchmark.value`, -1e9, 1e9),
      };
    }

    return {
      kind,
      duration,
      eyebrow,
      headline,
      caption,
      source,
      unit,
      date,
      quote,
      value,
      fromValue,
      series,
      benchmark,
    };
  });

  return {
    width,
    height,
    fps,
    theme,
    accent,
    brand,
    title,
    totalSeconds: Number(totalSeconds.toFixed(3)),
    beats,
  };
}

export function renderHtml(spec) {
  const safeJson = JSON.stringify(spec).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${spec.title ? spec.title.replace(/[<>&"]/g, '') : 'Editorial Explainer'}</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #141922; }
  canvas { display: block; width: 100vw; height: 100vh; }
</style>
</head>
<body>
<canvas id="stage" width="${spec.width}" height="${spec.height}"></canvas>
<script id="spec" type="application/json">${safeJson}</script>
<script>
(() => {
  const SPEC = JSON.parse(document.getElementById('spec').textContent);
  const canvas = document.getElementById('stage');
  window.__hildegardCanvas = canvas;
  const ctx = canvas.getContext('2d');
  const W = SPEC.width;
  const H = SPEC.height;
  const IS_PORTRAIT = H >= W;
  const PAD_X = Math.round(W * 0.08);
  const CONTENT_W = W - PAD_X * 2;

  const PALETTE = SPEC.theme === 'obsidian'
    ? {
        bg0: '#0f141d',
        bg1: '#182130',
        ink: '#f3efe6',
        muted: '#9ba6b8',
        hairline: 'rgba(243,239,230,0.16)',
        contour: 'rgba(243,239,230,0.055)',
        card: 'rgba(255,255,255,0.045)',
        scrim: 'rgba(10,14,20,0.82)',
        barBg: 'rgba(243,239,230,0.14)',
        grainAlpha: 14,
      }
    : {
        bg0: '#f1ead9',
        bg1: '#e3d8be',
        ink: '#171a1f',
        muted: '#585c63',
        hairline: 'rgba(23,26,31,0.18)',
        contour: 'rgba(23,26,31,0.06)',
        card: 'rgba(23,26,31,0.045)',
        scrim: 'rgba(20,23,28,0.92)',
        barBg: 'rgba(23,26,31,0.12)',
        grainAlpha: 11,
      };
  const ACCENT = SPEC.accent;

  const SERIF = 'Georgia, "Times New Roman", serif';
  const SANS = 'system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

  // Pre-bake deterministic film/paper grain texture once (zero per-frame flicker).
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 256;
  grainCanvas.height = 256;
  const gctx = grainCanvas.getContext('2d');
  const gimg = gctx.createImageData(256, 256);
  let seed = 133742;
  for (let i = 0; i < gimg.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 24) & 255;
    gimg.data[i] = v;
    gimg.data[i + 1] = v;
    gimg.data[i + 2] = v;
    gimg.data[i + 3] = PALETTE.grainAlpha;
  }
  gctx.putImageData(gimg, 0, 0);
  const grainPattern = ctx.createPattern(grainCanvas, 'repeat');

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
  const smoothstep = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };

  function wrapLines(text, maxW, font) {
    ctx.font = font;
    const words = text.split(/\\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function fitTextBlock(text, maxW, maxLines, startSize, minSize, family, weight = '700') {
    for (let sz = startSize; sz >= minSize; sz -= 2) {
      const font = weight + ' ' + sz + 'px ' + family;
      const lines = wrapLines(text, maxW, font);
      const widest = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
      if (lines.length <= maxLines && widest <= maxW) return { size: sz, font, lines };
    }
    const font = weight + ' ' + minSize + 'px ' + family;
    const lines = wrapLines(text, maxW, font).slice(0, maxLines);
    return { size: minSize, font, lines };
  }

  function drawBackdrop(t) {
    const grd = ctx.createRadialGradient(W * 0.5, H * 0.35, W * 0.08, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
    grd.addColorStop(0, PALETTE.bg0);
    grd.addColorStop(1, PALETTE.bg1);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // Subtle procedural topographic contour rings for cartographic texture.
    ctx.save();
    ctx.strokeStyle = PALETTE.contour;
    ctx.lineWidth = 1.5;
    const cx = W * (0.58 + 0.02 * Math.sin(t * 0.25));
    const cy = H * 0.42;
    for (let ring = 1; ring <= 9; ring++) {
      const rBase = ring * Math.min(W, H) * 0.095;
      ctx.beginPath();
      for (let a = 0; a <= 72; a++) {
        const ang = (a / 72) * Math.PI * 2;
        const wob = 1 + 0.14 * Math.sin(ang * 3 + ring * 0.6) + 0.07 * Math.cos(ang * 5 - ring * 0.4);
        const px = cx + Math.cos(ang) * rBase * wob;
        const py = cy + Math.sin(ang) * rBase * wob * 0.86;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();

    if (grainPattern) {
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawHeader(beat, idx, totalBeats, localAlpha) {
    const topY = Math.round(H * 0.065);
    ctx.save();
    ctx.globalAlpha = localAlpha;
    ctx.fillStyle = ACCENT;
    ctx.fillRect(PAD_X, topY - 14, Math.round(W * 0.05), 4);

    ctx.font = '700 ' + Math.round(H * 0.017) + 'px ' + MONO;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const leftLabel = (beat.eyebrow || SPEC.brand || 'EDITORIAL BRIEF').toUpperCase();
    ctx.fillText(leftLabel, PAD_X, topY + 14);

    ctx.textAlign = 'right';
    const counter = String(idx + 1).padStart(2, '0') + ' / ' + String(totalBeats).padStart(2, '0');
    ctx.fillText(counter, W - PAD_X, topY + 14);

    ctx.strokeStyle = PALETTE.hairline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD_X, topY + 34);
    ctx.lineTo(W - PAD_X, topY + 34);
    ctx.stroke();
    ctx.restore();
    return topY + 56;
  }

  function drawBottomBand(beat, localT, dur) {
    const bandTop = Math.round(H * 0.78);
    const bandH = H - bandTop;
    const fade = Math.min(1, localT / 0.22) * Math.min(1, (dur - localT) / 0.18);
    ctx.save();
    ctx.fillStyle = PALETTE.scrim;
    ctx.fillRect(0, bandTop, W, bandH);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(0, bandTop, W, 3);

    ctx.globalAlpha = clamp01(fade);
    if (beat.caption) {
      const fit = fitTextBlock(
        beat.caption,
        CONTENT_W,
        2,
        Math.round(H * (IS_PORTRAIT ? 0.032 : 0.044)),
        20,
        SANS,
        '700'
      );
      ctx.font = fit.font;
      ctx.fillStyle = '#f8f6f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const lineH = Math.round(fit.size * 1.28);
      const startY = bandTop + Math.round((bandH - (beat.source ? 38 : 10) - fit.lines.length * lineH) / 2);
      fit.lines.forEach((ln, k) => {
        ctx.fillText(ln, W / 2, startY + k * lineH);
      });
    }
    if (beat.source) {
      ctx.font = '500 ' + Math.round(H * (IS_PORTRAIT ? 0.015 : 0.02)) + 'px ' + MONO;
      ctx.fillStyle = 'rgba(248,246,240,0.68)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(beat.source.toUpperCase(), W / 2, H - Math.round(H * 0.028));
    }
    ctx.restore();
    return bandTop;
  }

  function formatNumber(val) {
    const abs = Math.abs(val);
    if (Math.abs(val - Math.round(val)) < 0.05) return Math.round(val).toLocaleString('en-US');
    return abs >= 100 ? val.toFixed(0) : val.toFixed(1);
  }

  function drawBeatStage(beat, beatIdx, stageTop, stageBottom, localT, dur) {
    const stageH = stageBottom - stageTop;
    const enter = beatIdx === 0 ? 1 : easeOutCubic(localT / 0.45);
    const settle = easeOutCubic(Math.min(1, localT / Math.min(1.4, dur * 0.65)));

    // Editorial headline at top of stage
    const headFit = fitTextBlock(
      beat.headline,
      CONTENT_W,
      3,
      Math.round(H * (IS_PORTRAIT ? 0.046 : 0.062)),
      26,
      SERIF,
      '700'
    );
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.font = headFit.font;
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const hLineH = Math.round(headFit.size * 1.15);
    const headY = stageTop + Math.round(stageH * 0.03) + Math.round((1 - enter) * 18);
    headFit.lines.forEach((ln, k) => ctx.fillText(ln, PAD_X, headY + k * hLineH));
    ctx.restore();

    const vizTop = headY + headFit.lines.length * hLineH + Math.round(stageH * 0.06);
    const vizBottom = stageBottom - Math.round(stageH * 0.06);
    const vizH = Math.max(120, vizBottom - vizTop);

    if (beat.kind === 'stat') {
      const targetVal = beat.value !== null ? beat.value : 100;
      const curVal = beat.fromValue + (targetVal - beat.fromValue) * settle;
      const numText = formatNumber(curVal) + (beat.unit || '');
      const numSize = Math.min(Math.round(H * (IS_PORTRAIT ? 0.14 : 0.2)), Math.round(CONTENT_W * 0.9 / Math.max(3, numText.length * 0.58)));

      ctx.save();
      ctx.fillStyle = PALETTE.card;
      ctx.fillRect(PAD_X, vizTop, CONTENT_W, vizH);
      ctx.strokeStyle = PALETTE.hairline;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(PAD_X, vizTop, CONTENT_W, vizH);

      ctx.font = '700 ' + numSize + 'px ' + SERIF;
      ctx.fillStyle = ACCENT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(numText, PAD_X + Math.round(CONTENT_W * 0.06), vizTop + vizH * 0.44);

      if (beat.date) {
        ctx.font = '600 ' + Math.round(H * 0.02) + 'px ' + MONO;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(beat.date.toUpperCase(), PAD_X + Math.round(CONTENT_W * 0.06), vizTop + vizH * 0.67);
      }

      // Precision progress rule
      const barX = PAD_X + Math.round(CONTENT_W * 0.06);
      const barW = Math.round(CONTENT_W * 0.88);
      const barY = vizTop + Math.round(vizH * 0.78);
      ctx.fillStyle = PALETTE.barBg;
      ctx.fillRect(barX, barY, barW, 10);
      ctx.fillStyle = ACCENT;
      ctx.fillRect(barX, barY, Math.round(barW * settle), 10);
      ctx.restore();
      return;
    }

    if (beat.kind === 'spike') {
      const pts = beat.series && beat.series.length >= 2
        ? beat.series
        : [
            { label: 'Q1', value: 12 },
            { label: 'Q2', value: 16 },
            { label: 'PEAK', value: beat.value !== null ? beat.value : 500, highlight: true },
            { label: 'Q4', value: 24 },
          ];
      const maxVal = Math.max(1, ...pts.map((p) => p.value)) * 1.15;
      const chartL = PAD_X + 56;
      const chartR = W - PAD_X - 18;
      const chartT = vizTop + 44;
      const chartB = vizBottom - 46;
      const chartW = Math.max(100, chartR - chartL);
      const chartH = Math.max(100, chartB - chartT);

      ctx.save();
      // Hairline horizontal gridlines
      ctx.font = '500 ' + Math.round(H * 0.014) + 'px ' + MONO;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let g = 0; g <= 4; g++) {
        const gy = chartB - (chartH * g) / 4;
        ctx.strokeStyle = PALETTE.hairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(chartL, gy);
        ctx.lineTo(chartR, gy);
        ctx.stroke();
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(formatNumber((maxVal * g) / 4) + (beat.unit || ''), chartL - 10, gy);
      }

      // Compute coordinates
      const coords = pts.map((p, idx) => ({
        x: chartL + (chartW * idx) / (pts.length - 1),
        y: chartB - (clamp01(p.value / maxVal) * chartH),
        p,
      }));

      // Animated draw progress along polyline
      const drawProg = smoothstep(localT / Math.min(1.5, dur * 0.65));
      const maxSeg = drawProg * (coords.length - 1);

      // Subtle filled area under curve
      ctx.beginPath();
      ctx.moveTo(coords[0].x, chartB);
      ctx.lineTo(coords[0].x, coords[0].y);
      let lastX = coords[0].x;
      let lastY = coords[0].y;
      for (let i = 1; i < coords.length; i++) {
        if (i <= maxSeg) {
          ctx.lineTo(coords[i].x, coords[i].y);
          lastX = coords[i].x;
          lastY = coords[i].y;
        } else if (i - 1 < maxSeg) {
          const f = maxSeg - (i - 1);
          lastX = coords[i - 1].x + (coords[i].x - coords[i - 1].x) * f;
          lastY = coords[i - 1].y + (coords[i].y - coords[i - 1].y) * f;
          ctx.lineTo(lastX, lastY);
        }
      }
      ctx.lineTo(lastX, chartB);
      ctx.closePath();
      ctx.fillStyle = ACCENT + '26';
      ctx.fill();

      // Main crisp spike stroke
      ctx.beginPath();
      ctx.moveTo(coords[0].x, coords[0].y);
      for (let i = 1; i < coords.length; i++) {
        if (i <= maxSeg) {
          ctx.lineTo(coords[i].x, coords[i].y);
        } else if (i - 1 < maxSeg) {
          const f = maxSeg - (i - 1);
          ctx.lineTo(
            coords[i - 1].x + (coords[i].x - coords[i - 1].x) * f,
            coords[i - 1].y + (coords[i].y - coords[i - 1].y) * f
          );
        }
      }
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // X-axis labels
      ctx.font = '600 ' + Math.round(H * 0.015) + 'px ' + MONO;
      ctx.fillStyle = PALETTE.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      coords.forEach((c) => ctx.fillText(c.p.label, c.x, chartB + 12));

      // Peak callout badge (clamped cleanly inside frame)
      let peakIdx = pts.findIndex((p) => p.highlight);
      if (peakIdx < 0) {
        peakIdx = pts.reduce((best, p, i) => (p.value > pts[best].value ? i : best), 0);
      }
      const peakC = coords[peakIdx];
      if (maxSeg >= peakIdx - 0.15) {
        const pop = easeOutCubic((maxSeg - (peakIdx - 0.15)) / 0.5);
        ctx.globalAlpha = pop;
        ctx.fillStyle = ACCENT;
        ctx.beginPath();
        ctx.arc(peakC.x, peakC.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = PALETTE.bg0;
        ctx.lineWidth = 3;
        ctx.stroke();

        const badgeVal = formatNumber(peakC.p.value) + (beat.unit || '');
        const badgeSub = beat.date ? badgeVal + ' · ' + beat.date : badgeVal;
        ctx.font = '700 ' + Math.round(H * 0.022) + 'px ' + SANS;
        const bw = Math.min(CONTENT_W * 0.82, ctx.measureText(badgeSub).width + 32);
        const bh = Math.round(H * 0.044);
        const bx = Math.max(chartL + 8, Math.min(W - PAD_X - bw, peakC.x - bw / 2));
        const by = Math.max(vizTop, peakC.y - bh - 18);
        ctx.fillStyle = ACCENT;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeSub, bx + bw / 2, by + bh / 2);
      }
      ctx.restore();
      return;
    }

    if (beat.kind === 'compare') {
      const items = beat.series && beat.series.length >= 2
        ? beat.series
        : [
            { label: 'Before', value: beat.fromValue || 52 },
            { label: 'After', value: beat.value !== null ? beat.value : 20.6, highlight: true },
          ];
      const benchVal = beat.benchmark ? beat.benchmark.value : 0;
      const maxVal = Math.max(1, benchVal, ...items.map((p) => p.value)) * 1.22;
      const chartL = PAD_X + 12;
      const chartR = W - PAD_X - 12;
      const chartT = vizTop + 36;
      const chartB = vizBottom - 54;
      const chartW = chartR - chartL;
      const chartH = Math.max(100, chartB - chartT);
      const slotW = chartW / items.length;
      const barW = Math.min(180, Math.round(slotW * 0.56));

      ctx.save();
      ctx.strokeStyle = PALETTE.hairline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(chartL, chartB);
      ctx.lineTo(chartR, chartB);
      ctx.stroke();

      items.forEach((it, i) => {
        const frac = clamp01(it.value / maxVal) * easeOutCubic(Math.max(0, localT - i * 0.15) / 0.85);
        const bh = Math.round(chartH * frac);
        const bx = Math.round(chartL + slotW * i + (slotW - barW) / 2);
        const by = chartB - bh;
        ctx.fillStyle = it.highlight ? ACCENT : PALETTE.barBg;
        ctx.fillRect(bx, by, barW, bh);
        if (!it.highlight) {
          ctx.strokeStyle = PALETTE.hairline;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, by, barW, bh);
        }

        const valStr = formatNumber(it.value) + (beat.unit || '');
        const nearBench = beat.benchmark && Math.abs(it.value - beat.benchmark.value) / maxVal < 0.14;
        ctx.font = '700 ' + Math.round(H * (IS_PORTRAIT ? 0.028 : 0.038)) + 'px ' + SANS;
        ctx.textAlign = 'center';
        if (nearBench && bh > 56) {
          ctx.fillStyle = it.highlight ? '#ffffff' : PALETTE.ink;
          ctx.textBaseline = 'top';
          ctx.fillText(valStr, bx + barW / 2, by + 16);
        } else {
          ctx.fillStyle = it.highlight ? ACCENT : PALETTE.ink;
          ctx.textBaseline = 'bottom';
          ctx.fillText(valStr, bx + barW / 2, by - 10);
        }

        ctx.font = '600 ' + Math.round(H * 0.017) + 'px ' + MONO;
        ctx.fillStyle = PALETTE.muted;
        ctx.textBaseline = 'top';
        ctx.fillText(it.label.toUpperCase(), bx + barW / 2, chartB + 14);
      });

      if (beat.benchmark) {
        const by = chartB - Math.round((clamp01(beat.benchmark.value / maxVal)) * chartH);
        ctx.save();
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(chartL, by);
        ctx.lineTo(chartR, by);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '600 ' + Math.round(H * 0.015) + 'px ' + MONO;
        ctx.fillStyle = PALETTE.ink;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          (beat.benchmark.label + ' (' + formatNumber(beat.benchmark.value) + (beat.unit || '') + ')').toUpperCase(),
          chartR,
          by - 8
        );
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // Quote beat
    ctx.save();
    ctx.fillStyle = ACCENT;
    ctx.fillRect(PAD_X, vizTop + 10, 6, Math.round(vizH * 0.72 * settle));
    const qFit = fitTextBlock(
      beat.quote || beat.date || beat.headline,
      CONTENT_W - 44,
      5,
      Math.round(H * 0.036),
      22,
      SERIF,
      '400'
    );
    ctx.globalAlpha = enter;
    ctx.font = 'italic ' + qFit.font;
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const qLH = Math.round(qFit.size * 1.32);
    qFit.lines.forEach((ln, k) => ctx.fillText(ln, PAD_X + 34, vizTop + 20 + k * qLH));
    ctx.restore();
  }

  window.renderAt = function renderAt(t) {
    const clampedT = Math.max(0, Math.min(SPEC.totalSeconds - 1e-6, t));
    let cursor = 0;
    let beatIdx = SPEC.beats.length - 1;
    let localT = 0;
    for (let i = 0; i < SPEC.beats.length; i++) {
      const d = SPEC.beats[i].duration;
      if (clampedT < cursor + d || i === SPEC.beats.length - 1) {
        beatIdx = i;
        localT = clampedT - cursor;
        break;
      }
      cursor += d;
    }
    const beat = SPEC.beats[beatIdx];
    drawBackdrop(clampedT);
    const stageTop = drawHeader(beat, beatIdx, SPEC.beats.length, beatIdx === 0 ? 1 : clamp01(0.35 + localT / 0.25));
    const stageBottom = drawBottomBand(beat, beatIdx === 0 ? Math.max(0.25, localT) : localT, beat.duration);
    drawBeatStage(beat, beatIdx, stageTop, stageBottom, localT, beat.duration);
  };

  window.renderAt(0);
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
    process.stderr.write('usage: node build_explainer.mjs spec.json out.html\n');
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
    `${JSON.stringify({ ok: true, html: outPath, width: spec.width, height: spec.height, fps: spec.fps, seconds: spec.totalSeconds, beats: spec.beats.length })}\n`,
  );
}
