// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';

test('compare every reveal frame against a synchronized lossless control', () => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const fixture = `
import numpy as np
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

def reject(shot, control, reason):
    try: compare(shot, control, 1, 2, (0,0,4,1), 1)
    except ValueError as e: assert reason in str(e), e
    else: raise AssertionError(reason)

base = [frame(i,25,0) for i in range(3)]
shown = [frame(i,25,n) for i,n in enumerate([0,2,3])]
assert "minimum 2/4" in compare(shown, base, 1, 2, (0,0,4,1), 1)
reject(shown[:2], base[:2], "only 2 frames")
for last in (0,1):
    reject(shown[:2]+[frame(last,25,3)], base[:2]+[frame(last,25,0)], "non-increasing")
def precise(value):
    data = np.zeros((16,16,3), dtype=np.uint16)
    data[0,0,0] = value
    f = av.VideoFrame.from_ndarray(data,format="rgb48le")
    f.time_base, f.pts = Fraction(1,25), 0
    return f
for a,b in [(precise(1),precise(0)), (base[0],precise(1)), (precise(1),base[0])]:
    reject([a]+shown[1:], [b]+base[1:], "unsupported pixel format")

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
        def check(cues, why=None, shift=0, dimensions=None):
            shot = render("shown.mkv",cues,dimensions or size,shift)
            r = subprocess.run([sys.executable,tool,str(shot),str(control),"--first","2","--hold","2",
                                "--box","5","4","8","5","--pixels","3"],capture_output=True,text=True)
            if why is None: assert r.returncode==0 and "5 frames compared, minimum 3/3" in r.stdout, r
            else: assert r.returncode!=0 and why in r.stderr, r
        check([0,0,3,3,0])
        check([0,0,3,3,0],"dimensions",dimensions=size[::-1])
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
    ['-E', '-B', '-c', fixture, resolve('skills/hildegard-motion/scripts/check_reveal.py')],
    {
      encoding: 'utf8',
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /paired controls passed/);
});
