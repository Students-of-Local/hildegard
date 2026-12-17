// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('the manual Pages upload redirects product and legal links to GitHub without self-redirecting', () => {
  const workflow = readFileSync('.github/workflows/pages.yml', 'utf8');
  assert.match(workflow, /^          path: redirects$/m);
  assert.doesNotMatch(workflow, /^  (push|pull_request):/m);
  const targets = [
    ['', 'https://github.com/Students-of-Local/hildegard'],
    ['terms/', 'https://github.com/Students-of-Local/hildegard/blob/main/site/terms/index.html'],
    ['privacy/', 'https://github.com/Students-of-Local/hildegard/blob/main/site/privacy/index.html'],
  ];
  for (const [path, target] of targets) {
    const html = readFileSync(`redirects/${path}index.html`, 'utf8');
    assert.doesNotMatch(html, /students-of-local\.github\.io\/hildegard/i);
    assert.ok(html.includes(`http-equiv="refresh" content="0; url=${target}"`));
    assert.ok(html.includes(`<a href="${target}">`));
    assert.ok(html.includes(`rel="canonical" href="${target}"`));
  }
});
