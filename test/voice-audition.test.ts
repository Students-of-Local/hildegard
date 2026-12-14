// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { it } from 'node:test';

it('keeps phonemes, style and raw levels intact across a matched audition', () => {
  execFileSync(process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'), [
    '-I',
    '-c',
    probe,
    resolve(import.meta.dirname, '../skills/hildegard-sound/scripts/audition.py'),
  ]);
});
const probe = String.raw`
import hashlib, json, runpy, shutil, sys, tempfile
from pathlib import Path
import numpy as np
lib=runpy.run_path(sys.argv[1])
tokens,feed,validate,match,verified=[lib[k] for k in ('tokens','feed','validate','match','verified')]
def reject(msg,fn,*args):
    try:fn(*args)
    except ValueError as e:
        assert msg in str(e),e
    else:raise AssertionError(msg)

vocab={'$':0,'t':1,'ˈ':2,'I':3,'d':4}
ids=tokens('tˈId',vocab)
assert ids==[0,1,2,3,4,0]
for s in ['tˈId$', 'tˈId1', 'tˈId\n']:reject('unsupported',tokens,s,vocab)
for s in ['', 'ˈ','t'*510]:reject('1..509',tokens,s,vocab)
profile=np.arange(510*256,dtype='<f4').reshape(510,256)
for n in [1,4,509]:
    req=feed(tokens('t'*n,vocab),profile.tobytes(),.93)
    np.testing.assert_array_equal(req['input_ids'],[[0]+[1]*n+[0]])
    np.testing.assert_array_equal(req['style'],profile[[n]])
    np.testing.assert_array_equal(req['speed'],np.array([.93],np.float32))
for speed in [0,float('nan'),2.1]:reject('speed',feed,ids,profile.tobytes(),speed)
for x in [0.,1.,-1.,float('nan')]:reject('invalid',validate,np.full(12000,x))
reject('mono',validate,np.ones(5999))
with tempfile.TemporaryDirectory() as td:
    root=Path(td)
    reject('local file',verified,root,'voices/af_heart.bin')
    (root/'af_heart.bin').write_bytes(b'wrong')
    reject('checksum',verified,root,'voices/af_heart.bin')
    if shutil.which('ffmpeg'):
        s=np.sin(np.arange(48000)*2*np.pi*440/24000).astype('float32')
        takes={'one':s*.01,'two':s*.5}
        hashes={k:hashlib.sha256(v.tobytes()).hexdigest() for k,v in takes.items()}
        key=match(root,takes)
        assert sorted(key)==['A','B']
        for k,item in key.items():
            name=item['voice']
            assert hashes[name]==item['raw_sha256']
            np.testing.assert_array_equal(takes[name],np.load(root/'private'/(name+'.npy')))
            assert item['dbtp']<=-1.5 and abs(item['lufs']+19)<.2
`;
