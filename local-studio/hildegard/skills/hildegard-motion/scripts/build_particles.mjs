#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Build a deterministic, zero-CDN 3D bioluminescent particle-morphing showcase
// (window.renderAt) from a compact JSON spec, ready for render_web.mjs.
//
//   node build_particles.mjs spec.json out.html

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SHAPES = new Set(['jellyfish', 'manta', 'nautilus', 'seahorse', 'galaxy', 'lotus', 'torus']);

function fail(msg) {
  process.stderr.write(`build_particles.mjs: ${msg}\n`);
  process.exit(1);
}

function num(v, name, lo, hi, integer = false) {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${name} must be a finite number`);
  if (integer && !Number.isInteger(v)) fail(`${name} must be an integer`);
  if (v < lo || v > hi) fail(`${name} must be between ${lo} and ${hi}`);
  return v;
}

function str(v, name, maxLen = 80, required = false) {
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
  const sizeStr = String(raw.size ?? '1280x720');
  const m = /^(\d+)x(\d+)$/i.exec(sizeStr);
  if (!m) fail('size must be WxH (for example 1280x720 or 1080x1920)');
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width < 320 || height < 320 || width > 3840 || height > 3840 || width % 2 || height % 2) {
    fail('size dimensions must be even integers between 320 and 3840');
  }
  const fps = num(raw.fps ?? 30, 'fps', 1, 120, true);
  const particles = num(raw.particles ?? 9000, 'particles', 1000, 20000, true);
  const labelTop = str(raw.label ?? 'BIOLUMINESCENT ATLAS', 'label', 48);

  if (!Array.isArray(raw.forms) || raw.forms.length === 0 || raw.forms.length > 8) {
    fail('forms must be an array of 1 to 8 items');
  }
  let totalSeconds = 0;
  const forms = raw.forms.map((f, i) => {
    if (!f || typeof f !== 'object' || Array.isArray(f)) fail(`forms[${i}] must be an object`);
    const shape = str(f.shape ?? 'jellyfish', `forms[${i}].shape`, 24);
    if (!SHAPES.has(shape)) fail(`forms[${i}].shape must be one of ${[...SHAPES].join(', ')}`);
    const name = str(f.name ?? shape, `forms[${i}].name`, 40, true);
    const subtitle = str(f.subtitle ?? '', `forms[${i}].subtitle`, 64);
    const color = str(f.color ?? '#ff9e5e', `forms[${i}].color`, 16);
    const accent = str(f.accent ?? '#ff4d6d', `forms[${i}].accent`, 16);
    if (!HEX_RE.test(color)) fail(`forms[${i}].color must be a hex color`);
    if (!HEX_RE.test(accent)) fail(`forms[${i}].accent must be a hex color`);
    const hold = num(f.hold ?? 2.2, `forms[${i}].hold`, 0.8, 12.0);
    const morph = i < raw.forms.length - 1 ? num(f.morph ?? 1.4, `forms[${i}].morph`, 0.5, 4.0) : 0;
    totalSeconds += hold + morph;
    return { shape, name, subtitle, color, accent, hold, morph };
  });

  return { width, height, fps, particles, labelTop, totalSeconds: Number(totalSeconds.toFixed(3)), forms };
}

export function renderHtml(spec) {
  const safeJson = JSON.stringify(spec).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${spec.labelTop.replace(/[<>&"]/g, '')}</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #040914; }
  canvas { display: block; width: 100vw; height: 100vh; }
</style>
</head>
<body>
<canvas id="c" width="${spec.width}" height="${spec.height}"></canvas>
<script id="spec" type="application/json">${safeJson}</script>
<script>
(() => {
  const SPEC = JSON.parse(document.getElementById('spec').textContent);
  const canvas = document.getElementById('c');
  window.__hildegardCanvas = canvas;
  const ctx = canvas.getContext('2d');
  const W = SPEC.width;
  const H = SPEC.height;
  const N = SPEC.particles;
  const SCALE = Math.min(W, H) * 0.34;

  function mulberry32(a) {
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex) {
    const v = parseInt(hex.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  // Pre-render 4 glowing radial sprite variants for fast luminous additive blitting.
  function makeSprite(r, g, b) {
    const sc = document.createElement('canvas');
    sc.width = 32;
    sc.height = 32;
    const sctx = sc.getContext('2d');
    const grd = sctx.createRadialGradient(16, 16, 0.5, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.25, 'rgba(' + r + ',' + g + ',' + b + ',0.78)');
    grd.addColorStop(0.65, 'rgba(' + r + ',' + g + ',' + b + ',0.22)');
    grd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    sctx.fillStyle = grd;
    sctx.fillRect(0, 0, 32, 32);
    return sc;
  }

  function sampleShape(shape, seed) {
    const rnd = mulberry32(seed);
    const pts = new Float32Array(N * 3);
    const weight = new Float32Array(N); // 0..1 color blend between primary and accent
    for (let i = 0; i < N; i++) {
      let x = 0, y = 0, z = 0, w = rnd();
      if (shape === 'jellyfish') {
        if (i < N * 0.54) {
          // Ribbed translucent bell dome
          const u = Math.pow(rnd(), 0.72) * Math.PI * 0.56;
          const rib = Math.floor(rnd() * 24);
          const v = (rib / 24) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
          const r = Math.sin(u) * (0.92 + 0.06 * Math.sin(v * 12));
          x = r * Math.cos(v);
          z = r * Math.sin(v);
          y = 0.58 * Math.cos(u) + 0.16;
          w = u / (Math.PI * 0.56);
        } else {
          // 16 flowing sinusoidal oral arms & trailing tentacles
          const arm = i % 16;
          const s = rnd();
          const ang = (arm / 16) * Math.PI * 2;
          const rad = (arm < 6 ? 0.25 : 0.62) * (1 - s * 0.35);
          x = Math.cos(ang) * rad + 0.18 * Math.sin(s * 6.5 + arm) * s;
          z = Math.sin(ang) * rad + 0.18 * Math.cos(s * 5.2 + arm * 1.3) * s;
          y = 0.12 - s * 1.48;
          w = 0.45 + 0.55 * s;
        }
      } else if (shape === 'manta') {
        if (i < N * 0.88) {
          // Graceful sweeping manta ray wings with curved tips & ribbed gill contours
          const u = (rnd() - 0.5) * 2.0; // wingspan -1..1
          const span = Math.abs(u);
          const sweep = Math.pow(span, 1.35) * 0.55;
          const chord = Math.max(0.05, (1.0 - span * 0.88) * 0.92);
          const v = (rnd() - 0.5) * 2.0;
          const zz = v * chord * 0.55 - sweep + 0.18;
          const rib = (Math.floor(span * 14) % 2 === 0) ? 1.0 : 0.96;
          const lift = 0.24 * Math.sin(span * Math.PI * 0.9) - 0.12 * span * span;
          const thick = (1 - Math.abs(v)) * (1 - span * 0.8) * 0.08;
          x = u * 1.48 * rib;
          y = lift + (rnd() - 0.5) * thick;
          z = zz;
          w = span;
        } else {
          // Slender whip tail anchored seamlessly to central spine
          const s = rnd();
          x = 0.09 * Math.sin(s * 4.5) * s;
          y = -0.02 - 0.12 * s;
          z = -0.32 - s * 1.15;
          w = 0.65 + 0.35 * s;
        }
      } else if (shape === 'nautilus') {
        // 3D logarithmic golden spiral shell with chamber septa ribs
        const theta = Math.pow(rnd(), 0.75) * Math.PI * 5.2;
        const rCenter = 0.045 * Math.exp(0.215 * theta);
        const tubeR = rCenter * 0.42;
        const phi = rnd() * Math.PI * 2;
        const septa = (Math.floor(theta * 3.8) % 2 === 0) ? 1.0 : 0.94;
        const rr = (rCenter + tubeR * Math.cos(phi)) * septa;
        x = rr * Math.cos(theta) - 0.18;
        y = rr * Math.sin(theta) + 0.06;
        z = tubeR * Math.sin(phi) * 0.88;
        w = theta / (Math.PI * 5.2);
      } else if (shape === 'seahorse') {
        const s = rnd();
        if (i < N * 0.82) {
          // S-curved armored spine + coiled tail
          let cx, cy, rad;
          if (s < 0.25) {
            const u = s / 0.25;
            cx = -0.22 + u * 0.36;
            cy = 0.82 - u * 0.22;
            rad = 0.07 + 0.12 * Math.sin(u * Math.PI);
          } else if (s < 0.68) {
            const u = (s - 0.25) / 0.43;
            cx = 0.14 - 0.26 * Math.sin(u * Math.PI);
            cy = 0.6 - u * 0.96;
            rad = 0.19 * Math.sin(u * Math.PI * 0.85 + 0.25);
          } else {
            const u = (s - 0.68) / 0.32;
            const ang = u * Math.PI * 2.1;
            const tr = 0.22 * (1 - u * 0.68);
            cx = 0.06 + Math.cos(ang) * tr;
            cy = -0.58 + Math.sin(ang) * tr;
            rad = 0.08 * (1 - u * 0.7);
          }
          const phi = rnd() * Math.PI * 2;
          x = cx + Math.cos(phi) * rad;
          y = cy + (rnd() - 0.5) * 0.03;
          z = Math.sin(phi) * rad * 0.72;
          w = s;
        } else {
          // Translucent dorsal fin fan
          const u = rnd();
          const v = rnd();
          x = 0.18 + u * 0.28;
          y = 0.05 + (v - 0.5) * 0.48;
          z = (rnd() - 0.5) * 0.06;
          w = 0.2;
        }
      } else if (shape === 'galaxy') {
        const arm = i % 4;
        const r = Math.pow(rnd(), 0.68) * 1.25;
        const ang = (arm / 4) * Math.PI * 2 + r * 3.1 + (rnd() - 0.5) * (0.45 / (r + 0.35));
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
        y = (rnd() - 0.5) * 0.24 * Math.exp(-r * 1.4);
        w = r / 1.25;
      } else if (shape === 'lotus') {
        const layer = i % 4;
        const petal = Math.floor(rnd() * (6 + layer * 2));
        const u = rnd();
        const v = (rnd() - 0.5) * 2;
        const ang = (petal / (6 + layer * 2)) * Math.PI * 2 + layer * 0.38;
        const reach = (0.28 + layer * 0.24) * u;
        const lift = Math.sin(u * Math.PI * 0.75) * (0.58 - layer * 0.1) + 0.12 * u * u;
        const spread = v * 0.16 * Math.sin(u * Math.PI);
        x = Math.cos(ang) * reach - Math.sin(ang) * spread;
        z = Math.sin(ang) * reach + Math.cos(ang) * spread;
        y = lift - 0.24;
        w = (layer + u) / 4;
      } else {
        // Braided (3,5) torus knot
        const t = rnd() * Math.PI * 2;
        const phi = rnd() * Math.PI * 2;
        const r = 0.72 + 0.28 * Math.cos(5 * t);
        const cx = r * Math.cos(3 * t);
        const cy = 0.34 * Math.sin(5 * t);
        const cz = r * Math.sin(3 * t);
        const tube = 0.12 * Math.sqrt(rnd());
        x = cx + tube * Math.cos(phi);
        y = cy + tube * Math.sin(phi);
        z = cz + tube * Math.cos(phi + 1.1);
        w = (Math.sin(3 * t) + 1) * 0.5;
      }
      pts[i * 3] = x;
      pts[i * 3 + 1] = y;
      pts[i * 3 + 2] = z;
      weight[i] = w;
    }
    return { pts, weight };
  }

  // Pre-sample every form & pre-render its glow sprites.
  const formData = SPEC.forms.map((f, idx) => {
    const geom = sampleShape(f.shape, 9001 + idx * 7919);
    const c1 = hexToRgb(f.color);
    const c2 = hexToRgb(f.accent);
    const sprites = [
      makeSprite(c1[0], c1[1], c1[2]),
      makeSprite(Math.round((c1[0] + c2[0]) * 0.5), Math.round((c1[1] + c2[1]) * 0.5), Math.round((c1[2] + c2[2]) * 0.5)),
      makeSprite(c2[0], c2[1], c2[2]),
    ];
    return { meta: f, geom, sprites };
  });

  // Deterministic ambient plankton specks
  const rndBg = mulberry32(424242);
  const dust = Array.from({ length: 140 }, () => ({
    x: rndBg(),
    y: rndBg(),
    r: 0.7 + rndBg() * 1.8,
    a: 0.08 + rndBg() * 0.22,
    sp: 0.015 + rndBg() * 0.03,
  }));

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smoothstep = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };

  function drawAbyss(t, tintRgb) {
    const grd = ctx.createRadialGradient(W * 0.5, H * 0.44, Math.min(W, H) * 0.05, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    grd.addColorStop(0, 'rgb(' + Math.round(8 + tintRgb[0] * 0.07) + ',' + Math.round(18 + tintRgb[1] * 0.08) + ',' + Math.round(32 + tintRgb[2] * 0.1) + ')');
    grd.addColorStop(0.55, '#060c18');
    grd.addColorStop(1, '#02050b');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    // Soft feathered volumetric underwater god-rays (smooth horizontal bell falloff, no hard polygon edges)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 5; r++) {
      const rx = W * (0.16 + r * 0.17 + 0.025 * Math.sin(t * 0.4 + r * 1.7));
      const rw = W * (0.14 + 0.03 * Math.sin(r * 2.1));
      ctx.save();
      ctx.translate(rx, 0);
      ctx.rotate(-0.14);
      const beam = ctx.createLinearGradient(-rw, 0, rw, 0);
      const col = Math.round(95 + tintRgb[0] * 0.35) + ',' + Math.round(165 + tintRgb[1] * 0.35) + ',' + Math.round(215 + tintRgb[2] * 0.2);
      beam.addColorStop(0, 'rgba(' + col + ',0)');
      beam.addColorStop(0.5, 'rgba(' + col + ',0.065)');
      beam.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = beam;
      ctx.fillRect(-rw, -40, rw * 2, H * 1.15);
      ctx.restore();
    }
    // Soft bioluminescent aura halo behind the active 3D sculpture
    const aura = ctx.createRadialGradient(W * 0.5, H * 0.48, 8, W * 0.5, H * 0.48, Math.min(W, H) * 0.46);
    aura.addColorStop(0, 'rgba(' + Math.round(tintRgb[0]) + ',' + Math.round(tintRgb[1]) + ',' + Math.round(tintRgb[2]) + ',0.16)');
    aura.addColorStop(0.5, 'rgba(' + Math.round(tintRgb[0]) + ',' + Math.round(tintRgb[1]) + ',' + Math.round(tintRgb[2]) + ',0.04)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // Drifting ambient abyss plankton
    ctx.save();
    for (const d of dust) {
      const py = (d.y - t * d.sp + 10) % 1;
      const px = (d.x + 0.015 * Math.sin(t * 0.5 + d.y * 12) + 1) % 1;
      ctx.fillStyle = 'rgba(180,220,255,' + d.a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(px * W, py * H, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function resolveTimeline(t) {
    let cursor = 0;
    for (let i = 0; i < formData.length; i++) {
      const f = formData[i].meta;
      if (t <= cursor + f.hold || i === formData.length - 1) {
        return { a: i, b: i, morph: 0, localT: t - cursor };
      }
      cursor += f.hold;
      if (t < cursor + f.morph) {
        return { a: i, b: i + 1, morph: smoothstep((t - cursor) / f.morph), localT: t - cursor };
      }
      cursor += f.morph;
    }
    return { a: formData.length - 1, b: formData.length - 1, morph: 0, localT: 0 };
  }

  window.renderAt = function renderAt(t) {
    const clampedT = Math.max(0, Math.min(SPEC.totalSeconds, t));
    const st = resolveTimeline(clampedT);
    const fa = formData[st.a];
    const fb = formData[st.b];
    const m = st.morph;

    const cA = hexToRgb(fa.meta.color);
    const cB = hexToRgb(fb.meta.color);
    const tint = [
      cA[0] + (cB[0] - cA[0]) * m,
      cA[1] + (cB[1] - cA[1]) * m,
      cA[2] + (cB[2] - cA[2]) * m,
    ];
    drawAbyss(clampedT, tint);

    const yaw = clampedT * 0.42 + 0.35;
    const pitch = 0.22 * Math.sin(clampedT * 0.35) + 0.14;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const burst = Math.sin(Math.PI * m);
    const pulse = 1 + 0.035 * Math.sin(clampedT * 2.2);

    const ptsA = fa.geom.pts;
    const ptsB = fb.geom.pts;
    const wA = fa.geom.weight;
    const wB = fb.geom.weight;
    const spr = m < 0.5 ? fa.sprites : fb.sprites;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cx = W * 0.5;
    const cy = H * 0.49;

    for (let i = 0; i < N; i++) {
      const i3 = i * 3;
      let x = ptsA[i3] + (ptsB[i3] - ptsA[i3]) * m;
      let y = ptsA[i3 + 1] + (ptsB[i3 + 1] - ptsA[i3 + 1]) * m;
      let z = ptsA[i3 + 2] + (ptsB[i3 + 2] - ptsA[i3 + 2]) * m;

      // Gentle living organic undulation + curl-noise scatter during morph
      const wave = 0.035 * Math.sin(clampedT * 2.4 + y * 3.5 + i * 0.01);
      x = x * pulse + wave;
      if (burst > 0.001) {
        const swirl = 0.82 * burst;
        const cxn = Math.sin(y * 3.1 + clampedT * 2.0) - Math.cos(z * 2.7 - i * 0.004);
        const cyn = Math.sin(z * 2.9 + clampedT * 1.7) - Math.cos(x * 3.3 + i * 0.003);
        const czn = Math.sin(x * 2.6 - clampedT * 2.1) - Math.cos(y * 3.0 - i * 0.005);
        x += cxn * swirl;
        y += cyn * swirl;
        z += czn * swirl;
      }

      // 3D camera rotation (yaw + pitch)
      const rx = x * cosY - z * sinY;
      const rz1 = x * sinY + z * cosY;
      const ry = y * cosP - rz1 * sinP;
      const rz = y * sinP + rz1 * cosP;

      const camZ = 3.45 - rz;
      if (camZ < 0.6) continue;
      const persp = 2.65 / camZ;
      const sx = cx + rx * SCALE * persp;
      const sy = cy - ry * SCALE * persp;
      if (sx < -24 || sx > W + 24 || sy < -24 || sy > H + 24) continue;

      const depthAlpha = clamp01((persp - 0.48) * 1.15) * (0.58 + 0.36 * (1 - burst * 0.22));
      const sz = Math.max(3.2, (5.4 + (i % 5) * 1.35) * persp);
      const wb = wA[i] + (wB[i] - wA[i]) * m;
      const spIdx = wb < 0.35 ? 0 : wb < 0.72 ? 1 : 2;
      ctx.globalAlpha = depthAlpha;
      ctx.drawImage(spr[spIdx], sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }
    ctx.restore();

    // Whisper-quiet editorial UI chrome + bottom-left serif species title
    const padX = Math.round(W * 0.055);
    const padY = Math.round(H * 0.065);
    ctx.save();
    ctx.font = '600 ' + Math.round(H * 0.016) + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(225,238,255,0.42)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(SPEC.labelTop.toUpperCase(), padX, padY);

    ctx.textAlign = 'right';
    const activeIdx = m < 0.5 ? st.a : st.b;
    ctx.fillText(
      String(activeIdx + 1).padStart(2, '0') + ' / ' + String(formData.length).padStart(2, '0'),
      W - padX,
      padY
    );

    const titleAlpha = m === 0 ? 1 : Math.abs(m - 0.5) * 2;
    const activeMeta = m < 0.5 ? fa.meta : fb.meta;
    ctx.globalAlpha = clamp01(titleAlpha);
    ctx.font = '400 ' + Math.round(H * 0.064) + 'px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(248,250,255,0.94)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(activeMeta.name, padX, H - padY - (activeMeta.subtitle ? Math.round(H * 0.032) : 0));
    if (activeMeta.subtitle) {
      ctx.font = '500 ' + Math.round(H * 0.017) + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(210,228,248,0.62)';
      ctx.fillText(activeMeta.subtitle.toUpperCase(), padX, H - padY);
    }
    ctx.restore();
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
    process.stderr.write('usage: node build_particles.mjs spec.json out.html\n');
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
    `${JSON.stringify({ ok: true, html: outPath, width: spec.width, height: spec.height, fps: spec.fps, seconds: spec.totalSeconds, forms: spec.forms.length })}\n`,
  );
}
