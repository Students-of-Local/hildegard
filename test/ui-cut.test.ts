// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { it } from 'node:test';
import { take } from '../skills/hildegard-video-edit/scripts/ui_take.mjs';

it('rejects a moving state instead of freezing an arbitrary frame', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'take-'));
  let n = 0;
  const page = {
    viewportSize: () => ({ width: 390, height: 844 }),
    evaluate: async () => ({ css: [390, 844], dpr: 2 }),
    screenshot: async () => Buffer.of(n++),
  };
  try {
    await assert.rejects(
      take(page, join(dir, 'out'), async (hold: (frames: number) => Promise<void>) => hold(30)),
      /Moving UI/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('uses device pixels even on a page with a wider layout viewport', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'layout-'));
  const png = Buffer.alloc(24);
  png.writeUInt32BE(780, 16);
  png.writeUInt32BE(1688, 20);
  const page = {
    viewportSize: () => ({ width: 390, height: 844 }),
    evaluate: async () => ({ css: [980, 2120], dpr: 2 }),
    screenshot: async () => png,
  };
  const story = async (hold: (frames: number) => Promise<void>) => hold(30);
  try {
    await take(page, join(dir, 'good'), story);
    const doc = JSON.parse(await readFile(join(dir, 'good', 'take.json'), 'utf8'));
    assert.deepEqual(doc.size, [780, 1688]);
    await assert.rejects(
      take(page, join(dir, 'changed'), async (hold: (frames: number) => Promise<void>) => {
        await hold(30);
        page.viewportSize = () => ({ width: 390, height: 843 });
        png.writeUInt32BE(1686, 20);
        await hold(30);
      }),
      /Changed viewing conditions/,
    );
    page.viewportSize = () => ({ width: 390, height: 844 });
    png.writeUInt32BE(1686, 20);
    await assert.rejects(take(page, join(dir, 'bad'), story), /device viewport/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('routes silent UI proofs before ordinary clips in Local Studio', async () => {
  const doc = await readFile(
    resolve(import.meta.dirname, '../local-studio/hildegard/skills/hildegard-video-edit/SKILL.md'),
    'utf8',
  );
  assert.match(doc, /ui-edit\.md.*silent proofs.*ui_cut\.py.*other clips.*cut_reel\.py.*check_video\.py/);
});

it('exempts silent UI proofs from audio checks in both installs', async () => {
  for (const root of ['../', '../local-studio/hildegard/']) {
    const doc = await readFile(
      resolve(import.meta.dirname, root, 'skills/hildegard-video-edit/SKILL.md'),
      'utf8',
    );
    assert.match(doc, /silent UI proof.*ui_cut\.py.*skip.*AAC.*loudness/i);
    assert.match(doc, /## 8\. Deliver\s+For a silent UI proof/);
  }
});

it('checks native pixels and the frame clock across editorial gaps', () => {
  execFileSync(process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'), [
    '-I',
    '-c',
    probe,
    resolve(import.meta.dirname, '../skills/hildegard-video-edit/scripts/ui_cut.py'),
  ]);
});

const probe = `
from pathlib import Path
from fractions import Fraction
import hashlib, json, sys, runpy, tempfile
import av
from PIL import Image, ImageDraw

lib=runpy.run_path(sys.argv[1])
check, render=lib['check'], lib['render']
def reject(reason,fn,*args):
    try:
        fn(*args)
    except ValueError as ex:
        assert reason in str(ex), ex
    else:
        raise AssertionError(reason)

with tempfile.TemporaryDirectory() as td:
    root=Path(td)/"take"
    root.mkdir()
    spec=root/'take.json'
    holds=[]
    for n in range(2):
        img=Image.new('RGB',(320,180),'white')
        ImageDraw.Draw(img).rectangle((16+n*40,15,35+n*40,36),fill='black')
        path=root/f'{n}.png'
        img.save(path)
        holds.append(dict(start=n*30,frames=30,sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
    def save(seq,size=[320,180],scale=2):
        spec.write_text(json.dumps(dict(fps=30,size=size,environment=dict(viewport=[size[0]//2,size[1]//2],dpr=scale),holds=seq)))
    save(holds)
    clean=root/'clean.mp4'
    render(root,clean)
    check(root,clean)
    save(holds,scale=1)
    reject('viewport',check,root,clean)
    reject('viewport',render,root,root/'scale.mp4')
    holds[1]['start']=35
    save(holds)
    reject('missing hold',check,root,clean)
    reject('gaps',render,root,root/'bad.mp4')
    movie=root/'final.mp4'
    def write(bad=-1,skip=-1,flip=False):
        with av.open(str(movie),'w') as out:
            stream=out.add_stream('libx264', rate=30)
            stream.width,stream.height=320,180
            stream.codec_context.sample_aspect_ratio=Fraction(1)
            if flip: stream.set_display_rotation(0,vflip=True)
            for n in range(65):
                if n==skip:continue
                im=Image.open(root/f'{int(n>=35)}.png').convert('RGB')
                if 30<=n<35: im.paste('orange',(0,0,320,180))
                if n==bad: im.paste('black',(140,98,146,105))
                frame=av.VideoFrame.from_image(im)
                frame.pts=n
                out.mux(stream.encode(frame))
            out.mux(stream.encode())
    write()
    check(root,movie)
    save(holds,[322,180])
    reject('geometry',check,root,movie)
    save(holds)
    for n in [14,29,35,46,64]:
        write(n)
        reject('differs at frame '+str(n),check,root,movie)
    write(flip=True)
    reject('display transform',check,root,movie)
    write(skip=32)
    reject('clock',check,root,movie)
    for seq in [[],holds[::-1],[dict(holds[0],start=True)],[dict(holds[0],frames=0)]]:
        save(seq)
        reject('hold',check,root,movie)
    save(holds)
    (root/'0.png').write_bytes((root/'1.png').read_bytes())
    reject('changed reference',check,root,clean)
    retry=root/'retry.mp4'
    save([dict(holds[0],sha256="mismatch")])
    reject('changed reference',render,root,retry)
    assert not retry.exists()
    save([dict(holds[0],sha256=hashlib.sha256((root/'0.png').read_bytes()).hexdigest())])
    render(root,retry)
    if sys.platform!='win32':
        outside=root.parent/'manifest.json'
        spec.rename(outside)
        spec.symlink_to(outside)
        reject('regular file',check,root,retry)
        spec.unlink()
        outside.rename(spec)
        (root.parent/'outside.png').write_bytes((root/'0.png').read_bytes())
        (root/'0.png').unlink()
        (root/'0.png').symlink_to(root.parent/'outside.png')
        reject('regular file',check,root,retry)
`;
