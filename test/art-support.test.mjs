// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const python = process.platform === 'win32' ? 'python' : 'python3';
const checker = resolve('skills/hildegard-art/scripts/check_support.py');

test('measure required pixels including disconnected contacts and holes inside a span', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'art-contact-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const make = spawnSync(
    python,
    [
      '-c',
      `
from pathlib import Path
from PIL import Image
from PIL.PngImagePlugin import PngInfo
def save(name, points, size=(17, 9), **options):
    im = Image.new("L", size)
    for x, y in points:
        im.putpixel((x, y), 255)
    im.save(name + ".png", **options)
edges = [(x, 4) for x in range(2, 15)]
save("contact", edges)
note = PngInfo()
note.add_text("Description", "IEND inside a text chunk")
save("complete", edges + [(6, 5)], pnginfo=note)
png = Path("complete.png").read_bytes()
Path("broken.png").write_bytes(png[:-12])
Path("duplicate.png").write_bytes(png + png[-12:])
Path("trailing.png").write_bytes(png + b"x")
Path("concatenated.png").write_bytes(png + png)
mixed = Image.open("complete.png")
mixed.putpixel((0, 0), 128)
mixed.save("mixed.png")
Image.new("L", (17,9), 255).save("moving.png", save_all=True, append_images=[Image.new("L", (17,9))])
save("piers", [edges[0], edges[-1]])
save("gap", edges[:6] + edges[7:])
save("short", edges[1:])
save("empty", [])
save("wrong", edges, (18, 9))
save("hidden", edges, transparency=255)
Image.new('L', (17, 9), 127).save('gray.png')
Image.new('RGB', (17, 9), 'white').save('color.png')
`,
    ],
    { cwd, encoding: 'utf8' },
  );
  assert.equal(make.status, 0, make.stderr);
  function run(contact, ground, status) {
    const ret = spawnSync(python, ['-B', checker, contact + '.png', ground + '.png'], {
      cwd,
      encoding: 'utf8',
    });
    assert.equal(ret.status, status, ret.stderr);
    if (status === 2) {
      assert.match(ret.stderr, /error:/);
      assert.equal(ret.stdout, '');
      return;
    }
    return JSON.parse(ret.stdout);
  }
  assert.deepEqual(run('contact', 'complete', 0), { required: 13, unsupported: 0, first: null });
  assert.deepEqual(run('contact', 'gap', 1), { required: 13, unsupported: 1, first: [8, 4] });
  assert.deepEqual(run('contact', 'short', 1), { required: 13, unsupported: 1, first: [2, 4] });
  assert.deepEqual(run('piers', 'gap', 0), { required: 2, unsupported: 0, first: null });
  assert.deepEqual(run('contact', 'piers', 1), { required: 13, unsupported: 11, first: [3, 4] });
  for (const name of [
    'empty',
    'wrong',
    'missing',
    'gray',
    'color',
    'hidden',
    'moving',
    'broken',
    'duplicate',
    'trailing',
    'concatenated',
    'mixed',
  ]) {
    run(name, 'complete', 2);
    run('contact', name, 2);
  }
  run('contact', 'contact', 2);
});

test('compare varied two-dimensional contacts to an independent set difference', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'art-oracle-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const result = spawnSync(
    python,
    [
      '-B',
      '-c',
      `
import random, runpy, sys
from pathlib import Path
from PIL import Image
check = runpy.run_path(sys.argv[1])["check"]
rng = random.Random(741)
def write(name, points, size):
    img = Image.new(rng.choice(["1", "L"]), size)
    for point in points:
        img.putpixel(point, 255)
    path = Path(name + ".png")
    img.save(path)
    return path
for i in range(256):
    w, h = rng.randrange(3,90), rng.randrange(3,90)
    def scatter():
        return {(rng.randrange(w), rng.randrange(h)) for _ in range(rng.randrange(1,100))}
    contact, support = scatter(), scatter()
    if i % 2:
        support.update(contact)
    missing = sorted(contact - support, key=lambda p: (p[1], p[0]))
    expected = dict(required=len(contact), unsupported=len(missing), first=list(missing[0]) if missing else None)
    actual = check(write("contact", contact, (w,h)), write("support", support, (w,h)))
    if actual != expected:
        raise ValueError((i, actual, expected))
`,
      checker,
    ],
    { cwd, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
});
