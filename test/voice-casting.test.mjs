// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { it } from 'node:test';

it('vetoes altered text, mismatched intent, duplicate and damaged speech before choosing', (t) => {
  const python = process.env.HILDEGARD_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const output = execFileSync(python, [
    '-I',
    '-c',
    probe,
    resolve(import.meta.dirname, '../skills/hildegard-sound/scripts'),
  ]);
  if (output.includes('NO_MEDIA')) t.skip('FFmpeg or NumPy unavailable for listening copies');
});
const probe = String.raw`
import sys, tempfile, hashlib, json, shutil, wave, struct, math, importlib.util
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,sys.argv[1])
import casting as c
def reject(fn,*args):
    try:fn(*args)
    except (ValueError,OSError):return
    raise AssertionError('invalid input accepted')
with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    a,b,brief,out=[root/n for n in ['a.wav','b.wav','brief','blind']]
    text="Did you hear that?\nQuietly.\n"
    brief.write_text(text)
    for f in (a,b):Path(str(f)+'.txt').write_text(text)
    line=root/'line'
    for bad in ('hello','One.\nTwo.', 'Hi 🙂.', 'x'*161+'.', 'Hi  there.','At 10.'):
        line.write_text(bad,encoding='utf8')
        reject(c.line,line)
    line.write_text("Wait. Maya, did you hear that?\n")
    assert c.line(line)=="Wait. Maya, did you hear that?"
    (root/'onnx').mkdir()
    (root/'onnx/tts.json').write_text('{}')
    reject(c.checked,root,'onnx/tts.json')
    def tone(f,rate=24000,amp=5000):
        with wave.open(str(f),'wb') as w:
            w.setparams((1,2,rate,0,'NONE',''))
            w.writeframes(b''.join(struct.pack('<h',round(amp*math.sin(2*math.pi*i*440/rate))) for i in range(rate)))
    tone(a)
    tone(b,44100,2000)
    record=Path(str(b)+'.txt')
    for drift in ('Another line.\nQuietly.', 'Did you hear that?\nShout.'):
        record.write_text(drift)
        reject(c.compare,out,brief,[a,b])
        assert not out.exists()
    record.write_text(text)
    if not shutil.which('ffmpeg') or not importlib.util.find_spec('numpy'):
        print("NO_MEDIA")
        sys.exit()
    original=[x.read_bytes() for x in (a,b)]
    c.compare(out,brief,[a,b])
    assert original==[x.read_bytes() for x in (a,b)]
    info=json.loads((out/'private/key.json').read_text())
    x,y=info['key'].values()
    assert abs(x['lufs']-y['lufs'])<=.2 and max(x['dbtp'],y['dbtp'])<=-1.5
    for label,result in info['key'].items():
        assert result['voice']==hashlib.sha256(original[result['input_number']-1]).hexdigest()
        with wave.open(str(out/(label+'.wav'))) as f:
            assert f.getframerate()==24000
            heard=f.readframes(f.getnframes())
        import numpy as np
        before,_=c.read_take([a,b][result['input_number']-1])
        assert heard==np.rint(before*10**(result['gain_db']/20)*32767).astype('<i2').tobytes()
    reject(c.compare,out,brief,[a,b])
    other=root/'second'
    def chunk(tag,payload):
        return tag+struct.pack('<I',len(payload))+payload+bytes(len(payload)%2)
    def write_pcm(fmt,raw,extra=b''):
        body=b'WAVE'+chunk(b'fmt ',fmt)+chunk(b'JUNK',b'abc')+chunk(b'data',raw)+extra
        b.write_bytes(b'RIFF'+struct.pack('<I',len(body))+body)
    def header(bits,extended=True,rate=24000):
        width=bits//8
        base=struct.pack('<HHIIHH',65534 if extended else 1,1,rate,rate*width,width,bits)
        return base+struct.pack('<HHI',22,bits,4)+bytes.fromhex('0100000000001000800000aa00389b71') if extended else base
    def packed(values):
        return b''.join(int(v).to_bytes(3,'little',signed=True) for v in values)
    values=[round(930001*math.sin(2*math.pi*i*330/24000)) for i in range(24001)]
    raw=packed(values)
    fmt=header(24)
    for form in (fmt,header(24,False)):
        write_pcm(form,raw)
        decoded,digest=c.read_take(b)
        np.testing.assert_array_equal(decoded,np.array(values,dtype=np.float32)/8388608.)
        assert digest==hashlib.sha256(b.read_bytes()).hexdigest()
    c.compare(root/'mixed',brief,[a,b])
    assert (root/'mixed/private/key.json').is_file()
    source=original[0][44:]
    write_pcm(header(16),source)
    np.testing.assert_array_equal(c.read_take(a)[0],c.read_take(b)[0])
    write_pcm(fmt,packed(np.frombuffer(source,'<i2').astype(np.int32)*256))
    reject(c.compare,other,brief,[a,b])
    assert not other.exists()
    for offset,value in [(0,3),(2,2),(8,0),(12,2),(16,20),(18,20),(20,3),(24,3),(39,0)]:
        write_pcm(fmt[:offset]+bytes([value])+fmt[offset+1:],raw)
        reject(c.read_take,b)
    write_pcm(fmt[:20]+struct.pack('<I',1<<30)+fmt[24:],raw)
    reject(c.read_take,b)
    longest=raw[:24000*3]*120
    for rate,payload,frames in [(16000,raw[:6400*3],9600),(96000,longest,720000)]:
        write_pcm(header(24,rate=rate),payload)
        assert len(c.read_take(b)[0])==frames
    for rate,payload in [(15999,raw),(96001,longest),(16000,raw[:6399*3]),(96000,longest+raw[:3])]:
        write_pcm(header(24,rate=rate),payload)
        reject(c.read_take,b)
    for malformed in (fmt[:-1],fmt+b'x',header(24,False)+b'\x01\0'):
        write_pcm(malformed,raw)
        reject(c.read_take,b)
    for extra in (chunk(b'data',raw),chunk(b'fmt ',fmt),b'x'):
        write_pcm(fmt,raw,extra)
        reject(c.read_take,b)
    write_pcm(fmt,raw[:-4])  # A pad byte cannot complete a partial frame.
    reject(c.read_take,b)
    for rail in (-8388608,8388607):
        write_pcm(header(24,rate=48000),raw[:3003]+packed([rail])+raw[3006:])
        reject(c.read_take,b)
    b.write_bytes(original[1])
    with patch.object(c.audio,'meter',side_effect=[(-22,-6),(-22,-6),(-19.25,-4),(-19.01,-4)]):
        reject(c.compare,other,brief,[a,b])
    tone(a,24000,26000)
    almost=bytearray(a.read_bytes())
    almost[44]=1
    b.write_bytes(almost)
    try:c.compare(other,brief,[a,b])
    except ValueError as err:assert 'duplicate listening' in str(err),err
    else:raise AssertionError('identical playback passed')
    assert not other.exists()
    a.write_bytes(original[0])
    wrong_bits=bytearray(original[1])
    wrong_bits[34:36]=b'\x0c\x00'
    for bad in [wrong_bits, original[0],original[1][:-1],original[1][:44]+bytes(len(original[1])-44),original[1][:44]+b'\xff\x7f'+original[1][46:]]:
        b.write_bytes(bad)
        reject(c.compare,other,brief,[a,b])
        assert not other.exists()
`;
