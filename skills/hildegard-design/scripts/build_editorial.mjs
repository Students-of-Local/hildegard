#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Build a self-contained, zero-CDN, :root-tokenized editorial poster, hero landing page, or
// full multi-section interactive showcase website (layered SVG landscape hero, tabular fact strip,
// filterable dossier cards + native <dialog> modal, contrasting schematic chapter, and closing band)
// from a compact JSON spec so small and frontier models alike hit museum-grade design craft
// and pass check_design.py --html at 1440px desktop and 390px mobile.
//
//   node build_editorial.mjs spec.json out.html

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
const MODES = new Set(['site', 'poster', 'showcase']);
const THEMES = new Set(['obsidian', 'vellum']);
const FOCALS = new Set(['wavefront', 'terrain', 'orbits', 'prism']);
const SCENES = new Set(['antarctic', 'alpine', 'observatory', 'coastal']);

function fail(msg) {
  process.stderr.write(`build_editorial.mjs: ${msg}\n`);
  process.exit(1);
}

function str(v, name, maxLen = 280, required = false) {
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
  const scene = str(raw.scene ?? 'antarctic', 'scene', 24);
  if (!SCENES.has(scene)) fail(`scene must be one of ${[...SCENES].join(', ')}`);
  const rawAccent = str(raw.accent ?? (theme === 'obsidian' ? '#d9a441' : '#9e1c26'), 'accent', 16);
  if (!HEX_RE.test(rawAccent)) fail('accent must be a 6-digit hex color');
  const accent = rawAccent.startsWith('#') ? rawAccent : `#${rawAccent}`;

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
        note: str(item.note ?? '', `meta[${i}].note`, 72),
      };
    });
  }

  let heroNote = null;
  if (raw.hero_note !== undefined && raw.hero_note !== null) {
    if (typeof raw.hero_note !== 'object' || Array.isArray(raw.hero_note)) {
      fail('hero_note must be an object');
    }
    heroNote = {
      caption: str(raw.hero_note.caption ?? '', 'hero_note.caption', 48, true),
      stat: str(raw.hero_note.stat ?? '', 'hero_note.stat', 40, true),
      detail: str(raw.hero_note.detail ?? '', 'hero_note.detail', 160),
    };
  }

  let cards = [];
  if (raw.cards !== undefined) {
    if (!Array.isArray(raw.cards) || raw.cards.length > 12) {
      fail('cards must be an array of at most 12 items');
    }
    cards = raw.cards.map((item, i) => {
      if (!item || typeof item !== 'object') fail(`cards[${i}] must be an object`);
      let specs = [];
      if (item.specs !== undefined) {
        if (!Array.isArray(item.specs) || item.specs.length > 6) {
          fail(`cards[${i}].specs must be an array of at most 6 items`);
        }
        specs = item.specs.map((s, si) => {
          if (!s || typeof s !== 'object') fail(`cards[${i}].specs[${si}] must be an object`);
          return {
            label: str(s.label ?? '', `cards[${i}].specs[${si}].label`, 32, true),
            value: str(s.value ?? '', `cards[${i}].specs[${si}].value`, 48, true),
          };
        });
      }
      return {
        tag: str(item.tag ?? 'Featured', `cards[${i}].tag`, 28, true),
        title: str(item.title ?? '', `cards[${i}].title`, 72, true),
        metric: str(item.metric ?? '', `cards[${i}].metric`, 40),
        summary: str(item.summary ?? '', `cards[${i}].summary`, 200, true),
        detail: str(item.detail ?? item.summary ?? '', `cards[${i}].detail`, 420),
        specs,
      };
    });
  }

  let chapter = null;
  if (raw.chapter !== undefined && raw.chapter !== null) {
    if (typeof raw.chapter !== 'object' || Array.isArray(raw.chapter)) {
      fail('chapter must be an object');
    }
    let points = [];
    if (raw.chapter.points !== undefined) {
      if (!Array.isArray(raw.chapter.points) || raw.chapter.points.length > 6) {
        fail('chapter.points must be an array of at most 6 items');
      }
      points = raw.chapter.points.map((pt, pi) => {
        if (!pt || typeof pt !== 'object') fail(`chapter.points[${pi}] must be an object`);
        return {
          label: str(pt.label ?? '', `chapter.points[${pi}].label`, 40, true),
          value: str(pt.value ?? '', `chapter.points[${pi}].value`, 80, true),
        };
      });
    }
    chapter = {
      eyebrow: str(raw.chapter.eyebrow ?? 'FIELD ATLAS', 'chapter.eyebrow', 48),
      title: str(raw.chapter.title ?? '', 'chapter.title', 96, true),
      body: str(raw.chapter.body ?? '', 'chapter.body', 360, true),
      points,
    };
  }

  return {
    mode,
    theme,
    focal,
    scene,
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
    heroNote,
    cards,
    chapter,
  };
}

