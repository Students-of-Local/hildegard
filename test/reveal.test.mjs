// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';

test('compare every reveal frame against a synchronized lossless control', () => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const fixture = `
import av, runpy, subprocess, sys, tempfile
from fractions import Fraction
from pathlib import Path
from PIL import Image

tool = sys.argv[1]
compare = runpy.run_path(tool)["compare"]
def frame(pts, rate, dots):
    img = Image.new("RGB", (16,16))
    for x in range(dots):
        img.putpixel((x,0), (255,255,255))
    f = av.VideoFrame.from_image(img)
    f.time_base = Fraction(1,rate)
    f.pts = pts
    return f
assert "3/3" in compare([frame(2,50,3)], [frame(1,25,0)], 0, 1, (0,0,3,1), 3)
for control, reason in [(frame(2,25,0),"timestamps"), (frame(None,25,0),"missing timestamp")]:
    try: compare([frame(2,50,3)], [control], 0, 1, (0,0,3,1), 3)
    except ValueError as e: assert reason in str(e), e
    else: raise AssertionError(reason)

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    def render(name, cues, size, shift=0):
        path = root/name
        with av.open(str(path),"w") as mux:
            stream = mux.add_stream("ffv1",rate=25)
            stream.width,stream.height,stream.pix_fmt = *size,"bgr0"
            stream.codec_context.time_base = Fraction(1,1000)
            for i, n in enumerate(cues):
                img = Image.new("RGB",size,(24,31,40))
                img.putpixel((0,i), (23,31,60))
                for x in range(n):
                    img.putpixel((5+x,4), (210,183,42))
                f = av.VideoFrame.from_image(img)
                f.time_base = Fraction(1,1000)
                f.pts = [0,41,83,120,174][i] + (shift if i==3 else 0)
                for packet in stream.encode(f): mux.mux(packet)
            for packet in stream.encode(): mux.mux(packet)
        return path
    for size in [(32,18),(18,32)]:
        control = render("hidden.mkv",[0]*5,size)
        def check(cues, why=None, shift=0):
            shot = render("shown.mkv",cues,size,shift)
            r = subprocess.run([sys.executable,tool,str(shot),str(control),"--first","2","--hold","2",
                                "--box","5","4","8","5","--pixels","3"],capture_output=True,text=True)
            if why is None: assert r.returncode==0 and "5 frames compared, minimum 3/3" in r.stdout, r
            else: assert r.returncode!=0 and why in r.stderr, r
        check([0,0,3,3,0])
        check([0,1,3,3,0],"frame 1: early change")
        check([0,0,0,3,3],"frame 2: only 0")
        check([0,0,3,0,3],"frame 3: only 0")
        check([0,0,1,3,0],"frame 2: only 1")
        check([0,0,4,3,0],"frame 2: outside box (1 changed)")
        check([0,0,3,3,4],"frame 4: outside box (1 changed)")
        check([0,0,3,3],"frame 4: unequal frame counts")
        check([0,0,3,3,0],"frame 3: unequal",1)
print("paired controls passed")
`;
  const result = spawnSync(
    python,
    ['-B', '-c', fixture, resolve('skills/hildegard-motion/scripts/check_reveal.py')],
    {
      encoding: 'utf8',
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /paired controls passed/);
});
