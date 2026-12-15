// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { it } from 'node:test';

it('keeps phonemes, style and raw levels intact across a matched audition', (t) => {
  const result = execFileSync(
    process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'),
    ['-I', '-c', probe, resolve(import.meta.dirname, '../skills/hildegard-sound/scripts/audition.py')],
  );
  if (result.toString().includes('NO_FFMPEG')) t.skip('FFmpeg unavailable for listening copies');
});
const probe = String.raw`
import hashlib, io, json, os, runpy, shutil, subprocess, sys, tempfile, types, wave
from unittest import mock
from pathlib import Path
import numpy as np
lib=runpy.run_path(sys.argv[1])
tokens,feed,validate,match,verified=[lib[k] for k in ('tokens','feed','validate','match','verified')]
def reject(msg,fn,*args):
    try:fn(*args)
    except ValueError as e:
        assert msg in str(e),e
    else:raise AssertionError(msg)

def mount(kind):
    data=b'4 3 8:1 / / rw - '+kind+b' volume rw\n'
    with mock.patch.object(sys,'platform','linux'), mock.patch('builtins.open',return_value=io.BytesIO(data)), \
         mock.patch.object(os,'major',return_value=8,create=True), mock.patch.object(os,'minor',return_value=1,create=True):
        return lib['local_storage'](None,1)
assert mount(b'ext4')
for kind in [b'nfs4',b'cifs',b'fuse',b'unknown']:
    assert not mount(kind)
if sys.platform.startswith('linux'):
    # A subvolume's st_dev can differ from the mount table device.
    with tempfile.TemporaryDirectory() as directory:
        p=Path(directory)
        dev=p.stat().st_dev
        def subvolume(mount_id,kind=b'btrfs'):
            table=b'35 2 0:32 /@ / rw - '+kind+b' disk rw\n61 35 0:32 / /nested rw - nfs4 server rw\n'
            def proc(name,mode):
                if name=='/proc/self/mountinfo':return io.BytesIO(table)
                assert name.startswith('/proc/self/fdinfo/')
                return io.BytesIO(b'pos:\t0\nmnt_id:\t'+mount_id+b'\n')
            with mock.patch('builtins.open',side_effect=proc), mock.patch.object(os,'minor',return_value=59):
                return lib['local_storage'](p,dev)
        assert subvolume(b'35')
        assert not subvolume(b'61')
        assert not subvolume(b'350')
        assert not subvolume(b'35',b'fuse')
import ctypes
def mac_storage(flags,status):
    def statfs(path,buf):
        ctypes.c_uint32.from_buffer(buf,64).value=flags
        return status
    with mock.patch.object(sys,'platform','darwin'), mock.patch.object(ctypes,'CDLL',return_value=types.SimpleNamespace(statfs=statfs)):
        return lib['local_storage']('.',0)
assert mac_storage(0x1000,0) and not mac_storage(0,0) and not mac_storage(0x1000,-1)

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
    root=Path(td).resolve()
    attempts=[]
    def offline(event,args):
        if event in ('socket.connect','socket.getaddrinfo','socket.sendto'):
            attempts.append(event)
            raise PermissionError('offline')
    sys.addaudithook(offline)
    names=['af_heart','am_michael']
    dest=root/'out'
    guide=(Path(sys.argv[1]).parents[1]/'SKILL.md').read_text(encoding='utf8')
    quick=guide.split('--engine auto',1)[0]
    for rule in ['For every offline or private request','references/auditions.md',
                 'Without approved phonemes','never use automatic or hosted fallback']:
        assert rule in quick,rule
    for first in ['0','.94']:
        cli=[sys.executable,sys.argv[1],'render',str(root),str(root/'line'),str(dest),
             '--voices',*names,'--speed',first,'--speed','1.2']
        bad=subprocess.run(cli,capture_output=True,text=True)
        assert bad.returncode==2 and '--speed only once' in bad.stderr
    share=root/'share'
    share.mkdir()
    remote=share/'af_heart.bin'
    remote.touch()
    with mock.patch.dict(verified.__globals__,local_storage=lambda path,dev: path!=remote):
        with mock.patch.object(Path,'open',side_effect=AssertionError('remote bytes read')):
            reject('local',lib['read_line'],remote)
            reject('local',verified,share,'voices/af_heart.bin')
    for mounted in [share,remote]:
        with mock.patch.dict(verified.__globals__,local_storage=lambda path,dev: path!=mounted), \
             mock.patch.object(Path,'open',side_effect=AssertionError('read before preflight')):
            reject('local',lib['audition'],share if mounted==remote else root,root/'line',names,.93,
                   share/'out' if mounted==share else dest)
    with mock.patch.dict(verified.__globals__,local_storage=lambda path,dev: path!=share,
                         verified=mock.Mock(side_effect=AssertionError('read before output check'))):
        with mock.patch.object(tempfile,'TemporaryDirectory',side_effect=AssertionError('remote staging')):
            reject('local',lib['audition'],root,'tˈId',names,.93,share/'out')
    assert not (share/'out').exists()
    reject('local file',lib['audition'],root,'tˈId',names,.93,dest)
    assert not attempts and not dest.exists()
    for path in ['//server/share/files',r'\\host\share\file',r'\\?\UNC\host\share']:
        reject('network',lib['local_path'],Path(path))
    reject('regular',lib['read_line'],root)
    if sys.platform!='win32':
        (root/'line').write_text('tˈId',encoding='utf8')
        (root/'link').symlink_to(root/'line')
        (root/'dir').symlink_to(root,target_is_directory=True)
        reject('link',lib['read_line'],root/'link')
        reject('link',lib['verified'],root/'dir','line')
        reject('link',lib['read_line'],root/'dir'/'line')
    reject('local file',verified,root,'voices/af_heart.bin')
    (root/'af_heart.bin').write_bytes(b'wrong')
    reject('checksum',verified,root,'voices/af_heart.bin')
    if not shutil.which('ffmpeg'):
        print('NO_FFMPEG')
    else:
        s=np.sin(np.arange(48000)*2*np.pi*440/24000).astype('float32')
        takes={'af_heart':s*.01,'am_michael':np.roll(s,17)*.5}
        files={'tokenizer.json':json.dumps({'model':{'vocab':vocab}}).encode(),'onnx/model_quantized.onnx':b'test'}
        for i,name in enumerate(names):
            files['voices/'+name+'.bin']=(profile+i).tobytes()
        pins=lib['verified'].__globals__['PINS']
        for name,b in files.items():
            (root/Path(name).name).write_bytes(b)
            pins[name]=hashlib.sha256(b).hexdigest()
        class Session:
            def __init__(self,model,sess_options,providers):
                assert model==b'test' and providers==['CPUExecutionProvider']
                self.pending=iter(enumerate(names))
            def run(self,outputs,request):
                i,name=next(self.pending)
                np.testing.assert_array_equal(request['input_ids'],[ids])
                np.testing.assert_array_equal(request['speed'],np.array([.93],np.float32))
                np.testing.assert_array_equal(request['style'],profile[[4]]+i)
                return [takes[name][None,:]]
        sys.modules['onnxruntime']=types.SimpleNamespace(SessionOptions=types.SimpleNamespace,InferenceSession=Session)
        hashes={k:hashlib.sha256(v.tobytes()).hexdigest() for k,v in takes.items()}
        lib['audition'](root,'tˈId',names,.93,dest)
        assert not attempts
        key=json.loads((dest/'private/key.json').read_text())['key']
        assert sorted(item['voice'] for item in key.values())==names
        assert sorted(key)==['A','B']
        for k,item in key.items():
            name=item['voice']
            assert hashes[name]==item['raw_sha256']
            np.testing.assert_array_equal(takes[name],np.load(dest/'private'/(name+'.npy')))
            assert item['dbtp']<=-1.5 and -19.4<item['lufs']<=-19
            with wave.open(str(dest/(k+'.wav')),'rb') as wav:
                pcm=np.frombuffer(wav.readframes(48000),dtype='<i2')
                assert np.corrcoef(pcm,takes[name])[0,1]>.9999
        match.__globals__['meter']=lambda path:(-18.95,-3)
        reject('outside tolerance',match,root,takes)
`;