function heroSceneSvg(scene) {
  if (scene === 'alpine') {
    return `<svg class="hero-art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0b1526"/><stop offset="56%" stop-color="#1d3557"/><stop offset="100%" stop-color="#3c5a78"/>
        </linearGradient>
        <linearGradient id="peakA" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2c4464"/><stop offset="100%" stop-color="#142236"/>
        </linearGradient>
        <linearGradient id="peakB" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#172840"/><stop offset="100%" stop-color="#09111c"/>
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)"/>
      <circle cx="1160" cy="240" r="180" fill="#f3e6cf" opacity="0.11"/>
      <circle cx="1160" cy="240" r="62" fill="#f7ebd6" opacity="0.22"/>
      <path d="M0 640 L260 390 L470 520 L740 280 L1010 470 L1290 250 L1600 490 L1600 900 L0 900 Z" fill="url(#peakA)"/>
      <path d="M740 280 L835 375 L765 385 L710 355 Z M1290 250 L1390 345 L1315 360 L1240 330 Z" fill="#e6eef7" opacity="0.28"/>
      <path d="M0 720 L310 510 L620 650 L960 440 L1270 610 L1600 470 L1600 900 L0 900 Z" fill="url(#peakB)"/>
      <rect y="730" width="1600" height="170" fill="#08101a" opacity="0.72"/>
    </svg>`;
  }
  if (scene === 'observatory') {
    return `<svg class="hero-art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#070a14"/><stop offset="62%" stop-color="#131c31"/><stop offset="100%" stop-color="#2c2938"/>
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)"/>
      <circle cx="1120" cy="260" r="240" fill="#d9a441" opacity="0.08"/>
      <circle cx="1120" cy="260" r="145" fill="none" stroke="#f4f0e8" stroke-opacity="0.14" stroke-width="1.5"/>
      <circle cx="1120" cy="260" r="210" fill="none" stroke="#f4f0e8" stroke-opacity="0.08" stroke-width="1"/>
      <path d="M0 680 Q440 590 880 650 T1600 610 L1600 900 L0 900 Z" fill="#121826"/>
      <path d="M1040 620 A80 80 0 0 1 1200 620 Z" fill="#e8e2d5" opacity="0.88"/>
      <rect x="1032" y="618" width="176" height="44" fill="#232c3d"/>
      <path d="M1270 632 A46 46 0 0 1 1362 632 Z" fill="#cfd6e2" opacity="0.75"/>
      <rect x="1264" y="630" width="104" height="32" fill="#1c2433"/>
    </svg>`;
  }
  if (scene === 'coastal') {
    return `<svg class="hero-art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0d1b2a"/><stop offset="58%" stop-color="#27435c"/><stop offset="100%" stop-color="#5b7285"/>
        </linearGradient>
        <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#193449"/><stop offset="100%" stop-color="#08131d"/>
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#sky)"/>
      <circle cx="1180" cy="340" r="150" fill="#f3d5a5" opacity="0.16"/>
      <rect y="560" width="1600" height="340" fill="url(#sea)"/>
      <path d="M880 560 L1080 430 L1320 450 L1600 540 L1600 900 L820 900 Z" fill="#142230"/>
      <path d="M1145 436 L1162 290 L1184 290 L1201 436 Z" fill="#efe9dc"/>
      <rect x="1156" y="274" width="34" height="18" fill="#1e293b"/>
      <circle cx="1173" cy="283" r="6" fill="#f59e0b"/>
      <path d="M0 640 Q420 622 840 644 T1600 638" fill="none" stroke="#dbe7f0" stroke-opacity="0.18" stroke-width="2"/>
    </svg>`;
  }
  return `<svg class="hero-art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b1829"/><stop offset="52%" stop-color="#1b3a59"/><stop offset="100%" stop-color="#4e7391"/>
      </linearGradient>
      <linearGradient id="ice" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#eef5fb"/><stop offset="100%" stop-color="#8bb1cf"/>
      </linearGradient>
      <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#112b44"/><stop offset="100%" stop-color="#07131f"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#sky)"/>
    <circle cx="1170" cy="250" r="190" fill="#d9ecfa" opacity="0.13"/>
    <path d="M0 570 L290 475 L560 540 L870 430 L1140 505 L1430 420 L1600 490 L1600 620 L0 620 Z" fill="#2a4f73" opacity="0.78"/>
    <rect y="585" width="1600" height="315" fill="url(#water)"/>
    <path d="M770 590 L930 370 L1085 430 L1215 315 L1365 485 L1470 590 Z" fill="url(#ice)"/>
    <path d="M1215 315 L1275 495 L1365 485 Z" fill="#5e8cb0" opacity="0.58"/>
    <path d="M770 590 L930 370 L980 590 Z" fill="#cde1f0" opacity="0.65"/>
    <path d="M790 618 L1450 618 L1390 676 L850 676 Z" fill="#7aa6c8" opacity="0.22"/>
    <path d="M0 725 Q400 704 820 728 T1600 715" fill="none" stroke="#dbeeff" stroke-opacity="0.16" stroke-width="2"/>
  </svg>`;
}

