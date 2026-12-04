// SPDX-License-Identifier: AGPL-3.0-only
// The slop catalogue works without the retired app: it names no app check or preset.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from './support/vitest.ts';

const copies = ['skills', 'local-studio/hildegard/skills'].flatMap((root) =>
  readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => `${root}/${d.name}/references/slop.md`)
    .filter((p) => {
      try {
        readFileSync(p);
        return true;
      } catch {
        return false;
      }
    }),
);

describe('the slop catalogue', () => {
  it('has a copy in every skill that shares it', () => {
    expect(copies.length).toBeGreaterThan(9);
  });
  it('names no app check or preset', () => {
    const app =
      /`(steel-rust|faded-print|honey-moss|silver|super-8|vintage-16mm|motion_strength|review_take)`|hildegard review|\blint `/;
    for (const p of copies) expect(readFileSync(p, 'utf8'), p).not.toMatch(app);
  });
});
