// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

test('launch proof distinguishes the product states and protects the phone crop', () => {
  const result = execFileSync(
    'python3',
    [
      '-B',
      '-c',
      `
from pathlib import Path
from tempfile import TemporaryDirectory
import sys, wave
sys.path.insert(0, 'skills/hildegard-motion/scripts')
import reel
with TemporaryDirectory() as folder:
    root = Path(folder)
    for i, name in enumerate(('start', 'selected', 'confirmed')):
        reel.Image.new('RGB', (390, 844), (i*80, 0, 0)).save(root / (name + '.png'))
    assert len(reel.proof(root, [504]*3)) == 3
    reel.score(root/'mix.wav')
    with wave.open(str(root/'mix.wav')) as wav:
        assert wav.getnframes() == 12*48000 and wav.getnchannels() == 2
    for bad, expected in ((194, 'crop center'), (504, 'duplicate')):
        if bad == 504:
            (root/'selected.png').write_bytes((root/'start.png').read_bytes())
        try:
            reel.proof(root, [bad,504,504])
        except ValueError as exc:
            assert expected in str(exc)
        else:
            raise AssertionError(expected)
print('checked')
`,
    ],
    { encoding: 'utf8' },
  ).trim();
  assert.equal(result, 'checked');
});
