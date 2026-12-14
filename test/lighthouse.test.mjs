// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('Lighthouse budgets require both profiles for the same page', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lighthouse-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const full = { score: 1 };
  const categories = { performance: { score: 0.95 }, accessibility: full, 'best-practices': full, seo: full };
  const audits = {
    'largest-contentful-paint': { numericValue: 2000 },
    'total-blocking-time': { numericValue: 200 },
    'cumulative-layout-shift': { numericValue: 0.05 },
  };
  const run = (patch) => {
    const files = ['mobile', 'desktop'].map((formFactor, i) => {
      const path = join(dir, formFactor);
      const report = { finalUrl: 'https://example.org/', configSettings: { formFactor }, categories, audits };
      writeFileSync(path, JSON.stringify(i ? { ...report, ...patch } : report));
      return path;
    });
    return spawnSync(py, ['skills/hildegard-web/scripts/check_lighthouse.py', ...files]).status;
  };
  assert.equal(run({}), 0);
  for (const patch of [
    { categories: { ...categories, accessibility: { score: 0.99 } } },
    { audits: { ...audits, 'total-blocking-time': { numericValue: 201 } } },
    { audits: { ...audits, 'largest-contentful-paint': { numericValue: true } } },
    { audits: {} },
    { runtimeError: {} },
    { finalUrl: 'https://example.org/b' },
    { configSettings: { formFactor: 'mobile' } },
  ])
    assert.equal(run(patch), 1);
});
