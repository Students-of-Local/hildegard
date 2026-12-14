// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { distributable } from '../scripts/inkfield-files.mjs';
import { tree } from '../scripts/pack-skills.mjs';
import '../skills/hildegard-web/examples/inkfield/booking.test.mjs';
import '../skills/hildegard-web/examples/inkfield/i18n.test.mjs';
import '../skills/hildegard-web/examples/inkfield/providers/providers.test.mjs';

test('distribute the workshop without data, upload or journal files', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'inkfield-files-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prefix = 'skills/hildegard-web/examples/inkfield/';
  for (const file of ['server.mjs', 'clients.sqlite', 'clients.sqlite-wal', 'upload.jpg'])
    writeFileSync(join(dir, file), 'fixture');
  assert.deepEqual(
    tree(dir, prefix).map(([file]) => file),
    [prefix + 'server.mjs'],
  );
  for (const [file] of tree('skills/hildegard-web/examples/inkfield', ''))
    assert.ok(distributable(prefix + file), file);
});
