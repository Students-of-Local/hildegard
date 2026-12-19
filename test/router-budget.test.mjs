// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const lanes =
  'art photo-edit design motion film video-edit music sound 3d print openscad game loop craft blog'.split(
    ' ',
  );

for (const dir of ['skills/', 'local-studio/hildegard/skills/']) {
  test(`entry budget and direct routes in ${dir}`, () => {
    const root = new URL(`../${dir}`, import.meta.url);
    const entry = readFileSync(new URL('hildegard/SKILL.md', root), 'utf8');
    assert.ok(Buffer.byteLength(entry) <= 14600);
    const routes = entry.split('## Route the request')[1].split('## Quick path')[0];
    const local = dir.startsWith('local-studio');
    for (const name of lanes) {
      if (local && ['print', 'openscad'].includes(name)) continue;
      assert.ok(routes.includes(`**hildegard-${name}**`), name);
      assert.ok(existsSync(new URL(`hildegard-${name}/SKILL.md`, root)), name);
    }
    for (const [, path] of routes.matchAll(/(?:`|\()(references\/[\w-]+\.md)/g)) {
      assert.ok(existsSync(new URL(`hildegard/${path}`, root)), path);
    }
    assert.match(routes, /promotional launch spot[^\n]+\*\*hildegard-film\*\*/);
    assert.match(routes, /a score, a soundscape[^\n]+\*\*hildegard-music\*\*/);
    assert.match(routes, /flyer, logo[^\n]+\*\*hildegard-design\*\*/);
    assert.match(entry, /Dunstan[^\n]+FPGA[^\n]+BOMs/);
    assert.match(entry, /Ivo[^\n]+tax[^\n]+US state law/);
    if (local) assert.match(routes, /3D printing[^\n]+hildegard-3d[^\n]+Dunstan/);
  });
}