function canvasDrawScript() {
  return `
  function drawProcedural(c, cfg) {
    if (!c) return;
    const ctx = c.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = c.getBoundingClientRect();
    const W = Math.max(640, Math.round(rect.width * dpr));
    const H = Math.max(360, Math.round(rect.height * dpr));
    c.width = W;
    c.height = H;

    const isDark = cfg.theme === 'obsidian' || cfg.darkCanvas === true;
    const bg0 = isDark ? '#0b0f17' : '#ebe2cf';
    const bg1 = isDark ? '#151d2b' : '#ded2ba';
    const accent = cfg.accent;

    const grd = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.05, W * 0.5, H * 0.5, W * 0.72);
    grd.addColorStop(0, bg1);
    grd.addColorStop(1, bg0);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    function hexRgba(hex, a) {
      const v = parseInt(hex.slice(1), 16);
      return 'rgba(' + ((v >> 16) & 255) + ',' + ((v >> 8) & 255) + ',' + (v & 255) + ',' + a + ')';
    }

    if (cfg.focal === 'wavefront') {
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
    } else if (cfg.focal === 'terrain') {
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
    } else if (cfg.focal === 'orbits') {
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
  }`;
}

function renderShowcaseHtml(spec) {
  const isObsidian = spec.theme === 'obsidian';
  const bg = isObsidian ? '#0a0e14' : '#f4efe6';
  const surface = isObsidian ? '#121824' : '#ffffff';
  const surfaceAlt = isObsidian ? '#0f141e' : '#ebe4d6';
  const ink = isObsidian ? '#f4f0e8' : '#141920';
  const muted = isObsidian ? '#96a2b4' : '#505966';
  const line = isObsidian ? 'rgba(244, 240, 232, 0.14)' : 'rgba(20, 25, 32, 0.14)';
  const bandBg = '#0d1522';
  const bandInk = '#f4f0e8';
  const bandMuted = '#9eb0c4';
  const bandLine = 'rgba(244, 240, 232, 0.16)';
  const heroInk = '#f8f6f0';
  const heroMuted = 'rgba(248, 246, 240, 0.84)';
  const heroGlass = 'rgba(11, 20, 32, 0.68)';
  const heroGlassLine = 'rgba(248, 246, 240, 0.22)';
  const scrimStart = 'rgba(8, 15, 26, 0.82)';
  const scrimMid = 'rgba(8, 15, 26, 0.44)';
  const scrimEnd = 'rgba(8, 15, 26, 0.18)';
  const headerBg = isObsidian ? 'rgba(10, 14, 20, 0.84)' : 'rgba(244, 239, 230, 0.88)';
  const btnInk = isObsidian ? '#0a0e14' : '#f8f6f0';
  const modalBackdrop = 'rgba(7, 11, 18, 0.68)';

  const tags = [...new Set(spec.cards.map((c) => c.tag))];
  const safeCfg = JSON.stringify({
    focal: spec.focal,
    theme: 'obsidian',
    darkCanvas: true,
    accent: spec.accent,
    cards: spec.cards,
  }).replace(/</g, '\\u003c');

  const factsHtml = spec.meta.length
    ? `<section id="facts" class="facts-wrap" aria-label="Key figures"><div class="container"><dl class="facts-grid">${spec.meta
        .map(
          (m) =>
            `<div class="fact"><dt>${esc(m.label)}</dt><dd class="fact-val">${esc(m.value)}</dd>${
              m.note ? `<dd class="fact-note">${esc(m.note)}</dd>` : ''
            }</div>`,
        )
        .join('')}</dl></div></section>`
    : '';

  const heroNoteHtml = spec.heroNote
    ? `<aside class="hero-note" aria-label="Featured observation">
        <p class="note-cap">${esc(spec.heroNote.caption)}</p>
        <p class="note-stat">${esc(spec.heroNote.stat)}</p>
        ${spec.heroNote.detail ? `<p class="note-detail">${esc(spec.heroNote.detail)}</p>` : ''}
      </aside>`
    : '';

  const cardsSectionHtml = spec.cards.length
    ? `<section id="archive" class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <p class="eyebrow">FIELD INDEX</p>
              <h2>${esc(spec.storyTitle || 'Selected Dossiers')}</h2>
            </div>
            ${
              tags.length > 1
                ? `<div class="filters" role="group" aria-label="Filter items">
                    <button type="button" class="filter-btn" data-filter="all" aria-pressed="true">All (${spec.cards.length})</button>
                    ${tags
                      .map(
                        (t) =>
                          `<button type="button" class="filter-btn" data-filter="${esc(t)}" aria-pressed="false">${esc(t)}</button>`,
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
          <div class="card-grid" id="cardGrid">
            ${spec.cards
              .map(
                (c, i) => `<article class="card" data-tag="${esc(c.tag)}">
                  <div class="card-top">
                    <span class="card-tag">${esc(c.tag)}</span>
                    ${c.metric ? `<span class="card-metric">${esc(c.metric)}</span>` : ''}
                  </div>
                  <h3>${esc(c.title)}</h3>
                  <p class="card-sum">${esc(c.summary)}</p>
                  <button type="button" class="card-open" data-card-index="${i}">Inspect dossier</button>
                </article>`,
              )
              .join('')}
          </div>
        </div>
      </section>`
    : '';

  const chapterHtml = spec.chapter
    ? `<section id="atlas" class="band">
        <div class="container band-grid">
          <div class="band-copy">
            <p class="eyebrow">${esc(spec.chapter.eyebrow)}</p>
            <h2>${esc(spec.chapter.title)}</h2>
            <p class="band-body">${esc(spec.chapter.body)}</p>
            ${
              spec.chapter.points.length
                ? `<dl class="band-points">${spec.chapter.points
                    .map((p) => `<div><dt>${esc(p.label)}</dt><dd>${esc(p.value)}</dd></div>`)
                    .join('')}</dl>`
                : ''
            }
          </div>
          <figure class="band-figure" aria-label="Procedural telemetry diagram">
            <canvas id="focal"></canvas>
          </figure>
        </div>
      </section>`
    : '';

  const storyHtml =
    !spec.cards.length && (spec.storyTitle || spec.storyBody)
      ? `<section id="overview" class="section"><div class="container story-split"><h2>${esc(spec.storyTitle || 'Overview')}</h2><p>${esc(spec.storyBody)}</p></div></section>`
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
  --surface-alt: ${surfaceAlt};
  --ink: ${ink};
  --muted: ${muted};
  --line: ${line};
  --accent: ${spec.accent};
  --btn-ink: ${btnInk};
  --band-bg: ${bandBg};
  --band-ink: ${bandInk};
  --band-muted: ${bandMuted};
  --band-line: ${bandLine};
  --band-accent: ${isObsidian ? spec.accent : '#e8c468'};
  --hero-ink: ${heroInk};
  --hero-muted: ${heroMuted};
  --hero-glass: ${heroGlass};
  --hero-glass-line: ${heroGlassLine};
  --scrim-start: ${scrimStart};
  --scrim-mid: ${scrimMid};
  --scrim-end: ${scrimEnd};
  --header-bg: ${headerBg};
  --modal-backdrop: ${modalBackdrop};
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
.container { max-width: 1220px; margin: 0 auto; padding: 0 clamp(20px, 4vw, 44px); }
.site-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--header-bg);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--line);
}
.header-inner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  min-height: 64px;
}
.brand {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ink);
  text-decoration: none;
}
.nav { display: flex; align-items: center; gap: 20px; }
.nav a {
  font-size: 0.88rem;
  color: var(--muted);
  text-decoration: none;
  font-weight: 500;
}
.nav a:hover { color: var(--ink); }
.hero {
  position: relative;
  min-height: clamp(500px, 72vh, 700px);
  display: flex;
  align-items: flex-end;
  padding: clamp(44px, 7vw, 88px) 0;
  overflow: hidden;
  color: var(--hero-ink);
}
.hero-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.hero-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(96deg, var(--scrim-start) 0%, var(--scrim-mid) 56%, var(--scrim-end) 100%);
}
.hero-grid {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.65fr);
  gap: clamp(24px, 4vw, 56px);
  align-items: end;
}
.eyebrow {
  margin: 0 0 12px 0;
  font-family: var(--font-mono);
  font-size: 0.76rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--accent);
}
.hero h1 {
  margin: 0 0 16px 0;
  font-family: var(--font-display);
  font-weight: 500;
  font-size: clamp(2.4rem, 5.4vw, 4.6rem);
  line-height: 1.03;
  letter-spacing: -0.025em;
  max-width: 14ch;
  color: var(--hero-ink);
}
.hero-sub {
  margin: 0 0 26px 0;
  font-size: clamp(1rem, 1.35vw, 1.16rem);
  line-height: 1.58;
  color: var(--hero-muted);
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
  border: 1px solid transparent;
  transition: transform 160ms ease-out, opacity 160ms ease-out;
}
.btn:hover { transform: translateY(-1px); }
.btn-primary { background: var(--accent); color: var(--btn-ink); }
.btn-ghost { border-color: var(--hero-glass-line); color: var(--hero-ink); background: var(--hero-glass); }
.hero-note {
  background: var(--hero-glass);
  border: 1px solid var(--hero-glass-line);
  border-radius: 14px;
  padding: 20px 22px;
  backdrop-filter: blur(10px);
}
.note-cap {
  margin: 0 0 8px 0;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--hero-muted);
}
.note-stat {
  margin: 0 0 8px 0;
  font-family: var(--font-display);
  font-size: clamp(1.5rem, 2.4vw, 2.1rem);
  color: var(--hero-ink);
  font-variant-numeric: tabular-nums;
}
.note-detail { margin: 0; font-size: 0.9rem; line-height: 1.5; color: var(--hero-muted); }
.facts-wrap {
  background: var(--surface-alt);
  border-bottom: 1px solid var(--line);
  padding: 26px 0;
}
.facts-grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 18px 28px;
  font-variant-numeric: tabular-nums;
}
.fact dt {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 6px;
}
.fact-val { margin: 0; font-family: var(--font-display); font-size: 1.5rem; font-weight: 500; color: var(--ink); }
.fact-note { margin: 4px 0 0 0; font-size: 0.85rem; color: var(--muted); }
.section { padding: clamp(48px, 6vw, 84px) 0; }
.section-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 20px;
  margin-bottom: 28px;
}
.section h2, .band h2 {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 500;
  font-size: clamp(1.7rem, 3vw, 2.55rem);
  line-height: 1.12;
}
.filters { display: flex; flex-wrap: wrap; gap: 8px; }
.filter-btn {
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 140ms ease-out, opacity 140ms ease-out;
}
.filter-btn[aria-pressed="true"] { background: var(--accent); color: var(--btn-ink); border-color: var(--accent); }
.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 20px;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  transition: transform 160ms ease-out;
}
.card:hover { transform: translateY(-2px); }
.card[hidden] { display: none; }
.card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.card-tag { color: var(--accent); font-weight: 700; }
.card-metric { color: var(--muted); font-variant-numeric: tabular-nums; }
.card h3 { margin: 0; font-family: var(--font-display); font-weight: 500; font-size: 1.32rem; line-height: 1.2; }
.card-sum { margin: 0; font-size: 0.94rem; line-height: 1.58; color: var(--muted); flex: 1; }
.card-open {
  align-self: flex-start;
  margin-top: 4px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
}
.band {
  background: var(--band-bg);
  color: var(--band-ink);
  padding: clamp(52px, 6.5vw, 92px) 0;
  border-top: 1px solid var(--band-line);
  border-bottom: 1px solid var(--band-line);
}
.band-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: clamp(28px, 4.5vw, 56px);
  align-items: center;
}
.hero .eyebrow, .band .eyebrow { color: var(--band-accent); }
.band-copy { min-width: 0; }
.band-body { margin: 16px 0 24px 0; font-size: 1rem; line-height: 1.66; color: var(--band-muted); }
.band-points {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 14px 20px;
  padding-top: 18px;
  border-top: 1px solid var(--band-line);
}
.band-points dt {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--band-muted);
  margin-bottom: 4px;
}
.band-points dd { margin: 0; font-size: 0.96rem; font-weight: 600; color: var(--band-ink); }
.band-figure {
  margin: 0;
  aspect-ratio: 16 / 10;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--band-line);
}
.band-figure canvas { display: block; width: 100%; height: 100%; }
.story-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
  gap: 24px 48px;
}
.story-split p { margin: 0; color: var(--muted); line-height: 1.65; }
.site-footer {
  padding: 28px 0;
  border-top: 1px solid var(--line);
  font-family: var(--font-mono);
  font-size: 0.76rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
.footer-inner { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; }
dialog.dossier {
  max-width: 560px;
  width: calc(100% - 32px);
  padding: 28px;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}
dialog.dossier::backdrop { background: var(--modal-backdrop); }
.modal-head { display: flex; justify-content: space-between; align-items: start; gap: 16px; margin-bottom: 14px; }
.modal-head h3 { margin: 4px 0 0 0; font-family: var(--font-display); font-size: 1.6rem; font-weight: 500; }
.modal-close {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
}
.modal-body { margin: 0 0 18px 0; line-height: 1.62; color: var(--muted); }
.modal-specs {
  margin: 0;
  padding-top: 16px;
  border-top: 1px solid var(--line);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px 18px;
}
.modal-specs dt {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
.modal-specs dd { margin: 4px 0 0 0; font-weight: 600; font-variant-numeric: tabular-nums; }
a:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
@media (max-width: 860px) {
  .hero-grid, .band-grid, .story-split { grid-template-columns: 1fr; }
  .nav { gap: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .btn, .filter-btn, .card { transition: none; }
  .btn:hover, .card:hover { transform: none; }
}
</style>
</head>
<body>
<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="#top">${esc(spec.brand)}</a>
    <nav class="nav" aria-label="Primary">
      ${spec.meta.length ? '<a href="#facts">Figures</a>' : ''}
      ${spec.cards.length ? '<a href="#archive">Index</a>' : ''}
      ${spec.chapter ? '<a href="#atlas">Atlas</a>' : ''}
    </nav>
  </div>
</header>
<main id="top">
  <section class="hero">
    ${heroSceneSvg(spec.scene)}
    <div class="hero-scrim" aria-hidden="true"></div>
    <div class="container hero-grid">
      <div>
        ${spec.eyebrow ? `<p class="eyebrow">${esc(spec.eyebrow)}</p>` : ''}
        <h1>${esc(spec.title)}</h1>
        ${spec.subtitle ? `<p class="hero-sub">${esc(spec.subtitle)}</p>` : ''}
        ${
          spec.cta || spec.secondaryCta
            ? `<div class="actions">${
                spec.cta
                  ? `<a class="btn btn-primary" href="${spec.cards.length ? '#archive' : '#atlas'}">${esc(spec.cta)}</a>`
                  : ''
              }${spec.secondaryCta ? `<a class="btn btn-ghost" href="#atlas">${esc(spec.secondaryCta)}</a>` : ''}</div>`
            : ''
        }
      </div>
      ${heroNoteHtml}
    </div>
  </section>
  ${factsHtml}
  ${cardsSectionHtml}
  ${storyHtml}
  ${chapterHtml}
</main>
<footer class="site-footer">
  <div class="container footer-inner">
    <span>${esc(spec.brand)}</span>
    <span>FIELD SHOWCASE</span>
  </div>
</footer>
<dialog class="dossier" id="dossierDialog" aria-labelledby="dlgTitle">
  <div class="modal-head">
    <div>
      <p class="eyebrow" id="dlgTag"></p>
      <h3 id="dlgTitle"></h3>
    </div>
    <button type="button" class="modal-close" id="dlgClose">Close</button>
  </div>
  <p class="modal-body" id="dlgBody"></p>
  <dl class="modal-specs" id="dlgSpecs"></dl>
</dialog>
<script id="cfg" type="application/json">${safeCfg}</script>
<script>
(() => {
  const CFG = JSON.parse(document.getElementById('cfg').textContent);
  ${canvasDrawScript()}
  drawProcedural(document.getElementById('focal'), CFG);

  const buttons = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('.card');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.getAttribute('data-filter');
      buttons.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      cards.forEach((c) => {
        c.hidden = f !== 'all' && c.getAttribute('data-tag') !== f;
      });
    });
  });

  const dlg = document.getElementById('dossierDialog');
  const dlgTag = document.getElementById('dlgTag');
  const dlgTitle = document.getElementById('dlgTitle');
  const dlgBody = document.getElementById('dlgBody');
  const dlgSpecs = document.getElementById('dlgSpecs');
  const dlgClose = document.getElementById('dlgClose');

  document.querySelectorAll('.card-open').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = CFG.cards[Number(btn.getAttribute('data-card-index'))];
      if (!item || !dlg) return;
      dlgTag.textContent = item.tag + (item.metric ? ' | ' + item.metric : '');
      dlgTitle.textContent = item.title;
      dlgBody.textContent = item.detail || item.summary;
      dlgSpecs.replaceChildren();
      (item.specs || []).forEach((s) => {
        const wrap = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = s.label;
        const dd = document.createElement('dd');
        dd.textContent = s.value;
        wrap.append(dt, dd);
        dlgSpecs.append(wrap);
      });
      if (typeof dlg.showModal === 'function') dlg.showModal();
    });
  });

  if (dlgClose && dlg) {
    dlgClose.addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }
})();
</script>
</body>
</html>
`;
}

export function renderHtml(spec) {
  if (spec.mode === 'showcase') return renderShowcaseHtml(spec);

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
  ${canvasDrawScript()}
  drawProcedural(document.getElementById('focal'), CFG);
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
    `${JSON.stringify({ ok: true, output: outPath, mode: spec.mode, theme: spec.theme, focal: spec.focal })}\n`,
  );
}
