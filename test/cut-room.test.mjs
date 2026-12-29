// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';

test('locate the single flash by decoded ordinal even with repeated timestamps and irregular gaps', () => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const fixture = String.raw`
import av, contextlib, hashlib, io, json, os, re, runpy, shlex, shutil, socket, subprocess, sys, tempfile, zipfile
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
    guide = Path(sys.argv[1]).parents[2]/"hildegard-sound/references/delivery.md"
    command = shlex.split(re.search(r"\x60(ffmpeg [^\x60]+)\x60", guide.read_text(encoding="utf8")).group(1))
    assert command[0] == "ffmpeg"
    if shutil.which("ffmpeg"):
        master = root/"film.mp4"
        # Prove that forcing the container works even with a playable local playlist.
        subprocess.run(["ffmpeg", "-n", "-f", "lavfi", "-i", "sine=duration=0.4", "-c:a", "aac",
                        "-f", "mpegts", "sample.ts"], cwd=root, check=True, capture_output=True, timeout=12)
        master.write_text("ffconcat version 1.0\nfile sample.ts\n")
        result = subprocess.run(command, cwd=root, capture_output=True, timeout=12)
        assert result.returncode and not (root/"decoded.wav").exists(), "followed second input"
        master.write_text("#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:1\n#EXTINF:0.4,\nsample.ts\n#EXT-X-ENDLIST\n")
        result = subprocess.run(command, cwd=root, capture_output=True, timeout=12)
        assert result.returncode and not (root/"decoded.wav").exists(), "followed local playlist"
        master.unlink()
        assert command.index("-protocol_whitelist") < command.index("-i")
        assert command[command.index("-protocol_whitelist")+1] == "file"
        fake.rename(master)
        result = subprocess.run(command, cwd=root, capture_output=True, timeout=6)
        assert result.returncode and not (root/"decoded.wav").exists()
        master.rename(fake)
        subprocess.run(["ffmpeg", "-n", "-f", "lavfi", "-i", "sine=duration=0.4", "-c:a", "aac",
                        "film.mp4"], cwd=root, check=True, capture_output=True, timeout=12)
        subprocess.run(command, cwd=root, check=True, capture_output=True, timeout=12)
        with av.open(str(root/"decoded.wav")) as stream:
            assert sum(frame.samples for frame in stream.decode(audio=0)) > 16000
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
    # A nonsquare source with a square subject catches stretching and misordered frames.
    sequence = root/"sequence.mkv"
    with av.open(str(sequence), "w") as mux:
        stream = mux.add_stream("ffv1", rate=24)
        stream.width, stream.height, stream.pix_fmt = 640, 320, "bgr0"
        for i in range(13):
            picture = Image.new("RGB", (640, 320), "black")
            picture.paste((40 + i*15, 190, 70), (240,80,400,240))
            mux.mux(stream.encode(av.VideoFrame.from_image(picture)))
        mux.mux(stream.encode())
    for rival in ([9,2,6], [2,9], [6]):
        output = root/("order%d.zip" % len(rival))
        proc = run(sequence, "9", "2", "6", "--compare", *map(str, rival), target=output.name)
        assert proc.returncode == 0, proc.stderr
        with zipfile.ZipFile(output) as archive:
            report = json.loads(archive.read("report.json"))
            assert report["marks"] == [2,6,9]
            assert report["sheets"] == {"source.png": [2,6,9], "alternative.png": rival}
            for name, order in report["sheets"].items():
                sheet = Image.open(io.BytesIO(archive.read(name)))
                assert sheet.width == len(order)*2*sheet.height
                assert sheet.width <= len(order)*288 and sheet.height <= 224
                for n, mark in enumerate(order):
                    cell = sheet.crop((2*n*sheet.height, 0, 2*(n+1)*sheet.height, sheet.height))
                    assert cell.getpixel((cell.width//2, cell.height//2)) == (40+mark*15,190,70)
                    mask = cell.getchannel("G").point(lambda v: 255 if v > 95 else 0)
                    x0,y0,x1,y1 = mask.getbbox()
                    assert abs((x1-x0) - (y1-y0)) <= 1
        prior = output.read_bytes()
        again = run(sequence, "9", "2", "6", "--compare", "9", target=output.name)
        assert again.returncode == 2 and b"already exists" in again.stderr and output.read_bytes() == prior
    ordered = list(range(12))
    output = root/"two-rows.zip"
    proc = run(sequence, *map(str, ordered), "--compare", *map(str, reversed(ordered)), target=output.name)
    assert proc.returncode == 0, proc.stderr
    with zipfile.ZipFile(output) as archive:
        sheet = Image.open(io.BytesIO(archive.read("alternative.png")))
        w, h = sheet.width//6, sheet.height//2
        assert [sheet.getpixel(((i%6)*w+w//2, (i//6)*h+h//2))[0] for i in ordered] == [
            40 + 15 * index for index in reversed(ordered)]
    # Store a display-square landmark flush with the right edge of a nonsquare raster.
    for width, height, sar, side, expected in [(720,576,Fraction(16,15),150,(288,216)),
                                                (360,640,Fraction(1),160,(126,224))]:
        path = root/("shape%d.mov" % width)
        with av.open(str(path), "w") as mux:
            stream = mux.add_stream("png", rate=24)
            stream.width, stream.height, stream.pix_fmt = width, height, "rgb24"
            stream.codec_context.sample_aspect_ratio = sar
            for color in ("red", "lime"):
                picture = Image.new("RGB", (width,height), "black")
                picture.paste(color, (width-side,height-160,width,height))
                mux.mux(stream.encode(av.VideoFrame.from_image(picture)))
            mux.mux(stream.encode())
        with av.open(str(path)) as movie:
            assert movie.streams.video[0].sample_aspect_ratio == sar
        for rival in ([1,0], [1]):
            output = root/("shapes%d-%d.zip" % (width,len(rival)))
            proc = run(path, "1", "0", "--compare", *map(str, rival), target=output.name)
            assert proc.returncode == 0, proc.stderr
            with zipfile.ZipFile(output) as archive:
                raw = Image.open(io.BytesIO(archive.read("frame-00000000.png")))
                assert raw.size == (width,height) and raw.getbbox() == (width-side,height-160,width,height)
                for name, order in [("source.png", [0,1]), ("alternative.png", rival)]:
                    sheet = Image.open(io.BytesIO(archive.read(name)))
                    w,h = expected
                    assert sheet.size == (w*len(order),h), (sheet.size, expected, sar)
                    for n, mark in enumerate(order):
                        cell = sheet.crop((n*w,0,(n+1)*w,h))
                        mask = cell.getchannel(mark).point(lambda v: 255 if v >= 128 else 0)
                        x0,y0,x1,y1 = mask.getbbox()
                        assert (x1,y1) == (w,h) and abs((x1-x0) - (y1-y0)) <= 1
    refused(run(sequence, "2", "--compare", "2"), "2 to 12 distinct source frames")
    for marks, rival in [([2,2,9], [9]), ([2,9], [9,9]), ([9,2], [2,9]),
                         ([2,9], [3]), ([2,9], [14]), (range(13), [1]), ([2,9], [])]:
        refused(run(sequence, *map(str, marks), "--compare", *map(str, rival)), "error:")
    refused(run(sequence, "2", "13", "--compare", "2"), "outside the decoded video")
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
        saved_source = root/"saved.mkv"
        original_open = os.open
        def redirected(path, flags, *args, **kw):
            if Path(path) == source:
                source.rename(saved_source)
                source.symlink_to(saved_source)
            return original_open(path, flags, *args, **kw)
        with contextlib.chdir(root), patch("os.open", redirected):
            try:
                tool["review"](source, "redirected.zip", {1})
                raise AssertionError("followed a replacement link")
            except OSError:
                assert source.is_symlink()
        source.unlink()
        saved_source.rename(source)
    def short_write(packet, out):
        out.write(packet.read(9))
        raise OSError("no space")
    old = Path.cwd()
    try:
        os.chdir(root)
        with patch("shutil.copyfileobj", short_write):
            try:
                tool["review"](source, "partial.zip", {1})
                raise AssertionError("write failure undetected")
            except OSError as exc:
                assert "no space" in str(exc)
        partial = Path("partial.zip")
        saved = partial.read_bytes()
        assert len(saved) == 9
        refused(run(source, "1", target="partial.zip"), "already exists")
        assert partial.read_bytes() == saved
        assert run(source, "1", target="next.zip").returncode == 0
        with zipfile.ZipFile("next.zip") as archive:
            rows = json.loads(archive.read("report.json"))["frames"]
            assert [r["index"] for r in rows] == [0,1,2]
            assert [r["seconds"] for r in rows] == [0,0.04,0.04]
            assert [r["mean_abs_rgb"] for r in rows] == [None,255,255]
            assert [Image.open(io.BytesIO(archive.read(r["file"]))).getpixel((0,0))[0] for r in rows] == [0,255,0]
    finally:
        os.chdir(old)
    proc = run(source, "0", "1", "5")
    assert proc.returncode == 0, proc.stderr
    saved = dest.read_bytes()
    result = run(source, "2")
    assert result.returncode == 2 and b"already exists" in result.stderr and dest.read_bytes() == saved
    with zipfile.ZipFile(dest) as archive:
        data = json.loads(archive.read("report.json"))
        pixels = [Image.open(io.BytesIO(archive.read(r["file"]))).getpixel((0,0))[0] for r in data["frames"]]
    assert "sheets" not in data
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
