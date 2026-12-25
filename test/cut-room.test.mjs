// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';

test('locate the single flash by decoded ordinal even with repeated timestamps and irregular gaps', () => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const fixture = `
import av, hashlib, json, socket, subprocess, sys, tempfile
from fractions import Fraction
from pathlib import Path
from PIL import Image

with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
    root = Path(tmp)
    source, dest = root/"film.mkv", root/"evidence"
    with av.open(str(source), "w") as mux:
        stream = mux.add_stream("ffv1", rate=25)
        stream.width, stream.height, stream.pix_fmt = 16, 16, "bgr0"
        stream.codec_context.time_base = Fraction(1, 1000)
        for pts, value in zip((0,40,40,180,206,240), (0,255,0,0,60,90)):
            f = av.VideoFrame.from_image(Image.new("RGB", (16,16), (value,)*3))
            f.pts, f.time_base = pts, stream.codec_context.time_base
            mux.mux(stream.encode(f))
        mux.mux(stream.encode())
    def run(path, *marks):
        proc = subprocess.run([sys.executable, "-I", sys.argv[1], path, dest, *marks],
                              timeout=12, capture_output=True)
        return proc.returncode
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    listener.setblocking(False)
    fake = root/"list.mp4"
    fake.write_text("#EXTM3U\\n#EXT-X-TARGETDURATION:2\\n#EXTINF:2,\\nhttp://127.0.0.1:%d/x.ts\\n#EXT-X-ENDLIST\\n" % listener.getsockname()[1])
    assert run(fake, "0") and not dest.exists()
    try:
        listener.accept()
        raise AssertionError("playlist opened a secondary resource")
    except BlockingIOError:
        pass
    assert run(source, "-1") and run(source, "1", "6") and not dest.exists()
    assert run(source, "0", "1", "5") == 0
    report = dest/"report.json"
    saved = report.read_bytes()
    assert run(source, "2") and report.read_bytes() == saved
    data = json.loads(saved)
    assert data["sha256"] == hashlib.sha256(source.read_bytes()).hexdigest()
    rows = data["frames"]
    assert [r["index"] for r in rows] == [0,1,2,4,5]
    assert [r["seconds"] for r in rows] == [0,0.04,0.04,0.206,0.24]
    assert [r["mean_abs_rgb"] for r in rows] == [None,255,255,60,30]
    assert [Image.open(dest/r["file"]).getpixel((0,0))[0] for r in rows] == [0,255,0,60,90]
`;
  const r = spawnSync(
    python,
    ['-I', '-c', fixture, resolve('skills/hildegard-video-edit/scripts/cut_room.py')],
    {
      encoding: 'utf8',
    },
  );
  assert.equal(r.status, 0, r.stderr);
});
