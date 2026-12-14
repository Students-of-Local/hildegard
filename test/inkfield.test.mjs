// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
  assert.equal(distributable('hildegard-web/' + prefix + 'clients.sqlite'), false);
  const nested = join(dir, prefix);
  mkdirSync(nested, { recursive: true });
  for (const name of ['server.mjs', 'clients.sqlite', 'clients.sqlite-wal'])
    writeFileSync(join(nested, name), 'fixture');
  for (const renamed of ['', 'renamed/'])
    assert.deepEqual(
      tree(nested, renamed).map(([file]) => file),
      [renamed + 'server.mjs'],
    );
  for (const [file] of tree('skills/hildegard-web/examples/inkfield', ''))
    assert.ok(distributable(prefix + file), file);
});

test('reject external directory links and unusual filenames', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'workshop-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const prefix = 'hildegard-web/examples/inkfield/';
  assert.equal(distributable(prefix + 'proof\nphoto.jpg'), false);
  const content = join(root, 'app');
  const outside = join(root, 'private');
  mkdirSync(content);
  mkdirSync(outside);
  writeFileSync(join(outside, 'app.js'), 'private record');
  symlinkSync(outside, join(content, 'ui'), 'junction');
  assert.throws(() => tree(content, prefix), /symbolic link/);
});
