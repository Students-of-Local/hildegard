// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

test('cue boundaries drive stems and poster without overwriting takes', () => {
  const py = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const script = `
import tempfile, wave, sys, unittest
from pathlib import Path
sys.path.insert(0, 'skills/hildegard-motion/scripts')
from cues import render, sample
from PIL import Image
assert sample(1700, 29.97) == round(1700 * 48000 / 29.97)
with tempfile.TemporaryDirectory() as root:
    dest = Path(root)/'take'
    spec = dict(size=[256,144], fps=29.97, frames=7, colors=['black','white','red'],
                cues=[[0,'A',48,False],[3,'B',55,True]])
    render(spec, dest)
    render(spec, Path(root)/'print', 3)
    assert (dest/'000003.png').read_bytes() == (Path(root)/'print/000003.png').read_bytes()
    spec['cues'][0][1] = None
    render(spec, Path(root)/'bare', 2)
    def pixels(path):
        with Image.open(path) as image: return set(image.getdata())
    art = pixels(Path(root)/'bare/000002.png')
    assert len(art) > 1 and (255,255,255) not in art
    assert (255,255,255) in pixels(dest/'000002.png')
    for stem in ['keys', 'hits']:
        with wave.open(str(dest/(stem+'.wav'))) as f:
            assert f.getnframes() == sample(7,29.97)
            f.setpos(sample(3,29.97)-1)
            assert f.readframes(2) == bytes(4) and any(f.readframes(500))
    unittest.TestCase().assertRaises(FileExistsError, render, spec, dest)
    spec['cues'][1][0] = 0
    unittest.TestCase().assertRaises(ValueError, render, spec, Path(root)/'bad')
`;
  const run = spawnSync(py, ['-B', '-c', script], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
});
