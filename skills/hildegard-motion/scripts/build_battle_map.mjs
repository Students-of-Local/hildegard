#!/usr/bin/env node
// Deterministic 60fps HTML5/Canvas tactical battle & geopolitical map animation builder for Hildegard.
// Built for Kings and Generals, HistoryMarche, Epic History TV, and OverSimplified style animated battle maps.
// Renders smoothly in browser and supports deterministic ?t=<seconds> frame capture for render_web.mjs.
//
//   node build_battle_map.mjs battle.json out.html
//   node build_battle_map.mjs --demo out.html
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEMO_BATTLE_SPEC = {
  title: 'Battle of Cannae',
  subtitle: '2 August 216 BCE - Double Envelopment',
  duration_s: 12,
  theme: 'parchment', // 'parchment' | 'slate'
  width: 1920,
  height: 1080,
  factions: {
    rome: { name: 'Roman Republic', color: '#b8322a', ink: '#fff7f5', strength: 86000 },
    carthage: { name: 'Carthage', color: '#1f5e7a', ink: '#f2faff', strength: 50000 },
  },
  rivers: [
    {
      name: 'Aufidus River',
      points: [
        [120, 260],
        [580, 210],
        [1080, 270],
        [1640, 200],
        [1900, 170],
      ],
    },
  ],
  landmarks: [
    { name: 'Cannae', x: 1480, y: 310 },
    { name: 'Roman Camp', x: 340, y: 780 },
  ],
  units: [
    {
      id: 'roman-center',
      faction: 'rome',
      type: 'infantry',
      label: 'Legions',
      keyframes: [
        { t: 0, x: 960, y: 760, angle: -90, scale: 1.35 },
        { t: 4.5, x: 960, y: 540, angle: -90, scale: 1.35 },
        { t: 9.0, x: 960, y: 470, angle: -90, scale: 1.15 },
      ],
    },
    {
      id: 'carthage-center',
      faction: 'carthage',
      type: 'infantry',
      label: 'Gaul & Iberian Center',
      keyframes: [
        { t: 0, x: 960, y: 420, angle: 90, scale: 1.25 },
        { t: 4.5, x: 960, y: 370, angle: 90, scale: 1.2 },
        { t: 9.0, x: 960, y: 360, angle: 90, scale: 1.15 },
      ],
    },
    {
      id: 'african-left',
      faction: 'carthage',
      type: 'infantry',
      label: 'African Heavy',
      keyframes: [
        { t: 0, x: 640, y: 400, angle: 90, scale: 1.0 },
        { t: 4.5, x: 650, y: 490, angle: 45, scale: 1.0 },
        { t: 8.5, x: 750, y: 520, angle: 0, scale: 1.0 },
      ],
    },
    {
      id: 'african-right',
      faction: 'carthage',
      type: 'infantry',
      label: 'African Heavy',
      keyframes: [
        { t: 0, x: 1280, y: 400, angle: 90, scale: 1.0 },
        { t: 4.5, x: 1270, y: 490, angle: 135, scale: 1.0 },
        { t: 8.5, x: 1170, y: 520, angle: 180, scale: 1.0 },
      ],
    },
    {
      id: 'hasdrubal-cav',
      faction: 'carthage',
      type: 'cavalry',
      label: 'Hasdrubal Cavalry',
      keyframes: [
        { t: 0, x: 430, y: 440, angle: 90, scale: 0.95 },
        { t: 3.5, x: 450, y: 780, angle: 45, scale: 0.95 },
        { t: 7.5, x: 960, y: 690, angle: -90, scale: 1.0 },
        { t: 10.5, x: 960, y: 615, angle: -90, scale: 1.0 },
      ],
    },
  ],
  arrows: [
    {
      faction: 'carthage',
      start_t: 3.0,
      end_t: 8.0,
      points: [
        [650, 460],
        [670, 560],
        [790, 540],
      ],
    },
    {
      faction: 'carthage',
      start_t: 3.0,
      end_t: 8.0,
      points: [
        [1270, 460],
        [1250, 560],
        [1130, 540],
      ],
    },
    {
      faction: 'carthage',
      start_t: 4.0,
      end_t: 9.5,
      points: [
        [450, 780],
        [720, 860],
        [960, 680],
      ],
    },
  ],
  clashes: [
    { x: 960, y: 455, start_t: 4.2, end_t: 11.5 },
    { x: 810, y: 520, start_t: 7.2, end_t: 11.5 },
    { x: 1110, y: 520, start_t: 7.2, end_t: 11.5 },
    { x: 960, y: 590, start_t: 8.8, end_t: 11.5 },
  ],
  phases: [
    { start_t: 0, end_t: 4.0, caption: "Phase 1: Roman legions drive into Hannibal's bowed center" },
    { start_t: 4.0, end_t: 8.0, caption: 'Phase 2: African columns wheel inward onto the Roman flanks' },
    {
      start_t: 8.0,
      end_t: 12.0,
      caption: "Phase 3: Hasdrubal's cavalry seals the rear — double envelopment",
    },
  ],
};

function escapeJsonForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function buildBattleMapHtml(rawSpec) {
  const spec = {
    title: rawSpec.title ?? 'Tactical Battle Map',
    subtitle: rawSpec.subtitle ?? '',
    duration_s: Number(rawSpec.duration_s ?? 12),
    theme: rawSpec.theme === 'slate' ? 'slate' : 'parchment',
    width: Number(rawSpec.width ?? 1920),
    height: Number(rawSpec.height ?? 1080),
    factions: rawSpec.factions ?? {},
    rivers: rawSpec.rivers ?? [],
    landmarks: rawSpec.landmarks ?? [],
    units: rawSpec.units ?? [],
    arrows: rawSpec.arrows ?? [],
    clashes: rawSpec.clashes ?? [],
    phases: rawSpec.phases ?? [],
  };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${spec.title.replace(/[<>&"]/g, '')}</title>
<style>
:root {
  --bg: ${spec.theme === 'slate' ? '#11161d' : '#efe6d2'};
  --ink: ${spec.theme === 'slate' ? '#f1f5f9' : '#261e16'};
  --muted: ${spec.theme === 'slate' ? '#94a3b8' : '#6c5a46'};
  --panel: ${spec.theme === 'slate' ? 'rgba(17,22,29,0.88)' : 'rgba(247,241,227,0.92)'};
  --border: ${spec.theme === 'slate' ? 'rgba(148,163,184,0.28)' : 'rgba(72,56,38,0.24)'};
  --river: ${spec.theme === 'slate' ? '#2563eb' : '#4a83a8'};
  --contour: ${spec.theme === 'slate' ? 'rgba(148,163,184,0.08)' : 'rgba(120,96,68,0.12)'};
  --font-display: Georgia, "Times New Roman", serif;
  --font-ui: system-ui, -apple-system, "Segoe UI", sans-serif;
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
  font-family: var(--font-ui);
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
const isSlate = SPEC.theme === 'slate';

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function easeInOut(u) { return u < 0.5 ? 2*u*u : 1 - Math.pow(-2*u + 2, 2)/2; }

function sampleKeyframes(kfs, t) {
  if (!kfs || kfs.length === 0) return { x: W/2, y: H/2, angle: 0, scale: 1 };
  if (t <= kfs[0].t) return kfs[0];
  if (t >= kfs[kfs.length - 1].t) return kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i], b = kfs[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = easeInOut(clamp((t - a.t) / Math.max(1e-6, b.t - a.t), 0, 1));
      return {
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        angle: (a.angle ?? 0) + ((b.angle ?? 0) - (a.angle ?? 0)) * u,
        scale: (a.scale ?? 1) + ((b.scale ?? 1) - (a.scale ?? 1)) * u,
      };
    }
  }
  return kfs[kfs.length - 1];
}

function drawTerrain() {
  const grad = ctx.createRadialGradient(W*0.5, H*0.48, 80, W*0.5, H*0.5, W*0.65);
  if (isSlate) {
    grad.addColorStop(0, '#18212c');
    grad.addColorStop(1, '#0d1218');
  } else {
    grad.addColorStop(0, '#f4ecda');
    grad.addColorStop(1, '#dfd1b3');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Topographic contour rings
  ctx.save();
  ctx.strokeStyle = isSlate ? 'rgba(148,163,184,0.08)' : 'rgba(110,86,58,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.ellipse(W * 0.22, H * 0.68, 120 + i * 75, 70 + i * 48, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(W * 0.8, H * 0.25, 110 + i * 70, 65 + i * 42, 0.28, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Subtle map graticule
  ctx.strokeStyle = isSlate ? 'rgba(148,163,184,0.05)' : 'rgba(92,70,45,0.06)';
  ctx.lineWidth = 1;
  for (let x = 160; x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 160; y < H; y += 160) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.restore();
}

function drawRivers() {
  for (const r of SPEC.rivers) {
    const pts = r.points || [];
    if (pts.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isSlate ? 'rgba(37,99,235,0.32)' : 'rgba(74,131,168,0.28)';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    ctx.strokeStyle = isSlate ? '#3b82f6' : '#4a83a8';
    ctx.lineWidth = 16;
    ctx.stroke();

    const mid = pts[Math.floor(pts.length / 2)];
    ctx.fillStyle = isSlate ? '#93c5fd' : '#2d5c7a';
    ctx.font = 'italic 600 22px Georgia, serif';
    ctx.fillText(r.name || '', mid[0] + 12, mid[1] - 24);
    ctx.restore();
  }
}

function drawLandmarks() {
  for (const lm of SPEC.landmarks) {
    ctx.save();
    ctx.fillStyle = isSlate ? '#e2e8f0' : '#3a2b1c';
    ctx.beginPath();
    ctx.arc(lm.x, lm.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isSlate ? '#0d1218' : '#f4ecda';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText(lm.name || '', lm.x + 14, lm.y + 7);
    ctx.restore();
  }
}

function drawArrows(t) {
  for (const ar of SPEC.arrows) {
    const p = clamp((t - ar.start_t) / Math.max(0.1, ar.end_t - ar.start_t), 0, 1);
    if (p <= 0) continue;
    const pts = ar.points || [];
    if (pts.length < 2) continue;
    const fac = SPEC.factions[ar.faction] || { color: '#d97706' };
    ctx.save();
    ctx.strokeStyle = fac.color;
    ctx.fillStyle = fac.color;
    ctx.lineWidth = 7;
    ctx.setLineDash([16, 10]);
    const steps = 40;
    const maxStep = Math.max(1, Math.floor(steps * easeInOut(p)));
    const sample = (u) => {
      if (pts.length === 4) {
        const inv = 1 - u;
        return [
          inv*inv*inv*pts[0][0] + 3*inv*inv*u*pts[1][0] + 3*inv*u*u*pts[2][0] + u*u*u*pts[3][0],
          inv*inv*inv*pts[0][1] + 3*inv*inv*u*pts[1][1] + 3*inv*u*u*pts[2][1] + u*u*u*pts[3][1],
        ];
      }
      if (pts.length === 3) {
        const inv = 1 - u;
        return [
          inv*inv*pts[0][0] + 2*inv*u*pts[1][0] + u*u*pts[2][0],
          inv*inv*pts[0][1] + 2*inv*u*pts[1][1] + u*u*pts[2][1],
        ];
      }
      if (pts.length > 4) {
        const seg = u * (pts.length - 1);
        const idx = Math.min(pts.length - 2, Math.floor(seg));
        const f = seg - idx;
        return [
          pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * f,
          pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * f,
        ];
      }
      return [pts[0][0] + (pts[1][0] - pts[0][0]) * u, pts[0][1] + (pts[1][1] - pts[0][1]) * u];
    };
    ctx.beginPath();
    const s0 = sample(0);
    ctx.moveTo(s0[0], s0[1]);
    let prev = s0, tip = s0;
    for (let i = 1; i <= maxStep; i++) {
      prev = tip;
      tip = sample(i / steps);
      ctx.lineTo(tip[0], tip[1]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(tip[1] - prev[1], tip[0] - prev[0]);
    ctx.translate(tip[0], tip[1]);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawUnits(t) {
  for (const u of SPEC.units) {
    const st = sampleKeyframes(u.keyframes, t);
    const fac = SPEC.factions[u.faction] || { color: '#334155', ink: '#ffffff' };
    const bw = 112 * (st.scale ?? 1);
    const bh = 46 * (st.scale ?? 1);
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(((st.angle ?? 0) * Math.PI) / 180);

    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(-bw/2 + 4, -bh/2 + 6, bw, bh);

    // NATO-style tactical block
    ctx.fillStyle = fac.color;
    ctx.fillRect(-bw/2, -bh/2, bw, bh);
    ctx.strokeStyle = fac.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(-bw/2, -bh/2, bw, bh);

    // Unit symbol (X infantry, / cavalry, dot artillery)
    ctx.beginPath();
    if (u.type === 'cavalry') {
      ctx.moveTo(-bw/2, bh/2);
      ctx.lineTo(bw/2, -bh/2);
    } else if (u.type === 'artillery') {
      ctx.arc(0, 0, Math.min(bw, bh) * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = fac.ink;
      ctx.fill();
    } else {
      ctx.moveTo(-bw/2, -bh/2);
      ctx.lineTo(bw/2, bh/2);
      ctx.moveTo(-bw/2, bh/2);
      ctx.lineTo(bw/2, -bh/2);
    }
    ctx.stroke();
    ctx.restore();

    if (u.label) {
      const rad = ((st.angle ?? 0) * Math.PI) / 180;
      const halfH = (Math.abs(bw * Math.sin(rad)) + Math.abs(bh * Math.cos(rad))) / 2;
      ctx.save();
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isSlate ? '#f8fafc' : '#221911';
      ctx.fillText(u.label, st.x, st.y + halfH + 22);
      ctx.restore();
    }
  }
}

function drawClashes(t) {
  for (const c of SPEC.clashes) {
    if (t < c.start_t || t > c.end_t) continue;
    const pulse = 0.5 + 0.5 * Math.sin((t - c.start_t) * 8);
    ctx.save();
    ctx.strokeStyle = \`rgba(234, 88, 12, \${0.45 + 0.45 * pulse})\`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 18 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawHud(t) {
  // Title banner top-left
  ctx.save();
  ctx.fillStyle = isSlate ? 'rgba(15,23,42,0.88)' : 'rgba(248,243,231,0.92)';
  ctx.strokeStyle = isSlate ? 'rgba(148,163,184,0.35)' : 'rgba(72,56,38,0.3)';
  ctx.lineWidth = 2;
  ctx.fillRect(48, 40, 560, 108);
  ctx.strokeRect(48, 40, 560, 108);
  ctx.fillStyle = isSlate ? '#f8fafc' : '#1f1710';
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText(SPEC.title, 72, 92);
  ctx.fillStyle = isSlate ? '#cbd5e1' : '#5e4b38';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(SPEC.subtitle, 72, 126);

  // Faction legend top-right
  const fEntries = Object.entries(SPEC.factions);
  const lx = W - 408;
  ctx.fillStyle = isSlate ? 'rgba(15,23,42,0.88)' : 'rgba(248,243,231,0.92)';
  ctx.fillRect(lx, 40, 360, 36 + fEntries.length * 42);
  ctx.strokeRect(lx, 40, 360, 36 + fEntries.length * 42);
  fEntries.forEach(([, f], idx) => {
    const y = 76 + idx * 42;
    ctx.fillStyle = f.color;
    ctx.fillRect(lx + 20, y - 16, 26, 20);
    ctx.fillStyle = isSlate ? '#f8fafc' : '#1f1710';
    ctx.font = '700 20px system-ui, sans-serif';
    const str = f.strength ? \` (\${Number(f.strength).toLocaleString()})\` : '';
    ctx.fillText(\`\${f.name}\${str}\`, lx + 58, y);
  });

  // Phase bar bottom-center
  const active = SPEC.phases.find((p) => t >= p.start_t && t <= p.end_t) || SPEC.phases[SPEC.phases.length - 1];
  if (active) {
    ctx.fillStyle = isSlate ? 'rgba(15,23,42,0.9)' : 'rgba(34,25,17,0.88)';
    ctx.fillRect(160, H - 96, W - 320, 62);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(active.caption, W / 2, H - 56);
    const prog = clamp(t / Math.max(0.1, SPEC.duration_s), 0, 1);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(160, H - 38, (W - 320) * prog, 4);
  }
  ctx.restore();
}

let rafId = null;
function render(t) {
  const clamped = clamp(Number(t) || 0, 0, SPEC.duration_s);
  drawTerrain();
  drawRivers();
  drawLandmarks();
  drawArrows(clamped);
  drawUnits(clamped);
  drawClashes(clamped);
  drawHud(clamped);
}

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
    process.stderr.write('usage: node build_battle_map.mjs (<spec.json> | --demo) <out.html>\n');
    return argv.includes('--help') || argv.includes('-h') ? 0 : 2;
  }
  const spec = argv[0] === '--demo' ? DEMO_BATTLE_SPEC : JSON.parse(readFileSync(argv[0], 'utf8'));
  const html = buildBattleMapHtml(spec);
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
