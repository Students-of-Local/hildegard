// SPDX-License-Identifier: AGPL-3.0-only
// A skill that runs its commands from the user's working folder must reach its own scripts by the skill's folder:
// a bare `python3 scripts/x.py` there fails with "No such file or directory".
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from './support/vitest.ts';

const skills = readdirSync('skills', { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => `skills/${d.name}/SKILL.md`)
  .filter((p) => {
    try {
      readFileSync(p);
      return true;
    } catch {
      return false;
    }
  });

describe('skill script paths', () => {
  it('reads every skill', () => {
    expect(skills.length).toBeGreaterThan(10);
  });
  it('never runs a bare scripts/ path in a skill that works from the working folder', () => {
    for (const p of skills) {
      const text = readFileSync(p, 'utf8');
      if (!/from your working folder/i.test(text)) continue;
      expect(text, p).not.toMatch(/python3 scripts\//);
    }
  });
});
