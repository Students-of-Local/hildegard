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
    shots = reel.proof(root, [504]*3)
    grain = reel.Image.new("RGB", reel.SIZE, "white")
    font = "tools/documentary/plutarch/fonts/Antonio-VF.ttf"
    def draw(n):
        return reel.frame(n, shots, grain, font, font)
    for i, n in enumerate((158,203,248)):
        assert draw(n).getpixel((540, 900)) == (i*80, 0, 0)
    assert draw(330).tobytes() == draw(359).tobytes()
    reel.Image.new('RGBA',(390,844),(255,0,0,0)).save(root/'selected.png')
    try:
        reel.proof(root, [504]*3)
    except ValueError as exc:
        assert 'opaque' in str(exc)
    else:
        raise AssertionError('hidden pixels')
    reel.Image.new('RGB',(390,844),(80,0,0)).save(root/'selected.png')
    times = [n/30 for n in range(360)]
    reel.check_clock(times)
    times[135] += .015
    try:
        reel.check_clock(times)
    except ValueError:
        pass
    else:
        raise AssertionError('drifting cut')
    reel.score(root/'mix.wav')
    with wave.open(str(root/'mix.wav')) as wav:
        assert wav.getnframes() == 12*48000 and wav.getnchannels() == 2
    shots[0].save(root/'selected.png', format='JPEG')
    try:
        reel.proof(root, [504]*3)
    except OSError:
        pass
    else:
        raise AssertionError('non-PNG input')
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
