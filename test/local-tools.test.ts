// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

test('the install guide and both routers send search and visual checks to the current tools', () => {
  for (const path of [
    'README.md',
    'skills/hildegard/SKILL.md',
    'local-studio/hildegard/skills/hildegard/SKILL.md',
  ]) {
    const text = readFileSync(join(import.meta.dirname, '..', path), 'utf8');
    assert.match(text, /\bLSS\b[^\n]+Local Studio Search/, path);
    assert.match(text, /\bLSU\b[^\n]+github\.com\/Students-of-Local\/local-studio-use\)/, path);
    assert.doesNotMatch(text, /\bLS[BC]\b/, path);
  }
});
