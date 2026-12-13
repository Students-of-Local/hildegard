// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { it } from 'node:test';

const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
const check = resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/check_demo.py');

it('checks a result in presentation time, including every picture of a short-lived change', () => {
  execFileSync(python, ['-I', '-c', probe, check], { encoding: 'utf8' });
});

// Keep the decoder loaded across cases. Each clip has motion outside the marked target.
const probe = `
import io, json, runpy, sys, tempfile
from contextlib import redirect_stdout
from fractions import Fraction
from pathlib import Path
import av
from PIL import Image, ImageDraw

script = sys.argv[1]
main = runpy.run_path(script)["main"]
beat = dict(box=[32,32,256,128], before=0, result=1, line=[47,62,226,24])

def render(mode):
    with av.open(str(movie), "w") as out:
        v = out.add_stream("libx264", rate=100)
        v.width, v.height = 320, 200
        v.time_base = v.codec_context.time_base = Fraction(1,100)
        extra = {"flash":[101,102,104], "undo":[101,102,104], "edge":[180], "later":[181]}
        for t in [0,50,100,*extra.get(mode, []),200,400]:
            img = Image.new("RGB", (320,200), "#335576" if t < 100 else "#ae5588")
            draw = ImageDraw.Draw(img)
            draw.rectangle((32,32,287,159), "#111111")
            if t >= 100 and mode != "miss" and not (mode == "undo" and t >= 104):
                replaced = t >= {"flash":104, "edge":180, "later":181}.get(mode, 500)
                color = "#ef3344" if replaced else "#efefef"
                draw.line((60,76,260,76), fill="#262626")
                draw.rectangle((60,70,260,75 if mode == "tiny" else 76), color)
            frame = av.VideoFrame.from_image(img)
            frame.pts, frame.time_base = t, Fraction(1,100)
            out.mux(v.encode(frame))
        out.mux(v.encode())

def run(beats, expected):
    sheet = root / f"{len(list(root.glob('*.png')))}.png"
    spec.write_text(json.dumps(beats), encoding="utf-8")
    sys.argv = [script, str(movie), str(spec), str(sheet)]
    log = io.StringIO()
    try:
        with redirect_stdout(log):
            status = main()
    except ValueError as e:
        assert expected and expected in str(e), e
        return
    assert status == int(bool(expected)) and expected in log.getvalue(), log.getvalue()
    with Image.open(sheet) as image:
        image.verify()

with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    movie, spec = root/"test.mp4", root/"beats.json"
    render("good")
    run([beat], "")
    run([dict(beat, result=3)], "")
    run([dict(beat, result=3.1)], "more than 3 s")
    run([dict(beat, result=3.3)], "need decoded video")
    run([dict(beat, before=True)], "numeric")
    run([dict(box=[0,0,1,200], before=0, result=1)], "")
    run([dict(beat, line=[0,0,10,10])], "bounds")
    run([beat, beat], "nonoverlapping")
    run([dict(beat, box=[0,0,321,200])], "bounds")
    run([], "1 to 24")
    for mode, issue in [("tiny","ink below"), ("miss","too little change"),
                        ("undo","did not hold"), ("flash","did not hold"),
                        ("edge","did not hold"), ("later","")]:
        render(mode)
        run([beat], issue)
`;
