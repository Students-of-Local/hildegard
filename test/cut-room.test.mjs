// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';

test('locate the single flash by decoded ordinal even with repeated timestamps and irregular gaps', () => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const fixture = String.raw`
import av, hashlib, io, json, os, runpy, socket, subprocess, sys, tempfile, zipfile
from unittest.mock import patch
from fractions import Fraction
from pathlib import Path
from PIL import Image

with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
    root = Path(tmp)
    source, dest = root/"film.mkv", root/"evidence.zip"
    with av.open(str(source), "w") as mux:
        stream = mux.add_stream("ffv1", rate=25)
        stream.width, stream.height, stream.pix_fmt = 16, 16, "bgr0"
        stream.codec_context.time_base = Fraction(1, 1000)
        for pts, value in zip((0,40,40,180,206,240), (0,255,0,0,60,90)):
            f = av.VideoFrame.from_image(Image.new("RGB", (16,16), (value,)*3))
            f.pts, f.time_base = pts, stream.codec_context.time_base
            mux.mux(stream.encode(f))
        mux.mux(stream.encode())
    def run(path, *marks, target=dest.name):
        proc = subprocess.run([sys.executable, "-I", sys.argv[1], path, target, *marks], cwd=root,
                              timeout=12, capture_output=True)
        return proc
    def refused(proc, reason):
        assert proc.returncode == 2 and reason in proc.stderr.decode(), (proc.returncode, proc.stderr)
        assert not dest.exists()
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    listener.setblocking(False)
    fake = root/"list.mp4"
    fake.write_text("#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\nhttp://127.0.0.1:%d/x.ts\n#EXT-X-ENDLIST\n" % listener.getsockname()[1])
    refused(run(fake, "0"), "error:")
    try:
        listener.accept()
        raise AssertionError("playlist opened a secondary resource")
    except BlockingIOError:
        pass
    refused(run(source, "-1"), "frame numbers start at zero")
    refused(run(source, "1", "6"), "outside the decoded video")
    refused(run(source, "1", target=r"\\server\share\review.zip"), "plain ZIP name")
    refused(run(source, "1", target="../other.zip"), "plain ZIP name")
    refused(run(source, "1", target="audio:track.zip"), "plain ZIP name")
    tool = runpy.run_path(sys.argv[1])
    with patch("pathlib.Path.stat", side_effect=AssertionError):
        try:
            tool["review"](source, r"\\server\share\review.zip", {1})
        except ValueError as exc:
            assert "plain ZIP name" in str(exc)
        else:
            raise AssertionError("network destination accepted")
    class Broken:
        is_corrupt = True
    try:
        tool["extract"]([None, None, None, Broken()], {5}, None)
    except ValueError as exc:
        assert "frame 3" in str(exc)
    else:
        raise AssertionError("corrupt comparison accepted")
    if os.name != "nt":
        other = root/"other"
        other.write_bytes(b"untouched")
        dest.symlink_to(other)
        p = run(source, "1")
        assert p.returncode == 2 and b"already exists" in p.stderr and other.read_bytes() == b"untouched"
        dest.unlink()
        # Insert a conflicting link after the last frame was extracted.
        original = tool["extract"]
        def swap(*args):
            result = original(*args)
            dest.symlink_to(other)
            return result
        with patch.dict(tool["review"].__globals__, extract=swap):
            old = Path.cwd()
            try:
                os.chdir(root)
                tool["review"](source, dest.name, {1})
                raise AssertionError("replaced destination accepted")
            except FileExistsError:
                assert dest.is_symlink() and other.read_bytes() == b"untouched"
            finally:
                os.chdir(old)
        dest.unlink()
    proc = run(source, "0", "1", "5")
    assert proc.returncode == 0, proc.stderr
    saved = dest.read_bytes()
    result = run(source, "2")
    assert result.returncode == 2 and b"already exists" in result.stderr and dest.read_bytes() == saved
    with zipfile.ZipFile(dest) as archive:
        data = json.loads(archive.read("report.json"))
        pixels = [Image.open(io.BytesIO(archive.read(r["file"]))).getpixel((0,0))[0] for r in data["frames"]]
    assert data["sha256"] == hashlib.sha256(source.read_bytes()).hexdigest()
    rows = data["frames"]
    assert [r["index"] for r in rows] == [0,1,2,4,5]
    assert [r["seconds"] for r in rows] == [0,0.04,0.04,0.206,0.24]
    assert [r["mean_abs_rgb"] for r in rows] == [None,255,255,60,30]
    assert pixels == [0,255,0,60,90]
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
