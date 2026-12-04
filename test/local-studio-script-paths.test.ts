// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '..', 'local-studio', 'hildegard', 'skills');

// A Local Studio agent works from its own folder, so every script it runs must name the plugin folder.
test('Local Studio skills run scripts from <folder>, never a bare scripts/ path', () => {
  for (const skill of readdirSync(root)) {
    const text = readFileSync(join(root, skill, 'SKILL.md'), 'utf8');
    assert.doesNotMatch(
      text,
      /\b(node|python3?)(\s+-[A-Za-z]+)*\s+\.?\/?scripts\//,
      `${skill} runs a bare scripts/ path`,
    );
  }
});

test('the Local Studio sound table runs its mix scripts from <folder>', () => {
  const text = readFileSync(join(root, 'hildegard-sound', 'SKILL.md'), 'utf8');
  assert.doesNotMatch(text, /`scripts\/(duck_mix|spot)\.py`/);
  assert.match(text, /`python3 -B <folder>\/scripts\/duck_mix\.py`/);
});
