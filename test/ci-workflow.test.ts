// SPDX-License-Identifier: AGPL-3.0-only
// Guard checks for .github/workflows/ci.yml PR scope detection.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from './support/vitest.ts';

describe('ci workflow PR scope check', () => {
  it('checks out full history for merge-base diff and disables rename collapse', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
    expect(ci).toContain('fetch-depth: 0');
    expect(ci).not.toMatch(/fetch-depth:.*&&\s*0\s*\|\|/);
    expect(ci).toContain('git diff --no-renames --name-only');
  });
});
