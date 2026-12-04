// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '..');
const copies = ['skills/hildegard-blog/SKILL.md', 'local-studio/hildegard/skills/hildegard-blog/SKILL.md'];

// A site build publishes every file in its posts folder, so interview notes saved beside the post go public.
test('the blog skill keeps interview notes out of the posts folder', () => {
  for (const file of copies) {
    const text = readFileSync(join(root, file), 'utf8');
    assert.doesNotMatch(text, /beside the post/, `${file} saves notes beside the post`);
    assert.match(text, /`notes\/<slug>\.md` beside `voice\.md`, never in the site's posts folder/, file);
  }
});
