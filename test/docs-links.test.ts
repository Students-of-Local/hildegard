// SPDX-License-Identifier: AGPL-3.0-only
// The app's docs are gone from docs/. A link to a docs page on main must name one that still exists; a link to
// an app doc goes to the commit that last had it. Release notes and evals are history and keep their old links.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from './support/vitest.ts';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(
    (f) => /\.(md|html|mjs|ts|json|txt)$/.test(f) && !/^(\.github\/release-notes|evals|test)\//.test(f),
  );

describe('links to docs pages', () => {
  it('name pages that exist', () => {
    const broken: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(
        /github\.com\/(?:baney75|Students-of-Local)\/hildegard\/(?:blob|tree)\/main\/(docs\/[\w./-]*\w)/g,
      ))
        if (!existsSync(m[1])) broken.push(`${f}: ${m[1]}`);
      for (const m of text.matchAll(/\]\(((?:\.\.\/)*docs\/[\w./-]*\w)/g)) {
        const target = normalize(join(dirname(f), m[1]));
        if (!existsSync(target)) broken.push(`${f}: ${m[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });
});
