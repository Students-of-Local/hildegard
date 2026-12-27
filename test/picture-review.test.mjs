// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';

test('compare encoded subject, crop and claim revisions on the actual presentation clock', () => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const fixture = `
import av, hashlib, io, json, subprocess, sys, tempfile, zipfile
from fractions import Fraction
from pathlib import Path
from PIL import Image, ImageDraw

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    source = root/"study.mov"
    approved = {"rate": "3 of 8 trays sprouted by day 6", "idea": "Hypothesis: warmth helps"}
    def encode(fixed):
        seen = []
        with av.open(str(source), "w") as mux:
            v = mux.add_stream("png", rate=25)
            v.width, v.height, v.pix_fmt = 384, 256, "rgb24"
            v.codec_context.time_base = Fraction(1, 1000)
            v.set_display_rotation(90)
            for i, t in enumerate([0, 41, 192, 245]):
                # Displayed subject x=64..127, y=96..159. Motion outside it is independent.
                image = Image.new("RGB", (256,384), "black")
                if fixed and i >= 2:
                    image.paste("red", (64,96,128,160))
                if not fixed and i == 2:
                    image.paste("white", (0,0,256,80))
                if i:
                    lines = approved if fixed or i > 1 else {"rate":"3 of 8 sprouted by day 6","idea":"Warmth helps"}
                    for j,(key,text) in enumerate(lines.items()):
                        ImageDraw.Draw(image).text((10,190+j*17), text, fill="white")
                        seen.append([key,i,text])
                frame = av.VideoFrame.from_image(image.transpose(Image.Transpose.ROTATE_270))
                frame.pts, frame.time_base = t, Fraction(1,1000)
                mux.mux(v.encode(frame))
            mux.mux(v.encode())
        return dict(sha256=hashlib.sha256(source.read_bytes()).hexdigest(), subject=[64,96,64,64],
                    previews=[[128,192],[128,64]], approved=approved, seen=seen)
    def run(plan, target, error=None, *, study=True, wire=None, marks=("1","2","3")):
        original = source.read_bytes()
        dest = root/target
        old = dest.read_bytes() if dest.exists() else None
        r = subprocess.run([sys.executable, "-I", sys.argv[1], source, target, *marks, "--picture"],
                           cwd=root, input=wire or json.dumps(plan).encode(), capture_output=True, timeout=12)
        assert source.read_bytes() == original
        if error:
            assert r.returncode == 2 and error in r.stderr.decode(), r.stderr
            assert (dest.read_bytes() if dest.exists() else None) == old
            return
        assert r.returncode == 0, r.stderr
        with zipfile.ZipFile(dest) as z:
            data = json.loads(z.read("report.json"))
            assert data["sha256"] == plan["sha256"]
            rows = data["frames"]
            assert [r["seconds"] for r in rows] == [0,0.041,0.192,0.245]
            row = rows[2]
            if not study:
                return data, row
            assert row["size"] == [256,384] and row["rotation_ccw"] == 90
            assert row["coded_size"] == [384,256] and data["picture"]["subject"] == [64,96,64,64]
            full, wide = row["previews"]
            assert full["crop_ltrb"] == [0,0,256,384] and full["subject_fraction"] == 1
            assert wide["crop_ltrb"] == [0,128,256,256] and wide["subject_fraction"] == 0.5
            for item, point in [(full,(48,64)), (wide,(48,8))]:
                p = Image.open(io.BytesIO(z.read(item["file"])))
                assert p.size == tuple(item["size"])
                assert p.getpixel(point)[0] == (255 if row["subject_mean_abs_rgb"] else 0)
            return data, row
    bad = encode(False)
    data, row = run(bad, "before.zip")
    assert row["subject_mean_abs_rgb"] == 0 and row["outside_mean_abs_rgb"] > 40
    assert [(c["id"],c["frame"],c["seconds"]) for c in data["claim_differences"]] == [
        ("rate",1,0.041),("idea",1,0.041)]
    run(bad,"before.zip","already exists")
    fixed = encode(True)
    run(bad,"stale.zip","source digest")
    # An editor picks the subject in the first ZIP, without a precomputed transform.
    subprocess.run([sys.executable,"-I",sys.argv[1],source,"first.zip","2"],cwd=root,check=True)
    with zipfile.ZipFile(root/"first.zip") as z:
        first = json.loads(z.read("report.json"))
        ref = first["frames"][1]
        assert ref["size"] == [384,256] and ref["display_size"] == [256,384]
        face = Image.open(io.BytesIO(z.read(ref["display_file"])))
        left,top,right,bottom = face.crop((0,0,256,180)).getbbox()
        fixed.update(sha256=first["sha256"],subject=[left,top,right-left,bottom-top])
    data, row = run(fixed,"after.zip")
    assert row["subject_mean_abs_rgb"] == 85 and row["outside_mean_abs_rgb"] == 0
    assert data["claim_differences"] == [] and data["review_required"]
    run(dict(fixed,subject=[64,96,500,40]),"outside.zip","subject")
    run(dict(fixed,previews=[[True,100]]),"size.zip","preview")
    run(dict(fixed,seen=[["rate",8,"late"]]),"unseen.zip","observation")
    missing,_ = run(dict(fixed,seen=[]),"missing.zip")
    assert {d["id"] for d in missing["claim_differences"]} == set(approved)
    wire = json.dumps(fixed).encode().ljust(65536)
    run(fixed,"limit.zip",wire=wire)
    run(fixed,"excess.zip","64 KiB",wire=wire+b" ")
    run(fixed,"dupe.zip","duplicate picture key",wire=b'{"seen":[],'+wire[1:].rstrip())
    run(fixed,"marks.zip","24 marks",marks=list(map(str,range(25))))
    # A text-free horizontal study. Restage the subject itself for a narrow crop.
    for x, coverage in [(0,0), (96,0), (160,1)]:
        with av.open(str(source), "w") as mux:
            v = mux.add_stream("png",rate=25)
            v.width, v.height, v.pix_fmt = 384,256,"rgb24"
            v.codec_context.time_base = Fraction(1,1000)
            for i,t in enumerate([0,41,192,245]):
                image = Image.new("RGB",(384,256),"black")
                image.paste("blue",(x,48,x+32,96))
                frame = av.VideoFrame.from_image(image)
                frame.pts, frame.time_base = t,Fraction(1,1000)
                mux.mux(v.encode(frame))
            mux.mux(v.encode())
        brief = dict(sha256=hashlib.sha256(source.read_bytes()).hexdigest(),subject=[x,48,32,48],
                     previews=[[96,64],[64,128]])
        data, row = run(brief, f"hold-{x}.zip",study=False)
        assert row["rotation_ccw"] == 0 and row["subject_mean_abs_rgb"] == row["outside_mean_abs_rgb"] == 0
        assert [item["subject_fraction"] for item in row["previews"]] == [1,coverage]
        assert data["review_required"]
        with zipfile.ZipFile(root/f"hold-{x}.zip") as z:
            narrow = Image.open(io.BytesIO(z.read(row["previews"][1]["file"])))
            assert bool(narrow.getbbox()) == bool(coverage)
        if x == 96:
            # Crop edges at 128.5 and 255.5. No excluded blue pixels may bleed in.
            slim = dict(brief,previews=[[127,256]])
            _, alt = run(slim,"fraction.zip",study=False)
            with zipfile.ZipFile(root/"fraction.zip") as z:
                view = alt["previews"][0]
                assert view["subject_fraction"] == 0
                assert Image.open(io.BytesIO(z.read(view["file"]))).getbbox() is None
    for sar in (1,2):
        with av.open(str(source),"w") as mux:
            v = mux.add_stream("png",rate=25)
            v.width,v.height,v.pix_fmt = 96,64,"rgb24"
            v.codec_context.sample_aspect_ratio = v.sample_aspect_ratio = Fraction(sar,1)
            for _ in range(24):
                mux.mux(v.encode(av.VideoFrame.from_image(Image.new("RGB",(96,64),"green"))))
            mux.mux(v.encode())
        packet = dict(sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                      subject=[0,0,32,32],previews=[[48,32]])
        if sar == 2:
            run(packet,"anamorphic.zip","non-square")
        else:
            subprocess.run([sys.executable,"-I",sys.argv[1],source,"all.zip",*map(str,range(24)),
                            "--picture"],cwd=root,input=json.dumps(packet).encode(),check=True)
            with zipfile.ZipFile(root/"all.zip") as z:
                assert len(json.loads(z.read("report.json"))["frames"]) == 24

`;
  const result = spawnSync(
    python,
    ['-I', '-c', fixture, resolve('skills/hildegard-video-edit/scripts/cut_room.py')],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
});
