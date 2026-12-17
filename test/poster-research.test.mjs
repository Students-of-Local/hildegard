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

  it('sanitizes queries, clamps limits, and emits absolute pipe commands', () => {
    const res = spawnSync(
      py,
      ['-B', script, 'queries', '--query', 'concert\n"jazz"`$x', '--limit', '99', '--json'],
      {
        encoding: 'utf8',
      },
    );
    assert.equal(res.status, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    assert.equal(data.query.includes('\n'), false);
    assert.equal(data.query.includes('"'), false);
    assert.ok(data.cma_cc0_api.includes('limit=20'));
    assert.ok(data.loc_wpa_api.includes('c=20'));
    assert.ok(data.pipe_example.includes('python3 -B '));
    assert.match(data.pipe_example, /poster_research\.py['"]?\s+distill --archive cma --json/);
  });

  it('distills CMA and LOC WPA payloads and fails closed on missing licenses or malformed JSON', () => {
    const cmaPayload = JSON.stringify({
      data: [
        { title: 'Restricted Poster', share_license_status: null, url: 'https://example.org/1' },
        {
          title: 'Open Poster',
          share_license_status: 'CC0',
          creation_date: '1938',
          url: 'https://example.org/2',
        },
      ],
    });
    const cma = spawnSync(py, ['-B', script, 'distill', '--archive', 'cma', '--json'], {
      input: cmaPayload,
      encoding: 'utf8',
    });
    assert.equal(cma.status, 0, cma.stderr);
    const cmaData = JSON.parse(cma.stdout);
    assert.equal(cmaData.count, 2);
    assert.equal(cmaData.results[0].license, 'unknown');
    assert.equal(cmaData.results[1].license, 'CC0');

    const wpaPayload = JSON.stringify({
      results: [
        {
          title: 'Visit Parks',
          date: '1938',
          url: 'https://www.loc.gov/item/1',
          image_url: ['https://img/1.jpg'],
        },
      ],
    });
    const wpa = spawnSync(py, ['-B', script, 'distill', '--archive', 'loc-wpa', '--json'], {
      input: wpaPayload,
      encoding: 'utf8',
    });
    assert.equal(wpa.status, 0, wpa.stderr);
    const wpaData = JSON.parse(wpa.stdout);
    assert.equal(wpaData.count, 1);
    assert.equal(wpaData.results[0].image_url, 'https://img/1.jpg');

    const badJson = spawnSync(py, ['-B', script, 'distill', '--archive', 'cma', '--json'], {
      input: '[]',
      encoding: 'utf8',
    });
    assert.equal(badJson.status, 1);
  });

  it('enforces known grammars, physical bounds, and anti-slop checks in audit-brief', () => {
    const dir = mkdtempSync(join(tmpdir(), 'poster-brief-'));
    try {
      const writeBrief = (name, obj) => {
        const p = join(dir, name);
        writeFileSync(p, JSON.stringify(obj));
        return p;
      };

      const good = writeBrief('good.json', {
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
        typographic_only: false,
        copy_deck: ['AUTUMN CHAMBER CONCERT', 'OCT 18 · 7:30 PM', 'CIVIC HALL'],
      });
      const ok = spawnSync(py, ['-B', script, 'audit-brief', '--spec', good, '--json'], { encoding: 'utf8' });
      assert.equal(ok.status, 0, ok.stdout + ok.stderr);
      assert.equal(JSON.parse(ok.stdout).ok, true);

      const unknownGrammar = writeBrief('unknown-grammar.json', {
        grammar: 'polish-school',
        width: 1080,
        height: 1350,
        safe_margin_pct: 6.0,
        negative_space_pct: 35.0,
        fonts: ['Syne'],
        colors: ['#111', '#eee'],
        headline_px: 120,
        body_px: 30,
        focal_area_pct: 40.0,
        copy_deck: ['CONCERT'],
      });
      const ugRes = spawnSync(py, ['-B', script, 'audit-brief', '--spec', unknownGrammar, '--json'], {
        encoding: 'utf8',
      });
      assert.equal(ugRes.status, 1);
      const ugParsed = JSON.parse(ugRes.stdout);
      assert.ok(ugParsed.checks.some((c) => c.id === 'grammar_known' && !c.ok));

      const impossible = writeBrief('impossible.json', {
        grammar: 'swiss',
        width: '1080px',
        height: 400,
        safe_margin_pct: 80.0,
        negative_space_pct: 80.0,
        focal_area_pct: 80.0,
        typographic_only: 'false',
        fonts: ['', ''],
        colors: ['#000', '#000'],
        headline_px: 4,
        body_px: 1,
        copy_deck: ['   '],
      });
      const impRes = spawnSync(py, ['-B', script, 'audit-brief', '--spec', impossible, '--json'], {
        encoding: 'utf8',
      });
      assert.equal(impRes.status, 1);
      const impFailed = JSON.parse(impRes.stdout)
        .checks.filter((c) => !c.ok)
        .map((c) => c.id);
      for (const id of [
        'canvas_size',
        'safe_margin',
        'font_budget',
        'color_budget',
        'scale_hierarchy',
        'copy_deck_clean',
        'focal_weight',
      ]) {
        assert.ok(impFailed.includes(id), `expected ${id} to fail`);
      }

      const typoOnly = writeBrief('typo.json', {
        grammar: 'polish',
        width: 1200,
        height: 1800,
        safe_margin_pct: 7.5,
        negative_space_pct: 50.0,
        fonts: ['Syne'],
        colors: ['#101214', '#F5F0E6'],
        headline_px: 150,
        body_px: 30,
        focal_area_pct: 0,
        typographic_only: true,
        copy_deck: ['WINTER SYMPOSIUM'],
      });
      const typoRes = spawnSync(py, ['-B', script, 'audit-brief', '--spec', typoOnly, '--json'], {
        encoding: 'utf8',
      });
      assert.equal(typoRes.status, 0, typoRes.stdout + typoRes.stderr);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
