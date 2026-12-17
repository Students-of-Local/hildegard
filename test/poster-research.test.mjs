// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const py = process.platform === 'win32' ? 'python' : 'python3';
const script = 'skills/hildegard-design/scripts/poster_research.py';

describe('poster_research.py', () => {
  it('emits all five distilled public poster canons offline', () => {
    const res = spawnSync(py, ['-B', script, 'canon', '--school', 'all', '--json'], { encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    for (const key of ['swiss', 'wpa', 'jpl', 'polish', 'exhibition']) {
      assert.ok(data[key], `missing canon ${key}`);
      assert.ok(data[key].min_negative_space_pct >= 30);
    }
  });

  it('passes a high-craft poster brief and rejects a sloppy brief', () => {
    const dir = mkdtempSync(join(tmpdir(), 'poster-brief-'));
    try {
      const good = join(dir, 'good.json');
      writeFileSync(
        good,
        JSON.stringify({
          grammar: 'swiss',
          width: 1080,
          height: 1350,
          safe_margin_pct: 7.0,
          negative_space_pct: 38.0,
          fonts: ['Syne', 'IBM Plex Sans'],
          colors: ['#121418', '#F4EFE6', '#C84B31'],
          headline_px: 120,
          body_px: 30,
          focal_area_pct: 42.0,
          copy_deck: ['AUTUMN CHAMBER CONCERT', 'OCT 18 · 7:30 PM', 'ST. ANNE HALL'],
        }),
      );
      const ok = spawnSync(py, ['-B', script, 'audit-brief', '--spec', good, '--json'], { encoding: 'utf8' });
      assert.equal(ok.status, 0, ok.stdout + ok.stderr);
      assert.equal(JSON.parse(ok.stdout).ok, true);

      const bad = join(dir, 'bad.json');
      writeFileSync(
        bad,
        JSON.stringify({
          grammar: 'swiss',
          width: 1080,
          height: 1350,
          safe_margin_pct: 2.0,
          negative_space_pct: 12.0,
          fonts: ['A', 'B', 'C'],
          colors: ['#111', '#222', '#333', '#444', '#555'],
          headline_px: 36,
          body_px: 24,
          focal_area_pct: 10.0,
          copy_deck: ['Unlock the power of our concert'],
        }),
      );
      const fail = spawnSync(py, ['-B', script, 'audit-brief', '--spec', bad, '--json'], {
        encoding: 'utf8',
      });
      assert.equal(fail.status, 1);
      const parsed = JSON.parse(fail.stdout);
      assert.equal(parsed.ok, false);
      const failedIds = parsed.checks.filter((c) => !c.ok).map((c) => c.id);
      assert.ok(failedIds.includes('safe_margin'));
      assert.ok(failedIds.includes('negative_space'));
      assert.ok(failedIds.includes('copy_deck_clean'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
