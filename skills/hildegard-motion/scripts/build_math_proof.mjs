#!/usr/bin/env node
// Deterministic 60fps HTML5/Canvas math, physics & linear-transform explainer builder for Hildegard.
// Built for 3Blue1Brown, Physics and Animation, and Rational Animations style visual proofs.
// Supports deterministic ?t=<seconds> frame capture for render_web.mjs.
//
//   node build_math_proof.mjs proof.json out.html
//   node build_math_proof.mjs --demo out.html
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEMO_PROOF_SPEC = {
  title: 'Linear Transformation & Eigenvectors',
  subtitle: 'Watch basis vectors i-hat and j-hat shear while eigenvectors stay on their span',
  duration_s: 10,
  width: 1920,
  height: 1080,
  matrix: [
    [1.6, 0.7],
    [0.0, 1.1],
  ],
  transform_start_t: 1.8,
  transform_end_t: 6.2,
  vectors: [
    { label: 'i-hat (eigenvector, lambda = 1.6)', x: 1, y: 0, color: '#58c4dd' },
    { label: 'j-hat', x: 0, y: 1, color: '#fc6255' },
    { label: 'v = (1, 1)', x: 1, y: 1, color: '#ffff00' },
  ],
  curve: {
    label: 'y = sin(x)',
    color: '#83c167',
    kind: 'sin',
    start_t: 5.5,
    end_t: 8.5,
  },
  steps: [
    { start_t: 0, end_t: 2.0, equation: 'T(x) = A x', note: 'Start with the standard orthonormal grid' },
    {
      start_t: 2.0,
      end_t: 6.5,
      equation: 'A = [[1.6, 0.7], [0.0, 1.1]]',
      note: 'Apply the linear shear smoothly across the plane',
    },
    {
      start_t: 6.5,
      end_t: 10.0,
      equation: 'A v = lambda v',
      note: 'Vectors along the horizontal axis scale cleanly without rotating',
    },
  ],
};

function escapeJsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function buildMathProofHtml(rawSpec) {
  const spec = {
    title: rawSpec.title ?? 'Visual Proof',
    subtitle: rawSpec.subtitle ?? '',
    duration_s: Number(rawSpec.duration_s ?? 10),
    width: Number(rawSpec.width ?? 1920),
    height: Number(rawSpec.height ?? 1080),
    matrix: rawSpec.matrix ?? [
      [1.5, 0.5],
      [0, 1],
    ],
    transform_start_t: Number(rawSpec.transform_start_t ?? 1.5),
    transform_end_t: Number(rawSpec.transform_end_t ?? 6.0),
    vectors: rawSpec.vectors ?? [],
    curve: rawSpec.curve ?? null,
    steps: rawSpec.steps ?? [],
  };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${spec.title.replace(/[<>&"]/g, '')}</title>
<style>
:root {
  --bg: #0c1017;
  --grid-dim: rgba(88, 196, 221, 0.14);
  --grid-live: rgba(88, 196, 221, 0.45);
  --axis: #e2e8f0;
  --ink: #f8fafc;
  --muted: #94a3b8;
  --accent: #58c4dd;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg);
  color: var(--ink);
  font-family: "CMU Serif", Georgia, serif;
}
canvas {
  display: block;
  width: 100vw;
  height: 100vh;
  object-fit: contain;
}
</style>
</head>
<body>
<canvas id="stage" width="${spec.width}" height="${spec.height}"></canvas>
<script>
const SPEC = ${escapeJsonForScript(spec)};
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const W = SPEC.width;
const H = SPEC.height;
const CX = W * 0.5;
const CY = H * 0.54;
const UNIT = 105;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function smooth(u) { return u * u * (3 - 2 * u); }

function currentMatrix(t) {
  const u = smooth(clamp((t - SPEC.transform_start_t) / Math.max(0.1, SPEC.transform_end_t - SPEC.transform_start_t), 0, 1));
  const A = SPEC.matrix;
  return [
    [1 + (A[0][0] - 1) * u, A[0][1] * u],
    [A[1][0] * u, 1 + (A[1][1] - 1) * u],
  ];
}

function toScreen(x, y, M) {
  const tx = M ? M[0][0] * x + M[0][1] * y : x;
  const ty = M ? M[1][0] * x + M[1][1] * y : y;
  return [CX + tx * UNIT, CY - ty * UNIT];
}

function drawGrid(M, color, lineWidth, range) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  for (let i = -range; i <= range; i++) {
    const a = toScreen(i, -range, M);
    const b = toScreen(i, range, M);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    const c = toScreen(-range, i, M);
    const d = toScreen(range, i, M);
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
  }
  ctx.restore();
}

function drawArrow(x0, y0, x1, y1, color, width, label) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  const ang = Math.atan2(y1 - y0, x1 - x0);
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(-16, -9);
  ctx.lineTo(-12, 0);
  ctx.lineTo(-16, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (label) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(label, x1 + 14, y1 - 12);
    ctx.restore();
  }
}

function drawCurve(t, M) {
  const c = SPEC.curve;
  if (!c) return;
  const p = clamp((t - c.start_t) / Math.max(0.1, c.end_t - c.start_t), 0, 1);
  if (p <= 0) return;
  ctx.save();
  ctx.strokeStyle = c.color || '#83c167';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  const xMin = -5, xMax = -5 + 10 * smooth(p);
  let first = true;
  for (let x = xMin; x <= xMax; x += 0.05) {
    const y = c.kind === 'cos' ? Math.cos(x) : c.kind === 'quad' ? 0.15 * x * x : Math.sin(x);
    const pt = toScreen(x, y, M);
    if (first) { ctx.moveTo(pt[0], pt[1]); first = false; }
    else ctx.lineTo(pt[0], pt[1]);
  }
  ctx.stroke();
  ctx.restore();
}

function drawHud(t) {
  ctx.save();
  // Header
  ctx.fillStyle = 'rgba(12, 16, 23, 0.88)';
  ctx.fillRect(0, 0, W, 132);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText(SPEC.title, 64, 66);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px system-ui, sans-serif';
  ctx.fillText(SPEC.subtitle, 64, 104);

  // Active equation pill
  const step = SPEC.steps.find((s) => t >= s.start_t && t <= s.end_t) || SPEC.steps[SPEC.steps.length - 1];
  if (step) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = 'rgba(88, 196, 221, 0.45)';
    ctx.lineWidth = 2;
    ctx.fillRect(64, H - 134, W - 128, 92);
    ctx.strokeRect(64, H - 134, W - 128, 92);
    ctx.fillStyle = '#58c4dd';
    ctx.font = '700 30px "Fira Code", monospace';
    ctx.fillText(step.equation, 96, H - 82);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText(step.note, 96, H - 52);
  }
  ctx.restore();
}

function render(t) {
  const clamped = clamp(Number(t) || 0, 0, SPEC.duration_s);
  ctx.fillStyle = '#0c1017';
  ctx.fillRect(0, 0, W, H);

  const M = currentMatrix(clamped);
  // Static reference grid behind transforming plane
  drawGrid(null, 'rgba(148, 163, 184, 0.10)', 1.5, 9);
  drawGrid(M, 'rgba(88, 196, 221, 0.34)', 2, 7);

  // Main axes
  const o = toScreen(0, 0, M);
  ctx.save();
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 2.5;
  const xl = toScreen(-8, 0, M), xr = toScreen(8, 0, M);
  const yb = toScreen(0, -6, M), yt = toScreen(0, 6, M);
  ctx.beginPath(); ctx.moveTo(xl[0], xl[1]); ctx.lineTo(xr[0], xr[1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(yb[0], yb[1]); ctx.lineTo(yt[0], yt[1]); ctx.stroke();
  ctx.restore();

  drawCurve(clamped, M);

  for (const v of SPEC.vectors) {
    const tip = toScreen(v.x, v.y, M);
    drawArrow(o[0], o[1], tip[0], tip[1], v.color || '#ffff00', 5, v.label);
  }

  drawHud(clamped);
}

let rafId = null;
window.render = (t) => {
  if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  render(t);
};
window.__HILDEGARD_DURATION__ = SPEC.duration_s;

const params = new URLSearchParams(location.search);
if (params.has('t')) {
  render(parseFloat(params.get('t')) || 0);
} else {
  const start = performance.now();
  function tick(now) {
    const t = ((now - start) / 1000) % SPEC.duration_s;
    render(t);
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);
}
</script>
</body>
</html>
`;
}

function cliMain(argv) {
  if (argv.includes('--help') || argv.includes('-h') || argv.length < 2) {
    process.stderr.write('usage: node build_math_proof.mjs (<spec.json> | --demo) <out.html>\n');
    return argv.includes('--help') || argv.includes('-h') ? 0 : 2;
  }
  const spec = argv[0] === '--demo' ? DEMO_PROOF_SPEC : JSON.parse(readFileSync(argv[0], 'utf8'));
  const html = buildMathProofHtml(spec);
  writeFileSync(argv[1], html, 'utf8');
  process.stdout.write(
    `${JSON.stringify({ ok: true, out: argv[1], title: spec.title, duration_s: spec.duration_s })}\n`,
  );
  return 0;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return fileURLToPath(import.meta.url) === resolve(process.argv[1]);
  }
}

if (isMainModule()) {
  process.exitCode = cliMain(process.argv.slice(2));
}
