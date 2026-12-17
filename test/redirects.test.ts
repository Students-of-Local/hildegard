// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('the manual Pages upload redirects product and legal links to GitHub Pages', () => {
  const workflow = readFileSync('.github/workflows/pages.yml', 'utf8');
  assert.match(workflow, /^          path: redirects$/m);
  assert.doesNotMatch(workflow, /^  (push|pull_request):/m);
  for (const path of ['', 'terms/', 'privacy/']) {
    const target = `https://students-of-local.github.io/hildegard/${path}`;
    const html = readFileSync(`redirects/${path}index.html`, 'utf8');
    assert.ok(html.includes(`http-equiv="refresh" content="0; url=${target}"`));
    assert.ok(html.includes(`<a href="${target}">`));
    assert.ok(html.includes(`rel="canonical" href="${target}"`));
  }
});
