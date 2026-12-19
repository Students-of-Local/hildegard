// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { it } from 'node:test';

it('ties reviewer decisions to the original notes, moved cues and exact export', () => {
  execFileSync(process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'), [
    '-I',
    '-B',
    '-c',
    probe,
    resolve(import.meta.dirname, '../skills/hildegard-sound/scripts'),
  ]);
});

const probe = String.raw`
import json, sys, tempfile, wave
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import revision as r
root = Path(sys.argv[1]).parents[2]
for folder in [root,root/"local-studio/hildegard"]:
    guide = (folder/"skills/hildegard-sound/SKILL.md").read_text(encoding="utf8")
    line = next(line for line in guide.splitlines() if 'level_take.py' in line)
    gain, rest = line.split("Stop there.",1)
    assert "level_take.py in.wav out.wav" in gain and "true peak on out.wav" in gain
    assert "LUFS without a target unless requested" in gain and "--lufs" not in gain
    if folder != root:
        assert "clean_voice.py <recording> out.wav" in rest and "measure.py out.wav" in rest

def reject(fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except (ValueError, KeyError):
        return
    raise AssertionError('false pass')

with tempfile.TemporaryDirectory() as tmp:
    a, b, n, e, v = [Path(tmp) / name for name in ('a.wav','b.wav','notes','edit','review')]
    for path, frames in [(a,8000),(b,4000)]:
        with wave.open(str(path),'wb') as f:
            f.setparams((1,2,8000,0,'NONE',''))
            f.writeframes(bytes(frames*2))
    n.write_text(json.dumps(dict(sha256=r.digest(a),items={'A':dict(at={'ms':810},issue='late',request='trim')})))
    pin = r.digest(n)
    answer = dict(at={'ms':310},response='moved earlier',status='changed')
    edit = dict(sha256=r.digest(b),notes=pin,editor='editor',items={'A':answer})
    e.write_text(json.dumps(edit))
    args = (a,b,n,e,pin)
    pending = r.inspect(*args)
    assert pending['state']=='awaiting review'
    item = {'pass':True,'observation':'sync','regression':False}
    review = dict(reply=pending['reply'],reviewer='listener',items={'A':item})
    for update in [dict(reviewer=' editor '),dict(items={}),dict(items={'A':dict(item,regression=True)}),
                   dict(items={'A':dict(item,**{'pass':1})}),dict(reply='stale')]:
        v.write_text(json.dumps(review | update))
        reject(r.inspect,*args,v)
    v.write_text(json.dumps(review))
    assert r.inspect(*args,v)['state']=='review recorded'
    for update in [dict(items={}),dict(items={'A':dict(answer,status='open')}),dict(sha256='stale')]:
        e.write_text(json.dumps(edit | update))
        reject(r.inspect,*args)
    e.write_text(json.dumps(edit)+' ')
    reject(r.inspect,*args,v)
    e.write_text(json.dumps(edit))
    reject(r.inspect,a,b,n,e,'wrong-pin',v)
    n.write_text('{}')
    reject(r.inspect,*args,v)
    n.write_text('{"a":{},"a":{}}')
    reject(r.load,n)
    for ms in [0,500]:
        r.anchor({'ms':ms,'removed':True},(None,500),reply=True)
    reject(r.anchor,{'ms':500},(None,500))
    reject(r.anchor,{'ms':True},(None,500))
    for x in (2,10):
        r.anchor({'box':[x,1,10,2],'ms':120},((20,30),500))
    reject(r.anchor,{'box':[11,1,10,2]},((20,30),None))
    reject(r.anchor,{'ms':99},((20,30),500))
    import subprocess
    video = Path(tmp)/'short.mp4'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=size=32x32:rate=10:duration=1',
                    '-f','lavfi','-i','anullsrc=r=48000:cl=mono:d=2','-c:v','mpeg4','-c:a','aac',str(video)],check=True)
    bounds = r.measure(video)
    assert bounds == ((32,32),1000)
    r.anchor({'ms':999,'box':[0,0,1,1]},bounds)
    reject(r.anchor,{'ms':1500,'box':[0,0,1,1]},bounds)
    r.anchor({'ms':1000,'removed':True},bounds,reply=True)
    with wave.open(str(a),'wb') as f:
        f.setparams((1,2,8000,0,'NONE',''))
        f.writeframes(bytes(8008*2))
    r.anchor({'ms':1001,'removed':True},r.measure(a),reply=True)
import level_take as lev
import cinema_sfx as fx
import numpy as np
for preset in fx.PRESETS:
    first = fx.synthesize_preset(preset,.15,7,.9,.6)
    again = fx.synthesize_preset(preset,.15,7,.9,.6)
    for x,y in zip(first,again):
        assert len(x)==7200 and x[0]==x[-1]==0 and np.any(x) and np.array_equal(x,y)
with tempfile.TemporaryDirectory() as tmp:
    source, output = [Path(tmp)/name for name in ('source.wav','out.wav')]
    def write(samples):
        with wave.open(str(source),'wb') as w:
            w.setparams((1,2,48000,0,'NONE',''))
            w.writeframes(samples.astype('<i2').tobytes())
    samples = np.rint(10000*np.sin(np.arange(48000)*.1))
    write(samples)
    lev.level(source,output,-6)
    with wave.open(str(output),'rb') as take:
        assert take.getnframes()==48000
        assert np.max(abs(np.frombuffer(take.readframes(48000),dtype='<i2')-samples*10**(-.3)))<=.5
    try:
        lev.level(source,output,-6)
        raise AssertionError('overwrote an existing take')
    except FileExistsError:
        pass
    missing = Path(tmp)/'unsafe.wav'
    reject(lev.level,source,missing,float('nan'))
    reject(lev.level,source,missing,15)
    write(np.tile([24000,24000,-24000,-24000],12000))
    assert lev.loudness(str(source))[1]>-1.5
    reject(lev.level,source,missing,0)
    assert not missing.exists()
`;
