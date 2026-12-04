// SPDX-License-Identifier: AGPL-3.0-only
// tools/review_media.py on clips made here: a clean moving shot with sound, and broken ones.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from './support/vitest.ts';

interface Check {
  id: string;
  status: 'pass' | 'warn' | 'fail';
  value: unknown;
  limit: unknown;
  detail: string;
}
interface Review {
  kind: string;
  info: Record<string, unknown>;
  checks: Check[];
  passed: boolean;
}

const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const script = resolve(import.meta.dirname, '../tools/review_media.py');
let dir: string;

/** Test media made with PyAV, as CI has it for the export tests: a moving picture with sound, and broken ones. */
const MAKE = `
import sys, av, numpy as np
from fractions import Fraction
out, kind = sys.argv[1], sys.argv[2]
W, H, FPS, N = 640, 360, 24, 72
with av.open(out, "w", format="mp4") as c:
    v = c.add_stream("libx264", rate=FPS); v.width, v.height, v.pix_fmt = W, H, "yuv420p"
    a = c.add_stream("aac", rate=48000, layout="stereo") if kind in ("good", "loud") else None
    y, x = np.mgrid[0:H, 0:W]
    for i in range(N):
        if kind == "black":
            img = np.zeros((H, W, 3), np.uint8)
        elif kind == "flicker":
            img = np.full((H, W, 3), 200 if i % 2 else 50, np.uint8)
        elif kind == "neon":
            img = np.zeros((H, W, 3), np.uint8); img[..., 0] = 255; img[..., 2] = ((x + i * 4) % 255).astype(np.uint8)
        else:
            base = ((x + i * 6) % W) / W * 0.6 + (y / H) * 0.3 + 0.05
            img = np.stack([base * 0.9, base * 0.8, base * 0.7], -1)
            img = (np.clip(img, 0, 1) * 255).astype(np.uint8)
        f = av.VideoFrame.from_ndarray(img, format="rgb24")
        for p in v.encode(f): c.mux(p)
    for p in v.encode(): c.mux(p)
    if a:
        amp = 0.99 if kind == "loud" else 0.1
        t = np.arange(48000 * N // FPS) / 48000
        s = np.clip(np.sin(2 * np.pi * 220 * t) * (1.6 if kind == "loud" else 1) * amp, -1, 1).astype(np.float32)
        for k in range(0, len(s), 1024):
            chunk = np.stack([s[k:k+1024], s[k:k+1024]])
            fr = av.AudioFrame.from_ndarray(chunk, format="fltp", layout="stereo"); fr.sample_rate = 48000
            fr.pts = k; fr.time_base = Fraction(1, 48000)
            for p in a.encode(fr): c.mux(p)
        for p in a.encode(): c.mux(p)
`;

const make = (kind: string) => {
  const out = join(dir, `${kind}.mp4`);
  execFileSync(python, ['-I', join(dir, 'make.py'), out, kind]);
  return out;
};
/** Runs the script on a spec file, as an agent does; throws with its error when it gives no review. */
async function reviewMedia(spec: Record<string, unknown>): Promise<Review> {
  const d = mkdtempSync(join(tmpdir(), 'hg-review-'));
  try {
    writeFileSync(join(d, 'spec.json'), JSON.stringify(spec));
    const run = spawnSync(python, ['-I', script, join(d, 'spec.json')], {
      encoding: 'utf8',
      timeout: 120_000,
    });
    const line = run.stdout.trim().split('\n').at(-1) ?? '';
    let r: { ok: boolean; error?: string; kind: string; info: Record<string, unknown>; checks: Check[] };
    try {
      r = JSON.parse(line);
    } catch {
      throw new Error(
        `The media check stopped without an answer. ${run.stderr.trim().split('\n').at(-1) ?? ''}`,
      );
    }
    if (!r.ok) throw new Error(r.error ?? 'The media check failed.');
    return {
      kind: r.kind,
      info: r.info,
      checks: r.checks,
      passed: !r.checks.some((c) => c.status === 'fail'),
    };
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

const status = (r: Review, id: string) => r.checks.find((c) => c.id === id)?.status;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'hg-craft-'));
  writeFileSync(join(dir, 'make.py'), MAKE);
});

describe('media review', () => {
  it('passes a clean moving shot with sound, and draws a contact sheet', async () => {
    const sheet = join(dir, 'good.jpg');
    const r = await reviewMedia({ path: make('good'), sheet, seconds: 3, audio: true });
    expect(r.kind).toBe('video');
    expect(r.info).toMatchObject({ width: 640, height: 360, frames: 72, audio: true, sheet: true });
    expect(r.passed).toBe(true);
    expect(status(r, 'loudness')).toBeDefined();
    expect(existsSync(sheet)).toBe(true);
  });

  it('fails black frames, flicker, pushed colour and clipping', async () => {
    expect(status(await reviewMedia({ path: make('black') }), 'black_frames')).toBe('fail');
    expect(status(await reviewMedia({ path: make('flicker') }), 'flicker')).toBe('fail');
    const neon = await reviewMedia({ path: make('neon'), final: true });
    expect(status(neon, 'colour')).toBe('fail');
    expect(status(neon, 'size')).toBe('fail'); // 360 is under the final bar of 720
    const loud = await reviewMedia({ path: make('loud'), audio: true });
    expect(status(loud, 'clipping')).toBe('fail');
  });

  it('fails when the brief asked for sound and there is none', async () => {
    const r = await reviewMedia({ path: make('flicker'), audio: true });
    expect(status(r, 'sound')).toBe('fail');
  });

  it('says plainly when the file is not media', async () => {
    const bad = join(dir, 'notes.mp4');
    writeFileSync(bad, 'not a video');
    await expect(reviewMedia({ path: bad })).rejects.toThrow();
  });
});
