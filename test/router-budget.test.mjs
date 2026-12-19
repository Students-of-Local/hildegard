// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const entry = readFileSync(new URL('../skills/hildegard/SKILL.md', import.meta.url), 'utf8');

test('keep the first read small', () => {
  assert.ok(Buffer.byteLength(entry) <= 14600);
});

test('each craft has a direct route', () => {
  const routes = entry.split('## Route the request')[1].split('## Quick path')[0];
  const folders = readdirSync(new URL('../skills/', import.meta.url), { withFileTypes: true });
  const lanes = folders.filter((f) => f.isDirectory() && f.name.startsWith('hildegard-'));
  assert.ok(lanes.length > 0);
  for (const lane of lanes) assert.ok(routes.includes(`**${lane.name}**`), lane.name);
});
